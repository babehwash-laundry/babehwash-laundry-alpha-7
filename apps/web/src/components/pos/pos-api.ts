import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  PaymentMethodDTOSchema,
  PaymentStatusDTOSchema,
  PaymentTimingDTOSchema,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { z } from 'zod/v4-mini'
import { laundryKeys, useLaundryScope } from '@/hooks/api/useLaundryMe'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'
import { pageOf } from '@/services/laundry/client'
import { outletHeaders } from '@/stores/outlet'
import type { PosCreatedOrder, PosOutletPricing, PosPaymentMethodOption } from './pos-types'

const PosOutletSchema = z.object({
  id: z.string(),
  code: z._default(z.string(), ''),
  name: z.string(),
  address: z._default(z.nullable(z.string()), null),
  phone: z._default(z.nullable(z.string()), null),
  isActive: z._default(z.boolean(), true),
  taxRateBps: z._default(z.number(), 0),
  serviceFee: z._default(z.number(), 0),
})

const PosOutletPageSchema = pageOf(PosOutletSchema)

const PosOrderItemSchema = z.object({
  id: z.string(),
  orderLineId: z._default(z.nullable(z.string()), null),
  masterItemId: z._default(z.nullable(z.string()), null),
  name: z.string(),
  quantity: z.number(),
  note: z._default(z.nullable(z.string()), null),
  photoObjectKey: z._default(z.nullable(z.string()), null),
  hasPhoto: z._default(z.boolean(), false),
})

const PosOrderLineSchema = z.object({
  id: z.string(),
  serviceId: z.string(),
  serviceName: z._default(z.string(), ''),
  serviceUnit: z._default(z.string(), 'kg'),
  fragranceId: z._default(z.nullable(z.string()), null),
  fragranceName: z._default(z.nullable(z.string()), null),
  quantity: z.number(),
  unitPrice: z.number(),
  subtotal: z.number(),
  items: z._default(z.array(PosOrderItemSchema), []),
})

const PosOrderPaymentSchema = z.object({
  id: z.string(),
  paymentMethodId: z._default(z.nullable(z.string()), null),
  channel: PaymentMethodDTOSchema,
  method: PaymentMethodDTOSchema,
  amount: z.number(),
  referenceCode: z._default(z.nullable(z.string()), null),
  paidAt: z.string(),
  note: z._default(z.nullable(z.string()), null),
})

const PosCreatedOrderSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  outletId: z.string(),
  outletCode: z._default(z.nullable(z.string()), null),
  outletName: z._default(z.nullable(z.string()), null),
  outletAddress: z._default(z.nullable(z.string()), null),
  outletPhone: z._default(z.nullable(z.string()), null),
  customerId: z.string(),
  customerName: z._default(z.string(), ''),
  customerWhatsapp: z._default(z.nullable(z.string()), null),
  customerAddress: z._default(z.nullable(z.string()), null),
  orderNumber: z.string(),
  code: z.string(),
  qrToken: z._default(z.string(), ''),
  orderDate: z.string(),
  estimatedReadyAt: z._default(z.nullable(z.string()), null),
  status: z.string(),
  paymentTiming: PaymentTimingDTOSchema,
  paymentStatus: PaymentStatusDTOSchema,
  voucherCode: z._default(z.nullable(z.string()), null),
  subtotal: z.number(),
  discountAmount: z._default(z.number(), 0),
  taxAmount: z._default(z.number(), 0),
  serviceFee: z._default(z.number(), 0),
  totalAmount: z.number(),
  paidAmount: z._default(z.number(), 0),
  storageRack: z._default(z.nullable(z.string()), null),
  needsPickup: z._default(z.boolean(), false),
  needsDelivery: z._default(z.boolean(), false),
  note: z._default(z.nullable(z.string()), null),
  createdAt: z.string(),
  lines: z._default(z.array(PosOrderLineSchema), []),
  payments: z._default(z.array(PosOrderPaymentSchema), []),
})

export type CreatePosOrderPayload = {
  outletId: string
  customerId: string
  lines: Array<{
    serviceId: string
    quantity: number
    fragranceId?: string | null
    items: Array<{
      masterItemId?: string | null
      name: string
      quantity: number
      note?: string | null
    }>
  }>
  voucherCode?: string | null
  paymentTiming: 'full_now' | 'pay_on_pickup' | 'down_payment'
  payments: Array<{
    paymentMethodId?: string | null
    method: 'cash' | 'transfer' | 'qris'
    amount: number
    referenceCode?: string | null
    note?: string | null
  }>
  needsPickup: boolean
  needsDelivery: boolean
  note?: string | null
}

