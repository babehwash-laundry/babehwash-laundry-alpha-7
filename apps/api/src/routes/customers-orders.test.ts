import type { RoleDTO } from '@babehwash-laundry-alpha-7/shared/auth'
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import type { Database } from '../db/client'
import type { ApiEnv } from '../env'
import type { OrderDetail } from '../repositories/orders'
import { createMemoryAttachmentStorage } from '../storage/r2'
import { createCustomerRoutes } from './customers'
import { createDeletionRequestRoutes } from './deletion-requests'
import { createOrderRoutes } from './orders'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OUTLET_ID = '22222222-2222-4222-8222-222222222222'
const CUSTOMER_ID = '33333333-3333-4333-8333-333333333333'
const ORDER_ID = '66666666-6666-4666-8666-666666666666'
const ITEM_ID = '77777777-7777-4777-8777-777777777777'
const REQ_ID = '99999999-9999-4999-8999-999999999999'
const USER_ID = '88888888-8888-4888-8888-888888888888'

function mountOrgTestApp(options: {
  role: RoleDTO
  storage?: ReturnType<typeof createMemoryAttachmentStorage>
  customerRoutes?: ReturnType<typeof createCustomerRoutes>
  orderRoutes?: ReturnType<typeof createOrderRoutes>
  deletionRequestRoutes?: ReturnType<typeof createDeletionRequestRoutes>
}) {
  const app = new Hono<ApiEnv>()
  const fakeDb = {} as Database

  app.use('*', async (c, next) => {
    c.set('principal', {
      user: {
        id: USER_ID,
        email: 'staff@babehwash.id',
        fullName: 'Staff Babeh',
        avatarPreset: 'preset-01',
        hasCustomAvatar: false,
        avatarUrl: '/avatars/preset-01.svg',
      },
      memberships: [
        {
          organizationId: ORG_ID,
          organizationName: 'BabehWash',
          role: options.role,
        },
      ],
      activeOrganizationId: ORG_ID,
    })
    c.set('organizationRole', options.role)
    c.set('getDatabase', () => ({ db: fakeDb, client: {} as never }))
    if (options.storage) {
      c.set('storage', options.storage)
    }
    await next()
  })

  if (options.customerRoutes) {
    app.route('/organizations/:organizationId/customers', options.customerRoutes)
  }
  if (options.orderRoutes) {
    app.route('/organizations/:organizationId/orders', options.orderRoutes)
  }
  if (options.deletionRequestRoutes) {
    app.route('/organizations/:organizationId/deletion-requests', options.deletionRequestRoutes)
  }

  return app
}

function makeSampleOrder(): OrderDetail {
  return {
    id: ORDER_ID,
    organizationId: ORG_ID,
    outletId: OUTLET_ID,
    outletCode: 'BDG01',
    outletName: 'BabehWash Bandung',
    outletAddress: 'Jl. Dago 10',
    outletPhone: '081200001111',
    outletFonnteToken: 'secret-outlet-fonnte-token',
    customerId: CUSTOMER_ID,
    customerName: 'Budi Santoso',
    customerWhatsapp: '081234567890',
    customerAddress: 'Jl. Braga 5',
    orderNumber: 'BW-BDG01-20261201-0001',
    code: 'BW-BDG01-20261201-0001',
    qrToken: 'abcdef1234567890abcdef1234567890',
    orderDate: '2026-12-01T08:00:00.000Z',
    estimatedReadyAt: '2026-12-02T08:00:00.000Z',
    status: 'received',
    paymentTiming: 'full_now',
    paymentStatus: 'paid',
    voucherId: null,
    voucherCode: null,
    subtotal: 30_000,
    discountAmount: 0,
    discount: 0,
    taxAmount: 3_000,
    serviceFee: 1_000,
    totalAmount: 34_000,
    total: 34_000,
    paidAmount: 34_000,
    storageRack: null,
    needsPickup: false,
    needsDelivery: false,
    note: null,
    deletedAt: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    lines: [
      {
        id: 'line-1',
        serviceId: '44444444-4444-4444-8444-444444444444',
        serviceName: 'Cuci Komplit',
        serviceUnit: 'kg',
        fragranceId: null,
        fragranceName: 'Sakura',
        quantity: 3,
        unitPrice: 10_000,
        subtotal: 30_000,
        items: [],
      },
    ],
    payments: [],
    productionSteps: [],
  }
}

describe('customers routes', () => {
  it('validates whatsappNumber on POST and returns 201 on valid customer', async () => {
    const createCustomer = vi.fn().mockResolvedValue({
      id: CUSTOMER_ID,
      organizationId: ORG_ID,
      outletId: null,
      fullName: 'Siti Aminah',
      whatsappNumber: '081234567890',
      gender: 'female',
      address: null,
      salutation: null,
      birthDayMonth: null,
      institution: null,
      email: null,
      religion: null,
      notes: null,
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    })

    const app = mountOrgTestApp({
      role: 'admin',
      customerRoutes: createCustomerRoutes({ createCustomer }),
    })

    const invalidRes = await app.request(`/organizations/${ORG_ID}/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Siti', whatsappNumber: 'invalid-phone' }),
    })
    expect(invalidRes.status).toBe(400)

    const validRes = await app.request(`/organizations/${ORG_ID}/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Siti Aminah',
        whatsappNumber: '081234567890',
        gender: 'female',
      }),
    })
    expect(validRes.status).toBe(201)
    expect(createCustomer).toHaveBeenCalledTimes(1)
  })
})

