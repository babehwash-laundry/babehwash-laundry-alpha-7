import {
  ATTACHMENT_IMAGE_MIME_TYPES,
  ATTACHMENT_MAX_BYTES,
  ListParamsDTOSchema,
} from '@babehwash-laundry-alpha-7/shared/contracts'
import {
  OrderItemDTOSchema,
  PaymentMethodDTOSchema,
  PaymentStatusDTOSchema,
  PaymentTimingDTOSchema,
  SendWaResponseDTOSchema,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { formatOrderReceiptMessage, sendFonnteMessage } from '../integrations/fonnte'
import {
  addOrderItemPhoto,
  addOrderPayment,
  createDeletionRequest,
  createOrder,
  createWaNotificationLog,
  findOrderById,
  findOrderItemPhoto,
  findOrderList,
  getOrderSummary,
  updateOrder,
  type OrderDetail,
} from '../repositories/orders'
import {
  createR2AttachmentStorage,
  resolveAttachmentStorage,
  type AttachmentStorage,
} from '../storage/r2'
import {
  AttachmentValidationError,
  detectAttachmentMimeType,
  prepareAttachmentPayload,
} from '../storage/webp'
import { actorFromContext } from './core'

const PHOTO_MIME_ERROR = 'Format foto harus JPEG, PNG, atau WebP'

const IsoDateSchema = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/, 'format tanggal YYYY-MM-DD'))

const AllOrderStatusSchema = z.enum([
  'received',
  'in_production',
  'ready',
  'ready_for_pickup',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
  'cancelled',
] as const)

const OrderListQuerySchema = z.extend(ListParamsDTOSchema, {
  outletId: z.optional(z.uuid()),
  status: z.optional(AllOrderStatusSchema),
  paymentStatus: z.optional(PaymentStatusDTOSchema),
  customerId: z.optional(z.uuid()),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  q: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  from: z.optional(IsoDateSchema),
  to: z.optional(IsoDateSchema),
})

const OrderSummaryQuerySchema = z.object({
  outletId: z.optional(z.uuid()),
  from: z.optional(IsoDateSchema),
  to: z.optional(IsoDateSchema),
})

const OrderPaymentBodySchema = z.object({
  paymentMethodId: z.optional(z.nullable(z.uuid())),
  method: PaymentMethodDTOSchema,
  amount: z.number().check(z.int(), z.minimum(1)),
  referenceCode: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(120)))),
  paidAt: z.optional(z.nullable(z.string())),
  note: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
})

const CreateOrderLineBodySchema = z.object({
  serviceId: z.uuid(),
  quantity: z.number().check(z.gt(0)),
  fragranceId: z.optional(z.nullable(z.uuid())),
  items: z._default(z.array(OrderItemDTOSchema), []),
})

const CreateOrderRouteBodySchema = z
  .object({
    outletId: z.uuid(),
    customerId: z.uuid(),
    lines: z.array(CreateOrderLineBodySchema).check(z.minLength(1, 'minimal satu layanan')),
    voucherCode: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(60)))),
    paymentTiming: PaymentTimingDTOSchema,
    payments: z._default(z.array(OrderPaymentBodySchema), []),
    storageRack: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(60)))),
    needsPickup: z._default(z.boolean(), false),
    needsDelivery: z._default(z.boolean(), false),
    note: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
  })
  .check(
    z.superRefine((value, ctx) => {
      if (value.paymentTiming !== 'pay_on_pickup' && value.payments.length === 0) {
        ctx.issues.push({
          code: 'custom',
          path: ['payments'],
          message: 'pembayaran wajib diisi',
          input: value.payments,
        })
      }
    }),
  )

const UpdateOrderRouteBodySchema = z
  .object({
    status: z.optional(AllOrderStatusSchema),
    storageRack: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(60)))),
    note: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
    estimatedReadyAt: z.optional(z.nullable(z.string())),
    payments: z.optional(z.array(OrderPaymentBodySchema)),
  })
  .check(
    z.refine(
      (value) => Object.values(value).some((fieldValue) => fieldValue !== undefined),
      'minimal satu field',
    ),
  )