/** Fetches outlet pricing configuration (`taxRateBps`, `serviceFee`, `code`). */
export function usePosOutletPricingList() {
  const organizationId = useLaundryScope()
  return useQuery({
    queryKey: [...laundryKeys.all, 'pos-outlets', organizationId] as const,
    enabled: Boolean(organizationId),
    staleTime: 60_000,
    queryFn: async (): Promise<PosOutletPricing[]> => {
      const endpoint = resolveOrganizationEndpoint({ path: '/outlets', organizationId })
      const page = await apiCall({
        url: `${endpoint}?limit=100`,
        schema: PosOutletPageSchema,
      })
      return page.items
    },
  })
}

/** Submits a POS order and returns the complete server-authoritative order detail including item IDs. */
export function useCreatePosOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: CreatePosOrderPayload): Promise<PosCreatedOrder> => {
      const endpoint = resolveOrganizationEndpoint({ path: '/orders' })
      return await apiCall({
        url: endpoint,
        schema: PosCreatedOrderSchema,
        init: {
          method: 'POST',
          headers: outletHeaders(),
          body: JSON.stringify(body),
        },
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: laundryKeys.all })
    },
  })
}

export function parsePaymentMethodOptions(
  rawItems: readonly Record<string, unknown>[] | undefined,
): PosPaymentMethodOption[] {
  if (!rawItems) return []
  const parsed: PosPaymentMethodOption[] = []
  for (const raw of rawItems) {
    const id = typeof raw.id === 'string' ? raw.id : null
    const name = typeof raw.name === 'string' ? raw.name : null
    const channelRes = PaymentMethodDTOSchema.safeParse(raw.channel)
    if (!id || !name || !channelRes.success) continue
    parsed.push({
      id,
      name,
      channel: channelRes.data,
      accountNumber: typeof raw.accountNumber === 'string' ? raw.accountNumber : null,
      accountHolder: typeof raw.accountHolder === 'string' ? raw.accountHolder : null,
      isActive: typeof raw.isActive === 'boolean' ? raw.isActive : true,
    })
  }
  return parsed.filter((item) => item.isActive)
}

export type VoucherValidateParsed = {
  valid: boolean
  message: string
  discountAmount: number
}

export function parseVoucherValidationResult(raw: Record<string, unknown>): VoucherValidateParsed {
  return {
    valid: Boolean(raw.valid),
    message: typeof raw.message === 'string' ? raw.message : 'Kode voucher tidak valid',
    discountAmount: typeof raw.discountAmount === 'number' ? raw.discountAmount : 0,
  }
}

const MAX_DIMENSION_PX = 1280
const MAX_COMPRESSED_BYTES = 1_500_000

function loadImageElement(file: File): Promise<{
  width: number
  height: number
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  cleanup: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).then((bitmap) => ({
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    }))
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(url),
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Gagal membaca foto dari kamera.'))
    }
    img.src = url
  })
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

/**
 * Compresses a camera or gallery photo on the client to WebP (or JPEG fallback)
 * within 1280px max edge and < 1.5 MB before uploading to R2.
 */
export async function compressEvidencePhoto(file: File): Promise<File> {
  if (typeof document === 'undefined') return file

  const loaded = await loadImageElement(file)
  try {
    const longest = Math.max(loaded.width, loaded.height)
    const scale = longest > MAX_DIMENSION_PX ? MAX_DIMENSION_PX / longest : 1
    const targetW = Math.max(1, Math.round(loaded.width * scale))
    const targetH = Math.max(1, Math.round(loaded.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    loaded.draw(ctx, targetW, targetH)

    let blob = await canvasToBlob(canvas, 'image/webp', 0.82)
    let mime = 'image/webp'
    let ext = 'webp'

    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.82)
      mime = 'image/jpeg'
      ext = 'jpg'
    }

    if (blob && blob.size > MAX_COMPRESSED_BYTES) {
      const lower = await canvasToBlob(canvas, mime, 0.62)
      if (lower) blob = lower
    }

    if (!blob) return file
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'bukti-item'
    return new File([blob], `${baseName}.${ext}`, { type: mime, lastModified: Date.now() })
  } finally {
    loaded.cleanup()
  }
}
