import { describe, expect, it } from 'vitest'
import {
  CreateOrderBodyDTOSchema,
  CustomerDTOSchema,
  PRODUCTION_STEP_KEY_LIST,
  ServiceWorkflowStepDTOSchema,
  StaffRoleDTOSchema,
  CreateCustomerBodyDTOSchema,
} from './laundry'

const id = '11111111-1111-4111-8111-111111111111'
const line = { serviceId: id, quantity: 2 }
const base = { outletId: id, customerId: id, lines: [line] }

describe('laundry contracts', () => {
  it('accepts operational roles only', () => {
    for (const r of ['owner', 'cashier', 'workshop', 'courier'])
      expect(StaffRoleDTOSchema.safeParse(r).success).toBe(true)
    expect(StaffRoleDTOSchema.safeParse('admin').success).toBe(false)
  })

  it('requires customer fullName and whatsappNumber', () => {
    expect(
      CreateCustomerBodyDTOSchema.safeParse({ fullName: 'Budi', whatsappNumber: '081234567890' })
        .success,
    ).toBe(true)
    expect(CreateCustomerBodyDTOSchema.safeParse({ fullName: 'Budi' }).success).toBe(false)
    expect(CreateCustomerBodyDTOSchema.safeParse({ whatsappNumber: '081234567890' }).success).toBe(
      false,
    )
    expect(
      CustomerDTOSchema.safeParse({ id, fullName: 'Budi', whatsappNumber: 'abc' }).success,
    ).toBe(false)
  })

  it('validates workflow steps', () => {
    expect(PRODUCTION_STEP_KEY_LIST).toHaveLength(11)
    expect(ServiceWorkflowStepDTOSchema.safeParse({ stepKey: 'cuci', sortOrder: 1 }).success).toBe(
      true,
    )
    expect(ServiceWorkflowStepDTOSchema.safeParse({ stepKey: 'nope', sortOrder: 1 }).success).toBe(
      false,
    )
  })

  it('validates order payments and splits', () => {
    const split = {
      ...base,
      paymentTiming: 'down_payment',
      payments: [
        { method: 'cash', amount: 10000 },
        { method: 'qris', amount: 15000 },
      ],
    }
    expect(CreateOrderBodyDTOSchema.safeParse(split).success).toBe(true)
    expect(
      CreateOrderBodyDTOSchema.safeParse({ ...base, paymentTiming: 'pay_on_pickup' }).success,
    ).toBe(true)
    expect(CreateOrderBodyDTOSchema.safeParse({ ...base, paymentTiming: 'full_now' }).success).toBe(
      false,
    )
    expect(
      CreateOrderBodyDTOSchema.safeParse({
        ...split,
        payments: [{ method: 'bitcoin', amount: 1 }],
      }).success,
    ).toBe(false)
    expect(
      CreateOrderBodyDTOSchema.safeParse({
        ...split,
        payments: [{ method: 'cash', amount: 1.5 }],
      }).success,
    ).toBe(false)
    expect(CreateOrderBodyDTOSchema.safeParse({ ...split, lines: [] }).success).toBe(false)
  })
})
