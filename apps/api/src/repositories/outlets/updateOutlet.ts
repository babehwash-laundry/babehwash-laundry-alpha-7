import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
} from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { outletSnapshot, toOutletDTO, type OutletResponseDTO } from './outletTypes'

export type UpdateOutletInput = {
  code?: string | undefined
  name?: string | undefined
  address?: string | null | undefined
  phone?: string | null | undefined
  isActive?: boolean | undefined
  taxRateBps?: number | undefined
  serviceFee?: number | undefined
  /** Write-only. `null` or empty string clears the token. */
  fonnteToken?: string | null | undefined
}

export async function updateOutlet({
  db,
  organizationId,
  outletId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  outletId: string
  input: UpdateOutletInput
  actor?: AuditActor | undefined
}): Promise<OutletResponseDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  try {
    return await db.transaction(async (tx) => {
      const before = await tx.query.outlets.findFirst({
        where: and(eq(outlets.id, outletId), eq(outlets.organizationId, organizationId)),
      })
      if (!before) return null

      const patch: Partial<typeof outlets.$inferInsert> = { updatedBy: actorUserId }
      if (input.code !== undefined) patch.code = input.code.trim().toUpperCase()
      if (input.name !== undefined) patch.name = input.name
      if (input.address !== undefined) patch.address = input.address
      if (input.phone !== undefined) patch.phone = input.phone
      if (input.isActive !== undefined) patch.isActive = input.isActive
      if (input.taxRateBps !== undefined) patch.taxRateBps = input.taxRateBps
      if (input.serviceFee !== undefined) patch.serviceFee = input.serviceFee
      if (input.fonnteToken !== undefined) patch.fonnteToken = input.fonnteToken?.trim() || null

      const rowList = await tx
        .update(outlets)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(outlets.id, outletId), eq(outlets.organizationId, organizationId)))
        .returning()
      const row = rowList[0]
      if (!row) return null

      const after = toOutletDTO(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'outlet' as never,
        entityId: outletId,
        beforeData: outletSnapshot(toOutletDTO(before)),
        afterData: outletSnapshot(after),
      })
      return after
    })
  } catch (error) {
    return throwIfConflictConstraint({ error, message: 'Kode outlet sudah dipakai' })
  }
}
