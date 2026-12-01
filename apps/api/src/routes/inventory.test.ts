import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import type { ApiEnv } from '../env'
import { RepositoryError } from '../http/errors'
import {
  AdjustInventoryStockBodySchema,
  computeStockAdjustment,
  type InventoryItemRecordDTO,
  type InventoryMovementRecordDTO,
  type InventoryRepository,
} from '../repositories/inventory'
import { createInventoryRoutes } from './inventory'

const ORG_ID = '00000000-0000-4000-8000-000000000101'
const OUTLET_ID = '00000000-0000-4000-8000-000000000201'
const ITEM_ID = '00000000-0000-4000-8000-000000000701'
const MOVEMENT_ID = '00000000-0000-4000-8000-000000000750'
const NOW = '2026-12-01T10:00:00.000Z'

function makeItem(overrides: Partial<InventoryItemRecordDTO> = {}): InventoryItemRecordDTO {
  return {
    id: ITEM_ID,
    organizationId: ORG_ID,
    outletId: OUTLET_ID,
    name: 'Detergen Cair Konsentrat',
    unit: 'ml',
    stock: 5000,
    minStock: 1000,
    isActive: true,
    isLowStock: false,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

function makeMovement(
  overrides: Partial<InventoryMovementRecordDTO> = {},
): InventoryMovementRecordDTO {
  return {
    id: MOVEMENT_ID,
    organizationId: ORG_ID,
    outletId: OUTLET_ID,
    inventoryItemId: ITEM_ID,
    inventoryItemName: 'Detergen Cair Konsentrat',
    unit: 'ml',
    type: 'in',
    quantity: 500,
    balanceAfter: 5500,
    orderId: null,
    note: 'Restok supplier',
    actorUserId: '00000000-0000-4000-8000-000000000010',
    actorName: 'Owner BabehWash',
    createdAt: NOW,
    ...overrides,
  }
}

function createMockInventoryRepo(
  overrides: Partial<InventoryRepository> = {},
): InventoryRepository {
  return {
    listItems: vi.fn().mockResolvedValue({ items: [], limit: 20, offset: 0, total: 0 }),
    getItem: vi.fn().mockResolvedValue(null),
    createItem: vi.fn().mockResolvedValue(makeItem()),
    updateItem: vi.fn().mockResolvedValue(makeItem()),
    deleteItem: vi.fn().mockResolvedValue('deleted'),
    adjustStock: vi.fn().mockResolvedValue({
      item: makeItem({ stock: 5500 }),
      movement: makeMovement(),
    }),
    listMovements: vi.fn().mockResolvedValue({ items: [], limit: 20, offset: 0, total: 0 }),
    ...overrides,
  }
}

function mountInventoryApp(
  repo: InventoryRepository,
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
  app.route('/organizations/:organizationId/inventory', createInventoryRoutes({ repository: repo }))
  return app
}

describe('inventory stock calculation', () => {
  it('computes in, out, signed adjustment, and targetStock opname cleanly', () => {
    expect(computeStockAdjustment({ currentStock: 100, type: 'in', quantity: 25.5 })).toEqual({
      delta: 25.5,
      nextStock: 125.5,
    })

    expect(computeStockAdjustment({ currentStock: 100, type: 'out', quantity: 40.25 })).toEqual({
      delta: -40.25,
      nextStock: 59.75,
    })

    expect(
      computeStockAdjustment({ currentStock: 100, type: 'adjustment', quantity: -12.5 }),
    ).toEqual({
      delta: -12.5,
      nextStock: 87.5,
    })

    expect(
      computeStockAdjustment({ currentStock: 100, type: 'adjustment', targetStock: 80 }),
    ).toEqual({
      delta: -20,
      nextStock: 80,
    })

    expect(() => computeStockAdjustment({ currentStock: 10, type: 'out', quantity: 20 })).toThrow(
      RepositoryError,
    )

    expect(() =>
      computeStockAdjustment({ currentStock: 10, type: 'adjustment', quantity: -15 }),
    ).toThrow(RepositoryError)
  })

  it('validates adjust payload schema rules', () => {
    expect(AdjustInventoryStockBodySchema.safeParse({ type: 'in', quantity: 0 }).success).toBe(
      false,
    )
    expect(AdjustInventoryStockBodySchema.safeParse({ type: 'out', quantity: -5 }).success).toBe(
      false,
    )
    expect(AdjustInventoryStockBodySchema.safeParse({ type: 'adjustment' }).success).toBe(false)
    expect(
      AdjustInventoryStockBodySchema.safeParse({ type: 'adjustment', quantity: 0 }).success,
    ).toBe(false)
    expect(
      AdjustInventoryStockBodySchema.safeParse({ type: 'adjustment', targetStock: 0 }).success,
    ).toBe(true)
  })
})

describe('routes/inventory', () => {
  it('lists inventory items with pagination, search, and lowStockOnly filter', async () => {
    const repo = createMockInventoryRepo({
      listItems: vi.fn().mockResolvedValue({
        items: [makeItem({ stock: 200, minStock: 1000, isLowStock: true })],
        limit: 10,
        offset: 0,
        total: 1,
      }),
    })
    const app = mountInventoryApp(repo)

    const res = await app.request(
      `/organizations/${ORG_ID}/inventory/items?limit=10&offset=0&search=detergen&lowStockOnly=true`,
      { headers: { 'X-Outlet-Id': OUTLET_ID } },
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { items: InventoryItemRecordDTO[]; total: number }
    expect(body.items[0]?.isLowStock).toBe(true)
    expect(repo.listItems).toHaveBeenCalledWith(ORG_ID, {
      limit: 10,
      offset: 0,
      search: 'detergen',
      lowStockOnly: true,
      outletId: OUTLET_ID,
    })
  })

  it('creates an inventory item using X-Outlet-Id fallback and rejects missing outletId', async () => {
    const repo = createMockInventoryRepo()
    const app = mountInventoryApp(repo)

    const missingOutlet = await app.request(`/organizations/${ORG_ID}/inventory/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Plastik PE', unit: 'pcs', stock: 100, minStock: 20 }),
    })
    expect(missingOutlet.status).toBe(400)

    const okRes = await app.request(`/organizations/${ORG_ID}/inventory/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Outlet-Id': OUTLET_ID,
      },
      body: JSON.stringify({ name: 'Plastik PE', unit: 'pcs', stock: 100, minStock: 20 }),
    })
    expect(okRes.status).toBe(201)
    expect(repo.createItem).toHaveBeenCalledWith(
      ORG_ID,
      {
        outletId: OUTLET_ID,
        name: 'Plastik PE',
        unit: 'pcs',
        stock: 100,
        minStock: 20,
        isActive: true,
      },
      expect.objectContaining({ userId: '00000000-0000-4000-8000-000000000010' }),
    )
  })

  it('adjusts stock, returns 409 on insufficient stock, and lists movements', async () => {
    const repo = createMockInventoryRepo({
      adjustStock: vi
        .fn()
        .mockResolvedValueOnce({
          item: makeItem({ stock: 5500 }),
          movement: makeMovement(),
        })
        .mockRejectedValueOnce(new RepositoryError('conflict', 'Stok inventori tidak mencukupi')),
      listMovements: vi.fn().mockResolvedValue({
        items: [makeMovement()],
        limit: 20,
        offset: 0,
        total: 1,
      }),
    })
    const app = mountInventoryApp(repo)

    const adjustOk = await app.request(
      `/organizations/${ORG_ID}/inventory/items/${ITEM_ID}/adjust`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'in', quantity: 500, note: 'Restok supplier' }),
      },
    )
    expect(adjustOk.status).toBe(200)
    const adjustBody = (await adjustOk.json()) as {
      item: InventoryItemRecordDTO
      movement: InventoryMovementRecordDTO
    }
    expect(adjustBody.item.stock).toBe(5500)
    expect(adjustBody.movement.balanceAfter).toBe(5500)

    const adjustConflict = await app.request(
      `/organizations/${ORG_ID}/inventory/items/${ITEM_ID}/adjust`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'out', quantity: 99999 }),
      },
    )
    expect(adjustConflict.status).toBe(409)

    const movementsRes = await app.request(
      `/organizations/${ORG_ID}/inventory/movements?inventoryItemId=${ITEM_ID}&type=in`,
    )
    expect(movementsRes.status).toBe(200)
    expect(repo.listMovements).toHaveBeenCalledWith(ORG_ID, {
      inventoryItemId: ITEM_ID,
      type: 'in',
    })

    const viewerApp = mountInventoryApp(repo, 'viewer')
    const forbiddenAdjust = await viewerApp.request(
      `/organizations/${ORG_ID}/inventory/items/${ITEM_ID}/adjust`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'in', quantity: 100 }),
      },
    )
    expect(forbiddenAdjust.status).toBe(403)
  })
})
