import type { Database } from '../../db/client'
import type { outlets } from '../../db/schema'

export type OutletRowDTO = typeof outlets.$inferSelect

/** Outlet wire shape. `fonnteToken` is write-only: only `hasFonnteToken` is exposed. */
export type OutletResponseDTO = {
  id: string
  code: string
  name: string
  address: string | null
  phone: string | null
  isActive: boolean
  taxRateBps: number
  serviceFee: number
  hasFonnteToken: boolean
  hasLogo: boolean
  createdAt: string
}

export type OutletPageDTO = {
  items: OutletResponseDTO[]
  limit: number
  offset: number
  total: number
}

export type OutletDb = Database

export function toOutletDTO(row: OutletRowDTO): OutletResponseDTO {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    address: row.address,
    phone: row.phone,
    isActive: row.isActive,
    taxRateBps: row.taxRateBps,
    serviceFee: row.serviceFee,
    hasFonnteToken: Boolean(row.fonnteToken),
    hasLogo: Boolean(row.logoObjectKey),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
  }
}

/** Audit snapshot that never includes the raw Fonnte token. */
export function outletSnapshot(dto: OutletResponseDTO): Record<string, unknown> {
  return { ...dto }
}
