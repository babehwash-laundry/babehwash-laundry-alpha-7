import { and, asc, eq, or, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { orderLines, orderProductionSteps, orders } from '../../db/schema'

export type ProductionStepDTO = {
  id: string
  stepKey: string
  sortOrder: number
  isRequired: boolean
  isDone: boolean
  completedAt: string | null
  completedByUserId: string | null
  completedByName: string | null
}

export type ProductionOrderDTO = {
  id: string
  orderNumber: string
  outletId: string
  status: string
  storageRack: string | null
  estimatedReadyAt: string | null
  note: string | null
  serviceNameList: string[]
  stepList: ProductionStepDTO[]
}

export function toProductionStepDTO(
  row: typeof orderProductionSteps.$inferSelect,
): ProductionStepDTO {
  return {
    id: row.id,
    stepKey: row.stepKey,
    sortOrder: row.sortOrder,
    isRequired: row.isRequired,
    isDone: row.isDone,
    completedAt: row.completedAt?.toISOString() ?? null,
    completedByUserId: row.completedByUserId,
    completedByName: row.completedByName,
  }
}

/** Finds an order by order number or QR token (workshop scan) with its checklist. */
export async function lookupProductionOrder({
  db,
  organizationId,
  code,
}: {
  db: Database
  organizationId: string
  code: string
}): Promise<ProductionOrderDTO | null> {
  const orderRowList = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.organizationId, organizationId),
        sql`${orders.deletedAt} is null`,
        or(eq(orders.orderNumber, code), eq(orders.qrToken, code)),
      ),
    )
    .limit(1)
  const order = orderRowList[0]
  if (!order) return null

  const [lineRowList, stepRowList] = await Promise.all([
    db
      .select({ name: orderLines.serviceNameSnapshot })
      .from(orderLines)
      .where(eq(orderLines.orderId, order.id)),
    db
      .select()
      .from(orderProductionSteps)
      .where(eq(orderProductionSteps.orderId, order.id))
      .orderBy(asc(orderProductionSteps.sortOrder), asc(orderProductionSteps.id)),
  ])

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    outletId: order.outletId,
    status: order.status,
    storageRack: order.storageRack,
    estimatedReadyAt: order.estimatedReadyAt?.toISOString() ?? null,
    note: order.note,
    serviceNameList: [...new Set(lineRowList.map((line) => line.name))],
    stepList: stepRowList.map(toProductionStepDTO),
  }
}
