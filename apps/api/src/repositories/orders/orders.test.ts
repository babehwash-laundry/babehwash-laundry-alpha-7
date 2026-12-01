import { describe, expect, it, vi } from 'vitest'
import type { Database } from '../../db/client'
import {
  courierTasks,
  inventoryItems,
  inventoryMovements,
  orderDeletionRequests,
  orderItems,
  orderLines,
  orderPayments,
  orderProductionSteps,
  orders,
  vouchers,
} from '../../db/schema'
import { RepositoryError } from '../../http/errors'
import { createOrder } from './createOrder'
import {
  computeOrderTotals,
  derivePaymentStatus,
  formatOrderNumber,
  generateQrToken,
  validateInitialPayments,
} from './pricing'
import { resolveDeletionRequest } from './resolveDeletionRequest'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OUTLET_ID = '22222222-2222-4222-8222-222222222222'
const CUSTOMER_ID = '33333333-3333-4333-8333-333333333333'
const SERVICE_ID = '44444444-4444-4444-8444-444444444444'
const INV_ITEM_ID = '55555555-5555-4555-8555-555555555555'
const ORDER_ID = '66666666-6666-4666-8666-666666666666'
const LINE_ID = '77777777-7777-4777-8777-777777777777'
const USER_ID = '88888888-8888-4888-8888-888888888888'
const REQ_ID = '99999999-9999-4999-8999-999999999999'

describe('order pricing & identifiers', () => {
  it('computes authoritative subtotal, percent voucher with maxDiscount cap, tax, and serviceFee', () => {
    const totals = computeOrderTotals({
      lines: [
        {
          serviceId: SERVICE_ID,
          serviceName: 'Cuci Komplit',
          unitPrice: 10_000,
          quantity: 3.5,
          estimatedHours: 24,
        },
        {
          serviceId: '44444444-4444-4444-8444-444444444445',
          serviceName: 'Cuci Bedcover',
          unitPrice: 30_000,
          quantity: 1,
          estimatedHours: 48,
        },
      ],
      voucher: {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        code: 'HEMAT20',
        discountType: 'percent',
        value: 20,
        minSubtotal: 50_000,
        maxDiscount: 10_000,
        usageLimit: 100,
        usedCount: 5,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validUntil: new Date('2027-01-01T00:00:00Z'),
        isActive: true,
      },
      taxRateBps: 1100, // 11%
      serviceFee: 2_000,
      now: new Date('2026-06-01T00:00:00Z'),
    })

    // subtotal = 35_000 + 30_000 = 65_000
    // 20% of 65_000 = 13_000 -> capped to 10_000
    // taxableBase = 55_000; tax = 11% * 55_000 = 6_050
    // total = 55_000 + 6_050 + 2_000 = 63_050
    expect(totals.subtotal).toBe(65_000)
    expect(totals.discountAmount).toBe(10_000)
    expect(totals.taxAmount).toBe(6_050)
    expect(totals.serviceFee).toBe(2_000)
    expect(totals.totalAmount).toBe(63_050)
    expect(totals.maxEstimatedHours).toBe(48)
  })

  it('rejects expired or under-minimum vouchers', () => {
    expect(() =>
      computeOrderTotals({
        lines: [
          {
            serviceId: SERVICE_ID,
            serviceName: 'Cuci Kiloan',
            unitPrice: 10_000,
            quantity: 2,
            estimatedHours: 24,
          },
        ],
        voucher: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          code: 'EXPIRED',
          discountType: 'fixed',
          value: 5_000,
          minSubtotal: 0,
          maxDiscount: null,
          usageLimit: null,
          usedCount: 0,
          validFrom: null,
          validUntil: new Date('2025-01-01T00:00:00Z'),
          isActive: true,
        },
        taxRateBps: 0,
        serviceFee: 0,
        now: new Date('2026-06-01T00:00:00Z'),
      }),
    ).toThrow(RepositoryError)
  })

  it('formats BW-{OUTLET_CODE}-{YYYYMMDD}-{SEQ} in Asia/Jakarta and generates random qrToken', () => {
    // 2026-12-01T18:00:00Z is 2026-12-02T01:00:00+07:00 in Jakarta
    const orderNumber = formatOrderNumber({
      outletCode: 'jkt-01',
      date: new Date('2026-12-01T18:00:00.000Z'),
      sequence: 7,
    })
    expect(orderNumber).toBe('BW-JKT01-20261202-0007')

    const tokenA = generateQrToken()
    const tokenB = generateQrToken()
    expect(tokenA).toMatch(/^[a-f0-9]{32}$/)
    expect(tokenA).not.toBe(tokenB)
  })

  it('derives paymentStatus and enforces full_now payment timing', () => {
    expect(derivePaymentStatus({ totalAmount: 50_000, paidAmount: 0 })).toBe('unpaid')
    expect(derivePaymentStatus({ totalAmount: 50_000, paidAmount: 20_000 })).toBe('partial')
    expect(derivePaymentStatus({ totalAmount: 50_000, paidAmount: 50_000 })).toBe('paid')

    expect(() =>
      validateInitialPayments({
        paymentTiming: 'full_now',
        totalAmount: 50_000,
        paidAmount: 25_000,
      }),
    ).toThrow(RepositoryError)
  })
})

