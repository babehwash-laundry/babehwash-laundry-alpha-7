import type { CustomerRowDTO } from '../../db/schema'

export type CustomerRecord = {
  id: string
  organizationId: string
  outletId: string | null
  fullName: string
  whatsappNumber: string
  gender: 'male' | 'female' | null
  address: string | null
  salutation: string | null
  birthDayMonth: string | null
  institution: string | null
  email: string | null
  religion: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export type CustomerListParams = {
  limit?: number
  offset?: number
  search?: string
  outletId?: string
}

export type CreateCustomerInput = {
  outletId?: string | null
  fullName: string
  whatsappNumber: string
  gender?: 'male' | 'female' | null
  address?: string | null
  salutation?: string | null
  birthDayMonth?: string | null
  institution?: string | null
  email?: string | null
  religion?: string | null
  notes?: string | null
}

export type UpdateCustomerInput = Partial<CreateCustomerInput>

export function toCustomerRecord(row: CustomerRowDTO): CustomerRecord {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    fullName: row.fullName,
    whatsappNumber: row.whatsappNumber,
    gender: row.gender === 'male' || row.gender === 'female' ? row.gender : null,
    address: row.address,
    salutation: row.salutation,
    birthDayMonth: row.birthDayMonth,
    institution: row.institution,
    email: row.email,
    religion: row.religion,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function customerAuditSnapshot(customer: CustomerRecord): Record<string, unknown> {
  return {
    id: customer.id,
    organizationId: customer.organizationId,
    outletId: customer.outletId,
    fullName: customer.fullName,
    whatsappNumber: customer.whatsappNumber,
    gender: customer.gender,
    address: customer.address,
    salutation: customer.salutation,
    birthDayMonth: customer.birthDayMonth,
    institution: customer.institution,
    email: customer.email,
    religion: customer.religion,
    notes: customer.notes,
  }
}