const DeleteRequestBodySchema = z.object({
  reason: z.string().check(z.trim(), z.minLength(3, 'Alasan minimal 3 karakter'), z.maxLength(500)),
})

function isAllowedPhotoMimeType(value: string): boolean {
  return (ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(value)
}

function resolveOrderPhotoStorage(c: Context<ApiEnv>): AttachmentStorage | null {
  if (c.var.storage) return c.var.storage
  if (c.env?.UPLOADS_BUCKET) return createR2AttachmentStorage(c.env.UPLOADS_BUCKET)
  return resolveAttachmentStorage(c.env, c.var.storage)
}

function createOrderItemPhotoObjectKey(input: {
  organizationId: string
  orderId: string
  itemId: string
}): string {
  return `${input.organizationId}/orders/${input.orderId}/items/${input.itemId}/${crypto.randomUUID()}.webp`
}

/** Strips internal outlet secrets (e.g. `outletFonnteToken`) before returning order JSON. */
function toPublicOrderDetail(order: OrderDetail): Omit<OrderDetail, 'outletFonnteToken'> {
  const { outletFonnteToken: _hiddenToken, ...safeOrder } = order
  return safeOrder
}

function asProviderRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  return { raw }
}

export type OrderRouteDeps = {
  findOrderList: typeof findOrderList
  getOrderSummary: typeof getOrderSummary
  findOrderById: typeof findOrderById
  createOrder: typeof createOrder
  updateOrder: typeof updateOrder
  addOrderPayment: typeof addOrderPayment
  addOrderItemPhoto: typeof addOrderItemPhoto
  findOrderItemPhoto: typeof findOrderItemPhoto
  createWaNotificationLog: typeof createWaNotificationLog
  createDeletionRequest: typeof createDeletionRequest
  sendFonnteMessage: typeof sendFonnteMessage
}

const defaultDeps: OrderRouteDeps = {
  findOrderList,
  getOrderSummary,
  findOrderById,
  createOrder,
  updateOrder,
  addOrderPayment,
  addOrderItemPhoto,
  findOrderItemPhoto,
  createWaNotificationLog,
  createDeletionRequest,
  sendFonnteMessage,
}

