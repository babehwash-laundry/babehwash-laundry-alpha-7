import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf } from '../../db/repository-helpers'
import { courierTasks, orders } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { toCourierTaskDTO, type CourierTaskDTO } from './toCourierTaskDTO'

/** Creates a pickup/delivery task for an order. Returns null when the order is not found. */
export async function createCourierTask({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: {
    orderId: string
    taskType: 'pickup' | 'delivery'
    courierUserId?: string | null | undefined
    address?: string | null | undefined
    note?: string | null | undefined
    scheduledAt?: Date | null | undefined
  }
  actor: AuditActor
}): Promise<CourierTaskDTO | null> {
  return db.transaction(async (tx) => {
    const orderRowList = await tx
      .select({ id: orders.id, outletId: orders.outletId })
      .from(orders)
      .where(and(eq(orders.id, input.orderId), eq(orders.organizationId, organizationId)))
      .limit(1)
    const order = orderRowList[0]
    if (!order) return null

    const actorUserId = actorUserIdOf({ actor })
    const insertedList = await tx
      .insert(courierTasks)
      .values({
        organizationId,
        outletId: order.outletId,
        orderId: order.id,
        taskType: input.taskType,
        status: input.courierUserId ? 'assigned' : 'pending',
        courierUserId: input.courierUserId ?? null,
        address: input.address ?? null,
        note: input.note ?? null,
        scheduledAt: input.scheduledAt ?? null,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      })
      .returning()
    const inserted = insertedList[0]
    if (!inserted) return null

    return toCourierTaskDTO(inserted)
  })
}
