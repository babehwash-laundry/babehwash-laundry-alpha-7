import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf } from '../../db/repository-helpers'
import { orders } from '../../db/schema'
import type { AuditActor } from '../../db/types'

/** Sets or clears the storage rack of an order. Returns null when the order does not exist. */
export async function updateStorageRack({
  db,
  organizationId,
  orderId,
  storageRack,
  actor,
}: {
  db: Database
  organizationId: string
  orderId: string
  storageRack: string | null
  actor: AuditActor
}): Promise<{ id: string; storageRack: string | null } | null> {
  return db.transaction(async (tx) => {
    const currentRowList = await tx
      .select({ storageRack: orders.storageRack })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.organizationId, organizationId)))
      .for('update')
      .limit(1)
    const current = currentRowList[0]
    if (!current) return null

    const updatedRowList = await tx
      .update(orders)
      .set({ storageRack, updatedBy: actorUserIdOf({ actor }) })
      .where(eq(orders.id, orderId))
      .returning({ id: orders.id, storageRack: orders.storageRack })
    const updated = updatedRowList[0]
    if (!updated) return null

    return updated
  })
}
