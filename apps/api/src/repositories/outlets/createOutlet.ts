import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
  type DbExecutor,
} from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { outletSnapshot, toOutletDTO, type OutletResponseDTO } from './outletTypes'

export type CreateOutletInput = {
  code?: string | undefined
  name: string
  address?: string | null | undefined
  phone?: string | null | undefined
  isActive?: boolean | undefined
  taxRateBps?: number | undefined
  serviceFee?: number | undefined
  fonnteToken?: string | null | undefined
}

/** Derives a short uppercase outlet code from the outlet name. */
export function deriveOutletCode(name: string): string {
  const code = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6)
  return code.length > 0 ? code : 'OUTLET'
}

/** Inserts an outlet with an audit log entry; usable inside an existing transaction. */
export async function insertOutlet({
  executor,
  organizationId,
  input,
  actor,
}: {
  executor: DbExecutor
  organizationId: string
  input: CreateOutletInput
  actor?: AuditActor | undefined
}): Promise<OutletResponseDTO> {
  const actorUserId = actorUserIdOf({ actor })
  try {
    const rowList = await executor
      .insert(outlets)
      .values({
        organizationId,
        code: (input.code?.trim().toUpperCase() || deriveOutletCode(input.name)).slice(0, 12),
        name: input.name,
        address: input.address ?? null,
        phone: input.phone ?? null,
        isActive: input.isActive ?? true,
        taxRateBps: input.taxRateBps ?? 0,
        serviceFee: input.serviceFee ?? 0,
        fonnteToken: input.fonnteToken?.trim() || null,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      })
      .returning()
    const row = rowList[0]
    if (!row) throw new Error('Outlet insert returned no row')
    const dto = toOutletDTO(row)
    await writeAuditLog({
      executor,
      organizationId,
      actor,
      action: 'create',
      entityType: 'outlet' as never,
      entityId: dto.id,
      afterData: outletSnapshot(dto),
    })
    return dto
  } catch (error) {
    return throwIfConflictConstraint({ error, message: 'Kode outlet sudah dipakai' })
  }
}

export async function createOutlet({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateOutletInput
  actor?: AuditActor | undefined
}): Promise<OutletResponseDTO> {
  return db.transaction((tx) => insertOutlet({ executor: tx, organizationId, input, actor }))
}
