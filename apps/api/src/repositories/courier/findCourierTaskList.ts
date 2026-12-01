import { and, desc, eq, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { courierTasks } from '../../db/schema'
import { toCourierTaskDTO, type CourierTaskDTO } from './toCourierTaskDTO'

type CourierTaskRow = typeof courierTasks.$inferSelect

/** Paginated courier task list filterable by status, type, outlet and assigned courier. */
export async function findCourierTaskList({
  db,
  organizationId,
  outletId,
  status,
  taskType,
  courierUserId,
  limit,
  offset,
}: {
  db: Database
  organizationId: string
  outletId?: string | undefined
  status?: CourierTaskRow['status'] | undefined
  taskType?: CourierTaskRow['taskType'] | undefined
  courierUserId?: string | undefined
  limit: number
  offset: number
}): Promise<{ items: CourierTaskDTO[]; limit: number; offset: number; total: number }> {
  const whereClause = and(
    eq(courierTasks.organizationId, organizationId),
    outletId ? eq(courierTasks.outletId, outletId) : undefined,
    status ? eq(courierTasks.status, status) : undefined,
    taskType ? eq(courierTasks.taskType, taskType) : undefined,
    courierUserId ? eq(courierTasks.courierUserId, courierUserId) : undefined,
  )
  const totalRowList = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(courierTasks)
    .where(whereClause)
  const rowList = await db
    .select()
    .from(courierTasks)
    .where(whereClause)
    .orderBy(desc(courierTasks.createdAt), courierTasks.id)
    .limit(limit)
    .offset(offset)
  return { items: rowList.map(toCourierTaskDTO), limit, offset, total: totalRowList[0]?.total ?? 0 }
}
