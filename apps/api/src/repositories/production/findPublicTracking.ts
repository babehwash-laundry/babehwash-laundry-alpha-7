import { asc, eq, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { orderLines, orderProductionSteps, orders, outlets } from '../../db/schema'

/** Safe public tracking projection. Must never contain customer phone/email/address. */
export type PublicTrackingDTO = {
  orderNumber: string
  outletName: string
  status: string
  paymentStatus: string
  estimatedReadyAt: string | null
  serviceNameList: string[]
  stepList: {
    stepKey: string
    isDone: boolean
    completedAt: string | null
  }[]
}

/** Looks up a tracking projection by order number using explicit column selection (no customer join). */
export async function findPublicTracking({
  db,
  orderNumber,
}: {
  db: Database
  orderNumber: string
}): Promise<PublicTrackingDTO | null> {
  const orderRowList = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
      estimatedReadyAt: orders.estimatedReadyAt,
      outletName: outlets.name,
    })
    .from(orders)
    .innerJoin(outlets, eq(outlets.id, orders.outletId))
    .where(sql`${orders.orderNumber} = ${orderNumber} and ${orders.deletedAt} is null`)
    .limit(1)
  const order = orderRowList[0]
  if (!order) return null

  const [lineRowList, stepRowList] = await Promise.all([
    db
      .select({ name: orderLines.serviceNameSnapshot })
      .from(orderLines)
      .where(eq(orderLines.orderId, order.id)),
    db
      .select({
        stepKey: orderProductionSteps.stepKey,
        isDone: orderProductionSteps.isDone,
        completedAt: orderProductionSteps.completedAt,
      })
      .from(orderProductionSteps)
      .where(eq(orderProductionSteps.orderId, order.id))
      .orderBy(asc(orderProductionSteps.sortOrder), asc(orderProductionSteps.id)),
  ])

  return toPublicTrackingDTO({
    order,
    serviceNameList: lineRowList.map((line) => line.name),
    stepRowList,
  })
}

export function toPublicTrackingDTO({
  order,
  serviceNameList,
  stepRowList,
}: {
  order: {
    orderNumber: string
    outletName: string
    status: string
    paymentStatus: string
    estimatedReadyAt: Date | null
  }
  serviceNameList: string[]
  stepRowList: { stepKey: string; isDone: boolean; completedAt: Date | null }[]
}): PublicTrackingDTO {
  return {
    orderNumber: order.orderNumber,
    outletName: order.outletName,
    status: order.status,
    paymentStatus: order.paymentStatus,
    estimatedReadyAt: order.estimatedReadyAt?.toISOString() ?? null,
    serviceNameList: [...new Set(serviceNameList)],
    stepList: stepRowList.map((step) => ({
      stepKey: step.stepKey,
      isDone: step.isDone,
      completedAt: step.completedAt?.toISOString() ?? null,
    })),
  }
}
