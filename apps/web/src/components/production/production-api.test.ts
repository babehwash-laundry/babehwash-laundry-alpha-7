import { describe, expect, it } from 'vitest'
import {
  extractProductionCode,
  formatWorkshopTime,
  getProductionStatusMeta,
  getProductionStepLabel,
  ProductionOrderDTOSchema,
  ProductionQueuePageDTOSchema,
} from './production-api'

describe('production workshop helpers', () => {
  it('extracts order numbers and QR tokens from raw input and tracking URLs', () => {
    expect(extractProductionCode('BW-MAIN-20261201-0001')).toBe('BW-MAIN-20261201-0001')
    expect(
      extractProductionCode('https://babehwash.id/track/BW-MAIN-20261201-0009?source=label'),
    ).toBe('BW-MAIN-20261201-0009')
    expect(extractProductionCode('  qr-tok-abc123  ')).toBe('qr-tok-abc123')
    expect(extractProductionCode('   ')).toBeNull()
  })

  it('maps configured production step keys and order statuses', () => {
    expect(getProductionStepLabel('label')).toBe('Label')
    expect(getProductionStepLabel('rak_penyimpanan')).toBe('Rak Penyimpanan')
    expect(getProductionStepLabel('spotting')).toBe('Spotting')
    expect(getProductionStatusMeta('received').label).toBe('Antrean')
    expect(getProductionStatusMeta('in_production').label).toBe('Diproses')
    expect(getProductionStatusMeta('ready_for_pickup').label).toBe('Siap diambil')
    expect(getProductionStatusMeta('ready_for_delivery').label).toBe('Siap diantar')
  })

  it('formats workshop timestamps cleanly and validates API queue/order DTOs', () => {
    expect(formatWorkshopTime('2026-12-01T07:30:00.000Z')).toContain('14')
    expect(formatWorkshopTime(null)).toBeNull()

    const queue = ProductionQueuePageDTOSchema.parse({
      items: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          orderNumber: 'BW-MAIN-20261201-0001',
          outletId: '22222222-2222-4222-8222-222222222222',
          status: 'in_production',
          storageRack: 'A-02',
          estimatedReadyAt: '2026-12-02T10:00:00.000Z',
          orderDate: '2026-12-01T03:00:00.000Z',
          serviceNameList: ['Cuci Lipat Reguler'],
          requiredStepCount: 5,
          doneRequiredStepCount: 2,
        },
      ],
      limit: 50,
      offset: 0,
      total: 1,
    })
    expect(queue.items).toHaveLength(1)

    const order = ProductionOrderDTOSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      orderNumber: 'BW-MAIN-20261201-0001',
      outletId: '22222222-2222-4222-8222-222222222222',
      status: 'in_production',
      storageRack: null,
      estimatedReadyAt: null,
      note: 'Pisahkan pakaian putih',
      serviceNameList: ['Cuci Lipat Reguler'],
      stepList: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          stepKey: 'cuci',
          sortOrder: 1,
          isRequired: true,
          isDone: true,
          completedAt: '2026-12-01T08:15:00.000Z',
          completedByUserId: '44444444-4444-4444-8444-444444444444',
          completedByName: 'Siti Aminah',
        },
      ],
    })
    expect(order.stepList[0]?.completedByName).toBe('Siti Aminah')
  })
})
