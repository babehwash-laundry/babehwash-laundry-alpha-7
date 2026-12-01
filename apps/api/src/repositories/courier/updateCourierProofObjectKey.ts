import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf } from '../../db/repository-helpers'
import { courierTasks } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { toCourierTaskDTO, type CourierTaskDTO } from './toCourierTaskDTO'

/** Stores the R2 proof photo key on a task and returns the previous key for cleanup. */
export async function updateCourierProofObjectKey({
  db,
  organizationId,
  taskId,
  objectKey,
  actor,
}: {
  db: Database
  organizationId: string
  taskId: string
  objectKey: string | null
  actor: AuditActor
}): Promise<{ task: CourierTaskDTO; previousObjectKey: string | null } | null> {
  return db.transaction(async (tx) => {
    const currentList = await tx
      .select({ proofObjectKey: courierTasks.proofObjectKey })
      .from(courierTasks)
      .where(and(eq(courierTasks.id, taskId), eq(courierTasks.organizationId, organizationId)))
      .for('update')
      .limit(1)
    const current = currentList[0]
    if (!current) return null

    const updatedList = await tx
      .update(courierTasks)
      .set({ proofObjectKey: objectKey, updatedBy: actorUserIdOf({ actor }) })
      .where(eq(courierTasks.id, taskId))
      .returning()
    const updated = updatedList[0]
    if (!updated) return null

    return { task: toCourierTaskDTO(updated), previousObjectKey: current.proofObjectKey }
  })
}
