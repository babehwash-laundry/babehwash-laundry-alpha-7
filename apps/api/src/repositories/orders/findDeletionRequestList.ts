import { and, count, desc, eq, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { totalOf } from '../../db/repository-helpers'
import { orderDeletionRequests } from '../../db/schema'
import type { Page } from '../../db/types'
import type { DeletionRequestListParams, DeletionRequestRecord } from './types'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

/** Lists order deletion requests for Owner/Admin review with pagination and status/outlet filters. */
export async function findDeletionRequestList({
  db,
  organizationId,
  params = {},
}: {
  db: Database
  organizationId: string
  params?: DeletionRequestListParams
}): Promise<Page<DeletionRequestRecord>> {
  const limit = Math.min(Math.max(params.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT)
  const offset = Math.max(params.offset ?? 0, 0)

  const conditions: SQL[] = [eq(orderDeletionRequests.organizationId, organizationId)]
  if (params.status) {
    conditions.push(eq(orderDeletionRequests.status, params.status))
  }
  if (params.outletId) {
    conditions.push(eq(orderDeletionRequests.outletId, params.outletId))
  }

  const whereClause = and(...conditions)

  const [rows, totalRows] = await Promise.all([
    db.query.orderDeletionRequests.findMany({
      where: whereClause,
      orderBy: [desc(orderDeletionRequests.createdAt), desc(orderDeletionRequests.id)],
      limit,
      offset,
      with: {
        order: {
          columns: {
            orderNumber: true,
            totalAmount: true,
          },
          with: {
            customer: {
              columns: {
                fullName: true,
              },
            },
          },
        },
        requestedByUser: {
          columns: {
            fullName: true,
            email: true,
          },
        },
        resolvedByUser: {
          columns: {
            fullName: true,
            email: true,
          },
        },
      },
    }),
    db.select({ total: count() }).from(orderDeletionRequests).where(whereClause),
  ])

  const items: DeletionRequestRecord[] = rows.map((row) => ({
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    orderId: row.orderId,
    orderNumber: row.order?.orderNumber ?? null,
    orderTotalAmount: row.order?.totalAmount ?? null,
    customerName: row.order?.customer?.fullName ?? null,
    requestedBy: row.requestedByUserId,
    requestedByUserId: row.requestedByUserId,
    requestedByName: row.requestedByUser?.fullName ?? row.requestedByUser?.email ?? null,
    reason: row.reason,
    status: row.status,
    resolvedByUserId: row.resolvedByUserId,
    resolvedByName: row.resolvedByUser?.fullName ?? row.resolvedByUser?.email ?? null,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    resolutionNote: row.resolutionNote,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }))

  return {
    items,
    limit,
    offset,
    total: totalOf(totalRows),
  }
}