export function createOrderRoutes(deps: Partial<OrderRouteDeps> = {}) {
  const resolved = { ...defaultDeps, ...deps }
  const routes = new Hono<ApiEnv>()

  routes.get('/', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const parsed = OrderListQuerySchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const page = await resolved.findOrderList({
      db: database.db,
      organizationId,
      params: {
        limit: parsed.data.limit,
        offset: parsed.data.offset,
        outletId: parsed.data.outletId,
        status: parsed.data.status,
        paymentStatus: parsed.data.paymentStatus,
        customerId: parsed.data.customerId,
        search: parsed.data.search ?? parsed.data.q,
        from: parsed.data.from,
        to: parsed.data.to,
      },
    })
    return c.json(page)
  })

  routes.get('/summary', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const parsed = OrderSummaryQuerySchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const summary = await resolved.getOrderSummary({
      db: database.db,
      organizationId,
      params: parsed.data,
    })
    return c.json(summary)
  })

  routes.get('/:id', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('id')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const order = await resolved.findOrderById({
      db: database.db,
      organizationId,
      orderId,
    })
    if (!order) {
      return c.json(errorBody('not_found', 'Order tidak ditemukan'), 404)
    }
    return c.json(toPublicOrderDetail(order))
  })

  routes.post('/', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = CreateOrderRouteBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    try {
      const created = await resolved.createOrder({
        db: database.db,
        organizationId,
        input: parsed.data,
        actor: actorFromContext(c),
      })
      return c.json(toPublicOrderDetail(created), 201)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  routes.patch('/:id', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('id')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = UpdateOrderRouteBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    try {
      const updated = await resolved.updateOrder({
        db: database.db,
        organizationId,
        orderId,
        input: parsed.data,
        actor: actorFromContext(c),
      })
      if (!updated) {
        return c.json(errorBody('not_found', 'Order tidak ditemukan'), 404)
      }
      return c.json(toPublicOrderDetail(updated))
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  routes.post('/:id/payments', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('id')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = OrderPaymentBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    try {
      const result = await resolved.addOrderPayment({
        db: database.db,
        organizationId,
        orderId,
        input: parsed.data,
        actor: actorFromContext(c),
      })
      if (!result) {
        return c.json(errorBody('not_found', 'Order tidak ditemukan'), 404)
      }
      return c.json(result, 201)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  routes.post('/:id/items/:itemId/photo', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('id')
    const itemId = c.req.param('itemId')
    if (!z.uuid().safeParse(orderId).success || !z.uuid().safeParse(itemId).success) {
      return c.json(errorBody('validation_error', 'id/itemId: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const storage = resolveOrderPhotoStorage(c)
    if (!storage) {
      return c.json(errorBody('internal_error', 'Storage foto belum dikonfigurasi'), 503)
    }

    let formBody: Record<string, unknown>
    try {
      formBody = await c.req.parseBody()
    } catch {
      return c.json(errorBody('validation_error', 'Payload multipart/form-data tidak valid'), 400)
    }

    const uploaded = formBody.file
    if (!(uploaded instanceof File)) {
      return c.json(errorBody('validation_error', 'File foto wajib diisi'), 400)
    }
    if (uploaded.size === 0) {
      return c.json(errorBody('validation_error', 'File foto kosong'), 400)
    }
    if (uploaded.size > ATTACHMENT_MAX_BYTES) {
      return c.json(errorBody('validation_error', 'Ukuran foto melebihi 2 MB'), 400)
    }

    const declaredMime = uploaded.type.trim().toLowerCase()
    if (declaredMime.length > 0 && !isAllowedPhotoMimeType(declaredMime)) {
      return c.json(errorBody('validation_error', PHOTO_MIME_ERROR), 400)
    }

    const rawBytes = new Uint8Array(await uploaded.arrayBuffer())
    const detectedMime = detectAttachmentMimeType(rawBytes)
    if (!detectedMime || !isAllowedPhotoMimeType(detectedMime)) {
      return c.json(errorBody('validation_error', PHOTO_MIME_ERROR), 400)
    }

    const rawFileName = uploaded.name.trim().split(/[/\\]/).pop()?.slice(0, 180) ?? 'evidence'
    let prepared
    try {
      prepared = await prepareAttachmentPayload({
        fileName: rawFileName,
        bytes: rawBytes,
        declaredMimeType: uploaded.type,
        images: c.env?.IMAGES,
      })
    } catch (error) {
      if (error instanceof AttachmentValidationError) {
        return c.json(errorBody('validation_error', error.message), 400)
      }
      throw error
    }

    if (prepared.mimeType !== 'image/webp' || prepared.sizeBytes > ATTACHMENT_MAX_BYTES) {
      return c.json(errorBody('validation_error', PHOTO_MIME_ERROR), 400)
    }

    const objectKey = createOrderItemPhotoObjectKey({ organizationId, orderId, itemId })
    await storage.put(objectKey, prepared.bytes, {
      contentType: 'image/webp',
      customMetadata: {
        organizationId,
        orderId,
        itemId,
      },
    })

    let updated
    try {
      updated = await resolved.addOrderItemPhoto({
        db: database.db,
        organizationId,
        orderId,
        itemId,
        photoObjectKey: objectKey,
        actor: actorFromContext(c),
      })
    } catch (error) {
      await storage.delete(objectKey).catch(() => undefined)
      throw error
    }

    if (!updated) {
      await storage.delete(objectKey).catch(() => undefined)
      return c.json(errorBody('not_found', 'Item order tidak ditemukan'), 404)
    }

    if (updated.previousPhotoObjectKey && updated.previousPhotoObjectKey !== objectKey) {
      await storage.delete(updated.previousPhotoObjectKey).catch(() => undefined)
    }

    return c.json(updated.item)
  })

  routes.get('/:id/items/:itemId/photo', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('id')
    const itemId = c.req.param('itemId')
    if (!z.uuid().safeParse(orderId).success || !z.uuid().safeParse(itemId).success) {
      return c.json(errorBody('validation_error', 'id/itemId: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const record = await resolved.findOrderItemPhoto({
      db: database.db,
      organizationId,
      orderId,
      itemId,
    })
    if (!record?.photoObjectKey) {
      return c.json(errorBody('not_found', 'Foto item tidak ditemukan'), 404)
    }

    const storage = resolveOrderPhotoStorage(c)
    if (!storage) {
      return c.json(errorBody('internal_error', 'Storage foto belum dikonfigurasi'), 503)
    }

    const stored = await storage.get(record.photoObjectKey)
    if (!stored) {
      return c.json(errorBody('not_found', 'Berkas foto tidak ditemukan'), 404)
    }

    return new Response(stored.body, {
      status: 200,
      headers: {
        'Content-Type': stored.contentType || 'image/webp',
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  })

  routes.post('/:id/send-wa', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('id')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const order = await resolved.findOrderById({
      db: database.db,
      organizationId,
      orderId,
    })
    if (!order) {
      return c.json(errorBody('not_found', 'Order tidak ditemukan'), 404)
    }
    if (!order.customerWhatsapp) {
      return c.json(errorBody('validation_error', 'Nomor WhatsApp pelanggan belum tersedia'), 400)
    }

    const message = formatOrderReceiptMessage({
      outletName: order.outletName ?? 'BabehWash Laundry',
      outletAddress: order.outletAddress,
      outletPhone: order.outletPhone,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      items: order.lines.map((line) => ({
        serviceName: line.serviceName,
        quantity: line.quantity,
        unit: line.serviceUnit,
        subtotal: line.subtotal,
        fragranceName: line.fragranceName,
      })),
      subtotalAmount: order.subtotal,
      discountAmount: order.discountAmount,
      taxAmount: order.taxAmount + order.serviceFee,
      totalAmount: order.totalAmount,
      paidAmount: order.paidAmount,
      paymentStatus: order.paymentStatus,
      estimatedDoneAt: order.estimatedReadyAt,
      publicAppUrl: c.env?.PUBLIC_APP_URL,
    })

    const sendResult = await resolved.sendFonnteMessage({
      token: order.outletFonnteToken,
      fallbackToken: c.env?.FONNTE_API_TOKEN,
      target: order.customerWhatsapp,
      message,
    })

    const actor = actorFromContext(c)
    await resolved.createWaNotificationLog({
      db: database.db,
      input: {
        organizationId,
        outletId: order.outletId,
        orderId: order.id,
        recipientPhone: sendResult.target ?? order.customerWhatsapp,
        messageBody: message,
        status: sendResult.ok ? 'sent' : 'failed',
        providerMessageId: sendResult.ok ? sendResult.messageId : null,
        providerResponse: asProviderRecord(sendResult.raw),
        errorMessage: sendResult.ok ? null : sendResult.errorMessage,
        sentByUserId: actor.userId,
      },
    })

    const payload = SendWaResponseDTOSchema.parse(
      sendResult.ok
        ? {
            success: true,
            messageId: sendResult.messageId,
            error: null,
          }
        : {
            success: false,
            messageId: null,
            error: sendResult.errorMessage,
          },
    )

    return c.json(payload, sendResult.ok ? 200 : 502)
  })

  routes.post('/:id/delete-request', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('id')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = DeleteRequestBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    try {
      const created = await resolved.createDeletionRequest({
        db: database.db,
        organizationId,
        orderId,
        reason: parsed.data.reason,
        actor: actorFromContext(c),
      })
      if (!created) {
        return c.json(errorBody('not_found', 'Order tidak ditemukan'), 404)
      }
      return c.json(created, 201)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  return routes
}

export const orderRoutes = createOrderRoutes()