describe('createOrder transactional flow', () => {
  it('generates orderNumber/QR, seeds production steps & courier tasks, and atomically deducts inventory', async () => {
    const insertedByTable = new Map<unknown, unknown[]>()
    const updatedTables: unknown[] = []
    let selectCall = 0

    const createdAt = new Date('2026-12-01T08:00:00.000Z')
    const mockTx = {
      query: {
        outlets: {
          findFirst: vi.fn().mockResolvedValue({
            id: OUTLET_ID,
            organizationId: ORG_ID,
            code: 'BDG01',
            name: 'BabehWash Bandung',
            address: 'Jl. Dago 10',
            phone: '081200001111',
            fonnteToken: null,
            taxRateBps: 1000, // 10%
            serviceFee: 1_000,
            isActive: true,
          }),
        },
        customers: {
          findFirst: vi.fn().mockResolvedValue({
            id: CUSTOMER_ID,
            organizationId: ORG_ID,
            fullName: 'Budi Santoso',
            whatsappNumber: '081234567890',
            address: 'Jl. Braga 5',
          }),
        },
        vouchers: {
          findFirst: vi.fn().mockResolvedValue(null),
        },
        orders: {
          findFirst: vi.fn().mockResolvedValue({
            id: ORDER_ID,
            organizationId: ORG_ID,
            outletId: OUTLET_ID,
            customerId: CUSTOMER_ID,
            orderNumber: 'BW-BDG01-20261201-0002',
            qrToken: 'abcdef1234567890abcdef1234567890',
            orderDate: createdAt,
            estimatedReadyAt: new Date(createdAt.getTime() + 24 * 3_600_000),
            status: 'received',
            paymentTiming: 'full_now',
            paymentStatus: 'paid',
            voucherId: null,
            voucherCode: null,
            subtotal: 30_000,
            discountAmount: 0,
            taxAmount: 3_000,
            serviceFee: 1_000,
            totalAmount: 34_000,
            paidAmount: 34_000,
            storageRack: null,
            needsPickup: false,
            needsDelivery: true,
            note: 'Hati-hati luntur',
            deletedAt: null,
            createdAt,
            updatedAt: createdAt,
            outlet: {
              code: 'BDG01',
              name: 'BabehWash Bandung',
              address: 'Jl. Dago 10',
              phone: '081200001111',
              fonnteToken: null,
            },
            customer: {
              fullName: 'Budi Santoso',
              whatsappNumber: '081234567890',
              address: 'Jl. Braga 5',
            },
            lines: [
              {
                id: LINE_ID,
                serviceId: SERVICE_ID,
                serviceNameSnapshot: 'Cuci Komplit',
                serviceUnitSnapshot: 'kg',
                fragranceId: null,
                fragranceNameSnapshot: null,
                quantity: '3.000',
                unitPrice: 10_000,
                subtotal: 30_000,
              },
            ],
            items: [
              {
                id: 'item-1',
                orderLineId: LINE_ID,
                masterItemId: null,
                name: 'Kemeja Putih',
                quantity: 2,
                note: null,
                photoObjectKey: null,
              },
            ],
            payments: [
              {
                id: 'pay-1',
                paymentMethodId: null,
                channel: 'qris',
                amount: 34_000,
                referenceCode: null,
                paidAt: createdAt,
                recordedBy: USER_ID,
                note: null,
              },
            ],
            productionSteps: [
              {
                id: 'step-1',
                orderLineId: LINE_ID,
                stepKey: 'cuci',
                sortOrder: 1,
                isRequired: true,
                isDone: false,
                completedAt: null,
                completedByUserId: null,
                completedByName: null,
              },
              {
                id: 'step-2',
                orderLineId: LINE_ID,
                stepKey: 'setrika',
                sortOrder: 2,
                isRequired: true,
                isDone: false,
                completedAt: null,
                completedByUserId: null,
                completedByName: null,
              },
            ],
          }),
        },
        users: {
          findFirst: vi.fn().mockResolvedValue({
            email: 'kasir@babehwash.id',
            fullName: 'Kasir Utama',
          }),
        },
      },
      select: vi.fn(() => {
        selectCall += 1
        const currentCall = selectCall
        return {
          from: () => ({
            where: vi.fn().mockImplementation(async () => {
              if (currentCall === 1) {
                // services lookup
                return [
                  {
                    id: SERVICE_ID,
                    organizationId: ORG_ID,
                    name: 'Cuci Komplit',
                    unit: 'kg',
                    price: 10_000,
                    estimatedHours: 24,
                    isActive: true,
                    workflowSteps: [
                      { stepKey: 'setrika', sortOrder: 2, isRequired: true },
                      { stepKey: 'cuci', sortOrder: 1, isRequired: true },
                    ],
                  },
                ]
              }
              if (currentCall === 2) {
                // existing orders today for sequence calculation
                return [{ orderNumber: 'BW-BDG01-20261201-0001' }]
              }
              return []
            }),
            innerJoin: () => ({
              where: vi.fn().mockResolvedValue([
                {
                  serviceId: SERVICE_ID,
                  inventoryItemId: INV_ITEM_ID,
                  qtyPerServiceUnit: '25.000',
                  itemOutletId: OUTLET_ID,
                },
              ]),
            }),
          }),
        }
      }),
      insert: vi.fn((table: unknown) => ({
        values: (vals: unknown) => {
          const list = insertedByTable.get(table) ?? []
          list.push(vals)
          insertedByTable.set(table, list)
          return {
            returning: vi.fn().mockImplementation(async () => {
              if (table === orders) {
                const v = vals as Record<string, unknown>
                return [{ id: ORDER_ID, ...v }]
              }
              if (table === orderLines) {
                return [{ id: LINE_ID }]
              }
              return [{ id: 'row-id' }]
            }),
          }
        },
      })),
      update: vi.fn((table: unknown) => {
        updatedTables.push(table)
        return {
          set: () => ({
            where: () => ({
              returning: vi
                .fn()
                .mockResolvedValue(
                  table === inventoryItems
                    ? [{ stockQty: '925.000' }]
                    : table === vouchers
                      ? [{ id: 'v-1' }]
                      : [],
                ),
            }),
          }),
        }
      }),
    }

    const mockDb = {
      transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx)),
    } as unknown as Database

    const result = await createOrder({
      db: mockDb,
      organizationId: ORG_ID,
      input: {
        outletId: OUTLET_ID,
        customerId: CUSTOMER_ID,
        lines: [
          {
            serviceId: SERVICE_ID,
            quantity: 3,
            items: [{ name: 'Kemeja Putih', quantity: 2 }],
          },
        ],
        paymentTiming: 'full_now',
        payments: [{ method: 'qris', amount: 34_000 }],
        needsDelivery: true,
        note: 'Hati-hati luntur',
      },
      actor: { userId: USER_ID, email: 'kasir@babehwash.id', fullName: 'Kasir Utama' },
    })

    // Order totals verified server-side (3 * 10_000 = 30_000 + 10% tax 3_000 + 1_000 fee = 34_000)
    const orderInsert = insertedByTable.get(orders)?.[0] as Record<string, unknown>
    expect(orderInsert.subtotal).toBe(30_000)
    expect(orderInsert.taxAmount).toBe(3_000)
    expect(orderInsert.serviceFee).toBe(1_000)
    expect(orderInsert.totalAmount).toBe(34_000)
    expect(orderInsert.paymentStatus).toBe('paid')
    expect(String(orderInsert.orderNumber)).toMatch(/^BW-BDG01-\d{8}-\d{4}$/)
    expect(String(orderInsert.qrToken)).toMatch(/^[a-f0-9]{32}$/)

    // Production steps seeded in sorted order
    const stepsInsert = insertedByTable.get(orderProductionSteps)?.[0] as Array<{
      stepKey: string
      sortOrder: number
    }>
    expect(stepsInsert).toHaveLength(2)
    expect(stepsInsert[0]?.stepKey).toBe('cuci')
    expect(stepsInsert[1]?.stepKey).toBe('setrika')

    // Order items & payments inserted
    expect(insertedByTable.get(orderItems)).toHaveLength(1)
    expect(insertedByTable.get(orderPayments)).toHaveLength(1)

    // Atomic inventory deduction (3 kg * 25 ml/kg = -75.000 ml) + auto_deduct movement
    expect(updatedTables).toContain(inventoryItems)
    const movementInsert = insertedByTable.get(inventoryMovements)?.[0] as Record<string, unknown>
    expect(movementInsert.movementType).toBe('auto_deduct')
    expect(movementInsert.quantityDelta).toBe('-75.000')
    expect(movementInsert.balanceAfter).toBe('925.000')

    // Delivery courier task seeded
    const courierInsert = insertedByTable.get(courierTasks)?.[0] as Array<{ taskType: string }>
    expect(courierInsert).toHaveLength(1)
    expect(courierInsert[0]?.taskType).toBe('delivery')

    expect(result.id).toBe(ORDER_ID)
    expect(result.totalAmount).toBe(34_000)
  })
})