describe('orders routes', () => {
  it('strips outletFonnteToken from GET /:id response', async () => {
    const app = mountOrgTestApp({
      role: 'admin',
      orderRoutes: createOrderRoutes({
        findOrderById: vi.fn().mockResolvedValue(makeSampleOrder()),
      }),
    })

    const res = await app.request(`/organizations/${ORG_ID}/orders/${ORDER_ID}`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body.orderNumber).toBe('BW-BDG01-20261201-0001')
    expect(body.outletFonnteToken).toBeUndefined()
  })

  it('POST /:id/send-wa formats receipt, sends via Fonnte, and records wa_notification_logs', async () => {
    const sendFonnteMessage = vi.fn().mockResolvedValue({
      ok: true,
      target: '6281234567890',
      statusCode: 200,
      messageId: 'fonnte-msg-123',
      detail: 'success',
      raw: { status: true, id: 'fonnte-msg-123' },
    })
    const createWaNotificationLog = vi.fn().mockResolvedValue({
      id: 'log-1',
      status: 'sent',
      createdAt: '2026-12-01T08:01:00.000Z',
    })

    const app = mountOrgTestApp({
      role: 'admin',
      orderRoutes: createOrderRoutes({
        findOrderById: vi.fn().mockResolvedValue(makeSampleOrder()),
        sendFonnteMessage,
        createWaNotificationLog,
      }),
    })

    const res = await app.request(`/organizations/${ORG_ID}/orders/${ORDER_ID}/send-wa`, {
      method: 'POST',
    })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { success: boolean; messageId: string | null }
    expect(body.success).toBe(true)
    expect(body.messageId).toBe('fonnte-msg-123')

    expect(sendFonnteMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'secret-outlet-fonnte-token',
        target: '081234567890',
        message: expect.stringContaining('BW-BDG01-20261201-0001'),
      }),
    )
    expect(createWaNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          organizationId: ORG_ID,
          outletId: OUTLET_ID,
          orderId: ORDER_ID,
          status: 'sent',
          providerMessageId: 'fonnte-msg-123',
          sentByUserId: USER_ID,
        }),
      }),
    )
  })

  it('streams stored evidence photo on GET /:id/items/:itemId/photo', async () => {
    const storage = createMemoryAttachmentStorage()
    const key = `${ORG_ID}/orders/${ORDER_ID}/items/${ITEM_ID}/photo.webp`
    await storage.put(key, new Uint8Array([0x52, 0x49, 0x46, 0x46]), {
      contentType: 'image/webp',
    })

    const app = mountOrgTestApp({
      role: 'admin',
      storage,
      orderRoutes: createOrderRoutes({
        findOrderItemPhoto: vi.fn().mockResolvedValue({ id: ITEM_ID, photoObjectKey: key }),
      }),
    })

    const res = await app.request(
      `/organizations/${ORG_ID}/orders/${ORDER_ID}/items/${ITEM_ID}/photo`,
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/webp')
  })
})

describe('deletion-requests RBAC routes', () => {
  it('forbids viewer role from listing or resolving deletion requests', async () => {
    const app = mountOrgTestApp({
      role: 'viewer',
      deletionRequestRoutes: createDeletionRequestRoutes({
        findDeletionRequestList: vi.fn(),
        resolveDeletionRequest: vi.fn(),
      }),
    })

    const listRes = await app.request(`/organizations/${ORG_ID}/deletion-requests`)
    expect(listRes.status).toBe(403)

    const resolveRes = await app.request(
      `/organizations/${ORG_ID}/deletion-requests/${REQ_ID}/resolve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'approved' }),
      },
    )
    expect(resolveRes.status).toBe(403)
  })

  it('allows owner/admin to list and resolve deletion requests', async () => {
    const resolveDeletionRequest = vi.fn().mockResolvedValue({
      request: {
        id: REQ_ID,
        status: 'approved',
      },
      restoredInventoryCount: 2,
    })

    const app = mountOrgTestApp({
      role: 'owner',
      deletionRequestRoutes: createDeletionRequestRoutes({
        findDeletionRequestList: vi.fn().mockResolvedValue({
          items: [],
          limit: 20,
          offset: 0,
          total: 0,
        }),
        resolveDeletionRequest,
      }),
    })

    const listRes = await app.request(`/organizations/${ORG_ID}/deletion-requests`)
    expect(listRes.status).toBe(200)

    const resolveRes = await app.request(
      `/organizations/${ORG_ID}/deletion-requests/${REQ_ID}/resolve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'approved', resolutionNote: 'OK' }),
      },
    )
    expect(resolveRes.status).toBe(200)
    expect(resolveDeletionRequest).toHaveBeenCalledTimes(1)
  })
})
