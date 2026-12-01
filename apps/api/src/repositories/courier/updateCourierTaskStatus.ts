import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf } from '../../db/repository-helpers'
import { courierTasks } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { toCourierTaskDTO, type CourierTaskDTO, type CourierTaskStatus } from './toCourierTaskDTO'

const TERMINAL_STATUS_LIST: CourierTaskStatus[] = ['done', 'failed', 'cancelled']

/** Allowed transitions for courier tasks; terminal statuses are final. */
export function isCourierStatusTransitionAllowed(
  from: CourierTaskStatus,
  to: CourierTaskStatus,
): boolean {
  if (from === to) return true
  if (TERMINAL_STATUS_LIST.includes(from)) return false
  if (from === 'pending') return to === 'assigned' || to === 'cancelled'
  return true
}

export type UpdateCourierTaskStatusResult =
  { ok: true; task: CourierTaskDTO } | { ok: false; reason: 'not_found' | 'invalid_transition' }

export async function updateCourierTaskStatus({
  db,
  organizationId,
  taskId,
  status,
  note,
  actor,
}: {
  db: Database
  organizationId: string
  taskId: string
  status: CourierTaskStatus
  note?: string | null | undefined
  actor: AuditActor
}): Promise<UpdateCourierTaskStatusResult> {
  return db.transaction(async (tx) => {
    const currentList = await tx
      .select()
      .from(courierTasks)
      .where(and(eq(courierTasks.id, taskId), eq(courierTasks.organizationId, organizationId)))
      .for('update')
      .limit(1)
    const current = currentList[0]
    if (!current) return { ok: false, reason: 'not_found' } as const
    if (!isCourierStatusTransitionAllowed(current.status, status)) {
      return { ok: false, reason: 'invalid_transition' } as const
    }

    const actorUserId = actorUserIdOf({ actor })
    const updatedList = await tx
      .update(courierTasks)
      .set({
        status,
        note: note === undefined ? current.note : note,
        courierUserId:
          current.courierUserId ??
          (status === 'pending' || status === 'cancelled' ? null : actorUserId),
        completedAt: status === 'done' ? new Date() : null,
        updatedBy: actorUserId,
      })
      .where(eq(courierTasks.id, taskId))
      .returning()
    const updated = updatedList[0]
    if (!updated) return { ok: false, reason: 'not_found' } as const

    return { ok: true, task: toCourierTaskDTO(updated) } as const
  })
}