describe('resolveDeletionRequest transactional flow', () => {
  it('approves deletion request, cancels/soft-deletes order, and restores auto_deduct inventory movements', async () => {
    const insertedMovements: Array<Record<string, unknown>> = []
    const orderUpdatePatches: Array<Record<string, unknown>> = []
    const now = new Date('2026-12-01T09:00:00.000Z')

    const mockTx = {
      query: {
        orderDeletionRequests: {
          findFirst: vi.fn().mockResolvedValue({
            id: REQ_ID,
            organizationId: ORG_ID,
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            requestedByUserId: USER_ID,
            reason: 'Salah input layanan',
            status: 'pending',
            resolvedByUserId: null,
            resolvedAt: null,
            resolutionNote: null,
            createdAt: now,
            updatedAt: now,
            order: {
              id: ORDER_ID,
              orderNumber: 'BW-BDG01-20261201-0002',
              totalAmount: 34_000,
              customer: { fullName: 'Budi Santoso' },
            },
            requestedByUser: { fullName: 'Kasir Utama', email: 'kasir@babehwash.id' },
          }),
        },
        users: {
          findFirst: vi.fn().mockResolvedValue({
            email: 'owner@babehwash.id',
            fullName: 'Owner Babeh',
          }),
        },
      },
      select: vi.fn(() => ({
        from: () => ({
          where: vi.fn().mockResolvedValue([
            {
              id: 'mov-1',
              inventoryItemId: INV_ITEM_ID,
              movementType: 'auto_deduct',
              quantityDelta: '-75.000',
            },
          ]),
        }),
      })),
      update: vi.fn((table: unknown) => ({
        set: (patch: Record<string, unknown>) => {
          if (table === orders) {
            orderUpdatePatches.push(patch)
          }
          return {
            where: () => ({
              returning: vi.fn().mockImplementation(async () => {
                if (table === orderDeletionRequests) {
                  return [
                    {
                      id: REQ_ID,
                      organizationId: ORG_ID,
                      outletId: OUTLET_ID,
                      orderId: ORDER_ID,
                      requestedByUserId: USER_ID,
                      reason: 'Salah input layanan',
                      status: 'approved',
                      resolvedByUserId: USER_ID,
                      resolvedAt: now,
                      resolutionNote: 'Disetujui owner',
                      createdAt: now,
                      updatedAt: now,
                    },
                  ]
                }
                if (table === inventoryItems) {
                  return [{ stockQty: '1000.000', outletId: OUTLET_ID }]
                }
                return []
              }),
            }),
          }
        },
      })),
      insert: vi.fn((table: unknown) => ({
        values: (vals: Record<string, unknown>) => {
          if (table === inventoryMovements) {
            insertedMovements.push(vals)
          }
          return Promise.resolve()
        },
      })),
    }

    const mockDb = {
      transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx)),
    } as unknown as Database

    const result = await resolveDeletionRequest({
      db: mockDb,
      organizationId: ORG_ID,
      requestId: REQ_ID,
      input: { status: 'approved', resolutionNote: 'Disetujui owner' },
      actor: { userId: USER_ID, email: 'owner@babehwash.id', fullName: 'Owner Babeh' },
    })

    expect(result).not.toBeNull()
    expect(result?.request.status).toBe('approved')
    expect(result?.restoredInventoryCount).toBe(1)

    // Order cancelled and soft-deleted
    expect(orderUpdatePatches).toHaveLength(1)
    expect(orderUpdatePatches[0]?.status).toBe('cancelled')
    expect(orderUpdatePatches[0]?.deletedAt).toBeInstanceOf(Date)

    // Inventory movement restored with positive delta
    expect(insertedMovements).toHaveLength(1)
    expect(insertedMovements[0]?.movementType).toBe('restore')
    expect(insertedMovements[0]?.quantityDelta).toBe('75.000')
    expect(insertedMovements[0]?.balanceAfter).toBe('1000.000')
  })

  it('throws conflict when attempting to resolve an already resolved request', async () => {
    const mockTx = {
      query: {
        orderDeletionRequests: {
          findFirst: vi.fn().mockResolvedValue({
            id: REQ_ID,
            organizationId: ORG_ID,
            status: 'approved',
          }),
        },
      },
    }
    const mockDb = {
      transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx)),
    } as unknown as Database

    await expect(
      resolveDeletionRequest({
        db: mockDb,
        organizationId: ORG_ID,
        requestId: REQ_ID,
        input: { status: 'rejected' },
      }),
    ).rejects.toThrow(RepositoryError)
  })
})
