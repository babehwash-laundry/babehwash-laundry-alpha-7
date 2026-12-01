import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { orderLines, orderProductionSteps, orders } from '../../db/schema'

export type ProductionQueueItemDTO = {
  id: string
  orderNumber: string
  outletId: string
  status: string
  storageRack: string | null
  estimatedReadyAt: string | null
  orderDate: string
  serviceNameList: string[]
  requiredStepCount: number
  doneRequiredStepCount: number
}

export type ProductionQueuePage = {
  items: ProductionQueueItemDTO[]
  limit: number
  offset: number
  total: number
}

type OrderStatus = (typeof orders.$inferSelect)['status']

const DEFAULT_QUEUE_STATUS_LIST: OrderStatus[] = ['received', 'in_production', 'ready']

/** Paginated workshop queue, filterable by status and outlet, oldest orders first by default. */
export async function findProductionQueue({
  db,
  organizationId,
  outletId,
  status,
  limit,
  offset,
}: {
  db: Database
  organizationId: string
  outletId?: string | undefined
  status?: OrderStatus | undefined
  limit: number
  offset: number
}): Promise<ProductionQueuePage> {
  const whereClause = and(
    eq(orders.organizationId, organizationId),
    sql`${orders.deletedAt} is null`,
    outletId ? eq(orders.outletId, outletId) : undefined,
    status ? eq(orders.status, status) : inArray(orders.status, DEFAULT_QUEUE_STATUS_LIST),
  )

  const totalRowList = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(orders)
    .where(whereClause)
  const total = totalRowList[0]?.total ?? 0

  const orderRowList = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      outletId: orders.outletId,
      status: orders.status,
      storageRack: orders.storageRack,
      estimatedReadyAt: orders.estimatedReadyAt,
      orderDate: orders.orderDate,
    })
    .from(orders)
    .where(whereClause)
    .orderBy(desc(sql`${orders.estimatedReadyAt} is not null`), orders.estimatedReadyAt, orders.id)
    .limit(limit)
    .offset(offset)

  const orderIdList = orderRowList.map((row) => row.id)
  const lineRowList = orderIdList.length
    ? await db
        .select({ orderId: orderLines.orderId, name: orderLines.serviceNameSnapshot })
        .from(orderLines)
        .where(inArray(orderLines.orderId, orderIdList))
    : []
  const stepRowList = orderIdList.length
    ? await db
        .select({
          orderId: orderProductionSteps.orderId,
          isRequired: orderProductionSteps.isRequired,
          isDone: orderProductionSteps.isDone,
        })
        .from(orderProductionSteps)
        .where(inArray(orderProductionSteps.orderId, orderIdList))
    : []

  const items = orderRowList.map((row): ProductionQueueItemDTO => {
    const stepList = stepRowList.filter((step) => step.orderId === row.id && step.isRequired)
    return {
      id: row.id,
      orderNumber: row.orderNumber,
      outletId: row.outletId,
      status: row.status,
      storageRack: row.storageRack,
      estimatedReadyAt: row.estimatedReadyAt?.toISOString() ?? null,
      orderDate: row.orderDate.toISOString(),
      serviceNameList: [
        ...new Set(lineRowList.filter((line) => line.orderId === row.id).map((l) => l.name)),
      ],
      requiredStepCount: stepList.length,
      doneRequiredStepCount: stepList.filter((step) => step.isDone).length,
    }
  })

  return { items, limit, offset, total }
}
