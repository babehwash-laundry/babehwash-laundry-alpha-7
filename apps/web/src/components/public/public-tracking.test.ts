import { describe, expect, it } from 'vitest'
import {
  extractOrderNumber,
  getOrderStatusMeta,
  getPaymentStatusMeta,
  getProductionStepLabel,
} from './order-tracking-api'
import { extractRegisterFieldErrors, OwnerRegisterFormSchema } from './owner-register-api'

describe('public tracking helpers', () => {
  it('extracts order numbers from raw codes and /track URLs', () => {
    expect(extractOrderNumber('BW-MAIN-20261201-0001')).toBe('BW-MAIN-20261201-0001')
    expect(
      extractOrderNumber('  https://app.example.com/track/BW-MAIN-20261201-0002?ref=wa  '),
    ).toBe('BW-MAIN-20261201-0002')
    expect(extractOrderNumber('/track/BW%20003')).toBe('BW 003')
    expect(extractOrderNumber('   ')).toBeNull()
  })

  it('maps order, payment, and production step labels safely', () => {
    expect(getOrderStatusMeta('ready_for_pickup').label).toBe('Siap diambil')
    expect(getPaymentStatusMeta('paid').status).toBe('paid')
    expect(getPaymentStatusMeta('partial').label).toBe('DP / Sebagian')
    expect(getProductionStepLabel('rak_penyimpanan')).toBe('Siap di rak penyimpanan')
    expect(getProductionStepLabel('custom_step')).toBe('Custom Step')
  })
})

describe('owner registration validation', () => {
  it('accepts valid owner registration payload and rejects invalid fields', () => {
    const valid = OwnerRegisterFormSchema.safeParse({
      fullName: 'Budi Santoso',
      email: 'owner@babehwash.id',
      phone: '081234567890',
      password: 'password123',
      outletName: 'BabehWash Kemang',
    })
    expect(valid.success).toBe(true)

    const invalid = OwnerRegisterFormSchema.safeParse({
      fullName: 'B',
      email: 'bukan-email',
      phone: '12345',
      password: '123',
      outletName: '',
    })
    expect(invalid.success).toBe(false)
    if (!invalid.success) {
      const errors = extractRegisterFieldErrors(invalid.error)
      expect(errors.fullName).toBeDefined()
      expect(errors.email).toBeDefined()
      expect(errors.phone).toBeDefined()
      expect(errors.password).toBeDefined()
      expect(errors.outletName).toBeDefined()
    }
  })
})
