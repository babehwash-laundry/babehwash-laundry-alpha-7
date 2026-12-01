import { and, eq, ne } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf } from '../../db/repository-helpers'
import { courierTasks, orderProductionSteps, orders } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { toProductionStepDTO, type ProductionStepDTO } from './lookupProductionOrder'
import { resolveOrderStatusAfterSteps } from './resolveOrderStatus'

export type ToggleProductionStepResult = {
  step: ProductionStepDTO
  orderStatus: string
  previousOrderStatus: string
}

/**
 * Marks a checklist step done/undone, records who/when, and recalculates the order status
 * (`ready_for_pickup` / `ready_for_delivery` when all required steps are done).
 */
export async function toggleProductionStep({
  db,
  organizationId,
  orderId,
  stepId,
  isDone,
  actor,
}: {
  db: Database
  organizationId: string
  orderId: string
  stepId: string
  isDone: boolean
  actor: AuditActor
}): Promise<ToggleProductionStepResult | null> {
  return db.transaction(async (tx) => {
    const orderRowList = await tx
      .select({ id: orders.id, status: orders.status, needsDelivery: orders.needsDelivery })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.organizationId, organizationId)))
      .for('update')
      .limit(1)
    const order = orderRowList[0]
    if (!order) return null

    const updatedStepList = await tx
      .update(orderProductionSteps)
      .set({
        isDone,
        completedAt: isDone ? new Date() : null,
        completedByUserId: isDone ? actorUserIdOf({ actor }) : null,
        completedByName: isDone ? (actor.fullName ?? actor.email ?? null) : null,
      })
      .where(
        and(
          eq(orderProductionSteps.id, stepId),
          eq(orderProductionSteps.orderId, orderId),
          eq(orderProductionSteps.organizationId, organizationId),
        ),
      )
      .returning()
    const updatedStep = updatedStepList[0]
    if (!updatedStep) return null

    const stepList = await tx
      .select({
        isRequired: orderProductionSteps.isRequired,
        isDone: orderProductionSteps.isDone,
      })
      .from(orderProductionSteps)
      .where(eq(orderProductionSteps.orderId, orderId))
    const deliveryTaskList = await tx
      .select({ id: courierTasks.id })
      .from(courierTasks)
      .where(
        and(
          eq(courierTasks.orderId, orderId),
          eq(courierTasks.taskType, 'delivery'),
          ne(courierTasks.status, 'cancelled'),
        ),
      )
      .limit(1)

    const nextStatus = resolveOrderStatusAfterSteps({
      currentStatus: order.status,
      stepList,
      hasDeliveryTask: deliveryTaskList.length > 0 || order.needsDelivery,
    })
    if (nextStatus !== order.status) {
      await tx
        .update(orders)
        .set({ status: nextStatus, updatedBy: actorUserIdOf({ actor }) })
        .where(eq(orders.id, orderId))
    }

    return {
      step: toProductionStepDTO(updatedStep),
      orderStatus: nextStatus,
      previousOrderStatus: order.status,
    }
  })
}
