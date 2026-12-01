import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf, writeAuditLog } from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { outletSnapshot, toOutletDTO, type OutletResponseDTO } from './outletTypes'

/** Sets (or clears) the outlet logo R2 key; returns the previous key so callers can delete it. */
export async function updateOutletLogoObjectKey({
  db,
  organizationId,
  outletId,
  objectKey,
  actor,
}: {
  db: Database
  organizationId: string
  outletId: string
  objectKey: string | null
  actor?: AuditActor | undefined
}): Promise<{ outlet: OutletResponseDTO; previousLogoObjectKey: string | null } | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const before = await tx.query.outlets.findFirst({
      where: and(eq(outlets.id, outletId), eq(outlets.organizationId, organizationId)),
    })
    if (!before) return null

    const rowList = await tx
      .update(outlets)
      .set({ logoObjectKey: objectKey, updatedBy: actorUserId, updatedAt: new Date() })
      .where(and(eq(outlets.id, outletId), eq(outlets.organizationId, organizationId)))
      .returning()
    const row = rowList[0]
    if (!row) return null

    const outlet = toOutletDTO(row)
    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'update',
      entityType: 'outlet' as never,
      entityId: outletId,
      beforeData: outletSnapshot(toOutletDTO(before)),
      afterData: outletSnapshot(outlet),
      metadata: { field: 'logo' },
    })
    return { outlet, previousLogoObjectKey: before.logoObjectKey }
  })
}
