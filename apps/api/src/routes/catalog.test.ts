import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import type { VoucherRowDTO } from '../db/schema'
import type { ApiEnv } from '../env'
import { RepositoryError } from '../http/errors'
import {
  CreateServiceBodySchema,
  CreateVoucherBodySchema,
  evaluateVoucherRow,
  normalizeWorkflowSteps,
  type CatalogRepository,
  type ServiceRecordDTO,
  type VoucherRecordDTO,
} from '../repositories/catalog'
import { createCatalogRoutes } from './catalog'

const ORG_ID = '00000000-0000-4000-8000-000000000101'
const OUTLET_ID = '00000000-0000-4000-8000-000000000201'
const OTHER_OUTLET_ID = '00000000-0000-4000-8000-000000000202'
const SERVICE_ID = '00000000-0000-4000-8000-000000000301'
const INVENTORY_ITEM_ID = '00000000-0000-4000-8000-000000000701'
const VOUCHER_ID = '00000000-0000-4000-8000-000000000901'
const NOW = new Date('2026-12-01T10:00:00.000Z')

function makeServiceRecord(overrides: Partial<ServiceRecordDTO> = {}): ServiceRecordDTO {
  return {
    id: SERVICE_ID,
    organizationId: ORG_ID,
    outletId: OUTLET_ID,
    name: 'Cuci Komplit Reguler',
    description: 'Cuci kering setrika',
    unit: 'kg',
    price: 8000,
    estimatedHours: 48,
    isActive: true,
    steps: [
      { stepKey: 'label', sortOrder: 1, isRequired: true },
      { stepKey: 'cuci', sortOrder: 2, isRequired: true },
      { stepKey: 'rak_penyimpanan', sortOrder: 3, isRequired: true },
    ],
    inventoryUsage: [{ inventoryItemId: INVENTORY_ITEM_ID, quantityPerUnit: 25 }],
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  }
}

function makeVoucherRow(overrides: Partial<VoucherRowDTO> = {}): VoucherRowDTO {
  return {
    id: VOUCHER_ID,
    organizationId: ORG_ID,
    outletId: null,
    code: 'HEMAT20',
    discountType: 'percent',
    value: 20,
    minSubtotal: 20000,
    maxDiscount: 15000,
    usageLimit: 100,
    usedCount: 5,
    validFrom: new Date('2026-11-01T00:00:00.000Z'),
    validUntil: new Date('2026-12-31T23:59:59.000Z'),
    isActive: true,
    createdBy: null,
    updatedBy: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

function makeVoucherRecord(overrides: Partial<VoucherRecordDTO> = {}): VoucherRecordDTO {
  return {
    id: VOUCHER_ID,
    organizationId: ORG_ID,
    outletId: null,
    code: 'HEMAT20',
    discountType: 'percent',
    value: 20,
    minSubtotal: 20000,
    maxDiscount: 15000,
    usageLimit: 100,
    usedCount: 5,
    validFrom: '2026-11-01T00:00:00.000Z',
    validUntil: '2026-12-31T23:59:59.000Z',
    isActive: true,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  }
}

function createMockCatalogRepo(overrides: Partial<CatalogRepository> = {}): CatalogRepository {
  return {
    listServices: vi.fn().mockResolvedValue({ items: [], limit: 20, offset: 0, total: 0 }),
    getService: vi.fn().mockResolvedValue(null),
    createService: vi.fn().mockResolvedValue(makeServiceRecord()),
    updateService: vi.fn().mockResolvedValue(makeServiceRecord()),
    deleteService: vi.fn().mockResolvedValue('deleted'),

    listFragrances: vi.fn().mockResolvedValue({ items: [], limit: 20, offset: 0, total: 0 }),
    getFragrance: vi.fn().mockResolvedValue(null),
    createFragrance: vi.fn().mockResolvedValue({}),
    updateFragrance: vi.fn().mockResolvedValue(null),
    deleteFragrance: vi.fn().mockResolvedValue('deleted'),

    listMasterItems: vi.fn().mockResolvedValue({ items: [], limit: 20, offset: 0, total: 0 }),
    getMasterItem: vi.fn().mockResolvedValue(null),
    createMasterItem: vi.fn().mockResolvedValue({}),
    updateMasterItem: vi.fn().mockResolvedValue(null),
    deleteMasterItem: vi.fn().mockResolvedValue('deleted'),

    listPaymentMethods: vi.fn().mockResolvedValue({ items: [], limit: 20, offset: 0, total: 0 }),
    getPaymentMethod: vi.fn().mockResolvedValue(null),
    createPaymentMethod: vi.fn().mockResolvedValue({}),
    updatePaymentMethod: vi.fn().mockResolvedValue(null),
    deletePaymentMethod: vi.fn().mockResolvedValue('deleted'),

    listVouchers: vi.fn().mockResolvedValue({ items: [], limit: 20, offset: 0, total: 0 }),
    getVoucher: vi.fn().mockResolvedValue(null),
    createVoucher: vi.fn().mockResolvedValue(makeVoucherRecord()),
    updateVoucher: vi.fn().mockResolvedValue(null),
    deleteVoucher: vi.fn().mockResolvedValue('deleted'),
    validateVoucher: vi.fn().mockResolvedValue({
      valid: true,
      reason: null,
      message: 'Voucher valid',
      discountAmount: 10000,
      finalSubtotal: 40000,
      voucher: makeVoucherRecord(),
    }),
    ...overrides,
  }
}

function mountCatalogApp(
  repo: CatalogRepository,
  role: 'owner' | 'admin' | 'viewer' | null = 'owner',
) {
  const app = new Hono<ApiEnv>()
  app.use('*', async (c, next) => {
    c.set('organizationRole', role)
    c.set('principal', {
      user: {
        id: '00000000-0000-4000-8000-000000000010',
        email: 'owner@babehwash.id',
        fullName: 'Owner BabehWash',
        avatarPreset: 'preset-01',
        hasCustomAvatar: false,
        avatarUrl: '/avatars/preset-01.png',
      },
      memberships: [
        { organizationId: ORG_ID, organizationName: 'BabehWash Laundry', role: role ?? 'owner' },
      ],
      activeOrganizationId: ORG_ID,
    })
    await next()
  })
  app.route('/organizations/:organizationId/catalog', createCatalogRoutes({ repository: repo }))
  return app
}

describe('catalog workflow steps & voucher validation', () => {
  it('validates and sorts service workflow steps and rejects duplicates or unknown keys', () => {
    const valid = CreateServiceBodySchema.safeParse({
      name: 'Cuci Sepatu',
      unit: 'pasang',
      price: 35000,
      estimatedHours: 72,
      steps: [
        { stepKey: 'detailing', sortOrder: 3, isRequired: true },
        { stepKey: 'label', sortOrder: 1, isRequired: true },
        { stepKey: 'cleaning', sortOrder: 2, isRequired: false },
      ],
      inventoryUsage: [{ inventoryItemId: INVENTORY_ITEM_ID, quantityPerUnit: 20 }],
    })
    expect(valid.success).toBe(true)

    const normalized = normalizeWorkflowSteps([
      { stepKey: 'detailing', sortOrder: 3, isRequired: true },
      { stepKey: 'label', sortOrder: 1, isRequired: true },
      { stepKey: 'cleaning', sortOrder: 2, isRequired: false },
    ])
    expect(normalized.map((s) => s.stepKey)).toEqual(['label', 'cleaning', 'detailing'])

    const duplicateSteps = CreateServiceBodySchema.safeParse({
      name: 'Invalid Duplicate',
      unit: 'kg',
      price: 5000,
      steps: [
        { stepKey: 'cuci', sortOrder: 1, isRequired: true },
        { stepKey: 'cuci', sortOrder: 2, isRequired: true },
      ],
    })
    expect(duplicateSteps.success).toBe(false)

    const unknownStep = CreateServiceBodySchema.safeParse({
      name: 'Invalid Unknown',
      unit: 'kg',
      price: 5000,
      steps: [{ stepKey: 'flying', sortOrder: 1, isRequired: true }],
    })
    expect(unknownStep.success).toBe(false)

    const emptySteps = CreateServiceBodySchema.safeParse({
      name: 'Empty Steps',
      unit: 'kg',
      price: 5000,
      steps: [],
    })
    expect(emptySteps.success).toBe(false)

    const duplicateUsage = CreateServiceBodySchema.safeParse({
      name: 'Dup Usage',
      unit: 'kg',
      price: 5000,
      steps: [{ stepKey: 'cuci', sortOrder: 1, isRequired: true }],
      inventoryUsage: [
        { inventoryItemId: INVENTORY_ITEM_ID, quantityPerUnit: 10 },
        { inventoryItemId: INVENTORY_ITEM_ID, quantityPerUnit: 15 },
      ],
    })
    expect(duplicateUsage.success).toBe(false)
  })

  it('evaluates voucher rules (percent cap, fixed cap, minSubtotal, dates, usageLimit, outlet)', () => {
    const percentRow = makeVoucherRow()
    const okPercent = evaluateVoucherRow({
      row: percentRow,
      subtotal: 100000,
      outletId: OUTLET_ID,
      now: NOW,
    })
    expect(okPercent.valid).toBe(true)
    expect(okPercent.discountAmount).toBe(15000) // 20% of 100k = 20k, capped at maxDiscount 15k
    expect(okPercent.finalSubtotal).toBe(85000)

    const fixedRow = makeVoucherRow({
      discountType: 'fixed',
      value: 25000,
      maxDiscount: null,
      minSubtotal: 10000,
    })
    const okFixedCapped = evaluateVoucherRow({
      row: fixedRow,
      subtotal: 15000,
      now: NOW,
    })
    expect(okFixedCapped.valid).toBe(true)
    expect(okFixedCapped.discountAmount).toBe(15000)
    expect(okFixedCapped.finalSubtotal).toBe(0)

    expect(evaluateVoucherRow({ row: null, subtotal: 50000, now: NOW }).reason).toBe('not_found')
    expect(
      evaluateVoucherRow({
        row: makeVoucherRow({ isActive: false }),
        subtotal: 50000,
        now: NOW,
      }).reason,
    ).toBe('inactive')
    expect(
      evaluateVoucherRow({
        row: makeVoucherRow({ outletId: OUTLET_ID }),
        subtotal: 50000,
        outletId: OTHER_OUTLET_ID,
        now: NOW,
      }).reason,
    ).toBe('outlet_mismatch')
    expect(
      evaluateVoucherRow({
        row: makeVoucherRow({ validFrom: new Date('2026-12-10T00:00:00.000Z') }),
        subtotal: 50000,
        now: NOW,
      }).reason,
    ).toBe('not_started')
    expect(
      evaluateVoucherRow({
        row: makeVoucherRow({ validUntil: new Date('2026-11-30T23:59:59.000Z') }),
        subtotal: 50000,
        now: NOW,
      }).reason,
    ).toBe('expired')
    expect(
      evaluateVoucherRow({
        row: makeVoucherRow({ usageLimit: 10, usedCount: 10 }),
        subtotal: 50000,
        now: NOW,
      }).reason,
    ).toBe('usage_limit_reached')
    expect(
      evaluateVoucherRow({
        row: makeVoucherRow({ minSubtotal: 60000 }),
        subtotal: 50000,
        now: NOW,
      }).reason,
    ).toBe('min_subtotal_not_met')
  })

  it('rejects percent vouchers above 100 or inverted validity dates at schema boundary', () => {
    expect(
      CreateVoucherBodySchema.safeParse({
        code: 'OVER100',
        discountType: 'percent',
        value: 120,
      }).success,
    ).toBe(false)

    expect(
      CreateVoucherBodySchema.safeParse({
        code: 'BADDATE',
        discountType: 'fixed',
        value: 5000,
        validFrom: '2026-12-10T00:00:00.000Z',
        validUntil: '2026-12-01T00:00:00.000Z',
      }).success,
    ).toBe(false)
  })
})

describe('routes/catalog', () => {
  it('supports paginated & searchable listing with outlet header fallback', async () => {
    const repo = createMockCatalogRepo({
      listServices: vi.fn().mockResolvedValue({
        items: [makeServiceRecord()],
        limit: 10,
        offset: 5,
        total: 1,
      }),
    })
    const app = mountCatalogApp(repo)

    const res = await app.request(
      `/organizations/${ORG_ID}/catalog/services?limit=10&offset=5&search=komplit&isActive=true`,
      {
        headers: { 'X-Outlet-Id': OUTLET_ID },
      },
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { items: ServiceRecordDTO[]; total: number }
    expect(body.total).toBe(1)
    expect(body.items[0]?.name).toBe('Cuci Komplit Reguler')
    expect(repo.listServices).toHaveBeenCalledWith(ORG_ID, {
      limit: 10,
      offset: 5,
      search: 'komplit',
      isActive: true,
      outletId: OUTLET_ID,
    })
  })

  it('creates a service, validates workflow steps, and enforces write RBAC', async () => {
    const repo = createMockCatalogRepo()
    const ownerApp = mountCatalogApp(repo, 'owner')

    const badRes = await ownerApp.request(`/organizations/${ORG_ID}/catalog/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Service',
        unit: 'kg',
        price: 7000,
        steps: [
          { stepKey: 'cuci', sortOrder: 1 },
          { stepKey: 'cuci', sortOrder: 2 },
        ],
      }),
    })
    expect(badRes.status).toBe(400)

    const okRes = await ownerApp.request(`/organizations/${ORG_ID}/catalog/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outletId: OUTLET_ID,
        name: 'Cuci Komplit Reguler',
        unit: 'kg',
        price: 8000,
        estimatedHours: 48,
        steps: [
          { stepKey: 'label', sortOrder: 1 },
          { stepKey: 'cuci', sortOrder: 2 },
        ],
        inventoryUsage: [{ inventoryItemId: INVENTORY_ITEM_ID, quantityPerUnit: 25 }],
      }),
    })
    expect(okRes.status).toBe(201)
    expect(repo.createService).toHaveBeenCalledTimes(1)

    const viewerApp = mountCatalogApp(repo, 'viewer')
    const forbiddenRes = await viewerApp.request(`/organizations/${ORG_ID}/catalog/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Blocked',
        unit: 'kg',
        price: 8000,
        steps: [{ stepKey: 'cuci', sortOrder: 1 }],
      }),
    })
    expect(forbiddenRes.status).toBe(403)
  })

  it('allows viewer/cashier to validate vouchers and handles conflict errors on create/delete', async () => {
    const repo = createMockCatalogRepo({
      createVoucher: vi
        .fn()
        .mockRejectedValue(new RepositoryError('conflict', 'Kode voucher sudah dipakai')),
      deletePaymentMethod: vi.fn().mockResolvedValue('conflict'),
    })
    const viewerApp = mountCatalogApp(repo, 'viewer')
    const validateRes = await viewerApp.request(
      `/organizations/${ORG_ID}/catalog/vouchers/validate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Outlet-Id': OUTLET_ID,
        },
        body: JSON.stringify({
          code: 'HEMAT20',
          subtotal: 50000,
        }),
      },
    )
    expect(validateRes.status).toBe(200)
    expect(repo.validateVoucher).toHaveBeenCalledWith(ORG_ID, {
      code: 'HEMAT20',
      subtotal: 50000,
      outletId: OUTLET_ID,
    })

    const ownerApp = mountCatalogApp(repo, 'owner')
    const dupVoucherRes = await ownerApp.request(`/organizations/${ORG_ID}/catalog/vouchers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'HEMAT20',
        discountType: 'fixed',
        value: 5000,
      }),
    })
    expect(dupVoucherRes.status).toBe(409)

    const delConflictRes = await ownerApp.request(
      `/organizations/${ORG_ID}/catalog/payment-methods/${VOUCHER_ID}`,
      { method: 'DELETE' },
    )
    expect(delConflictRes.status).toBe(409)
  })
})
