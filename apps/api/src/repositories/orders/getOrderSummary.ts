import { and, count, eq, gte, isNull, lt, sql, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { orders } from '../../db/schema'
import { jakartaDayStart, jakartaNextDayStart } from '../../db/types'
import type {
  OrderStatusRow,
  OrderSummaryMetrics,
  OrderSummaryParams,
  PaymentStatusRow,
} from './types'

function emptyStatusCounts(): Record<OrderStatusRow, number> {
  return {
    received: 0,
    in_production: 0,
    ready: 0,
    ready_for_pickup: 0,
    ready_for_delivery: 0,
    out_for_delivery: 0,
    completed: 0,
    cancelled: 0,
  }
}

function emptyPaymentStatusCounts(): Record<PaymentStatusRow, number> {
  return {
    unpaid: 0,
    partial: 0,
    paid: 0,
  }
}

/** Computes aggregated order KPIs (counts, revenue, paid, unpaid) on the server. */
export async function getOrderSummary({
  db,
  organizationId,
  params = {},
}: {
  db: Database
  organizationId: string
  params?: OrderSummaryParams
}): Promise<OrderSummaryMetrics> {
  const conditions: SQL[] = [eq(orders.organizationId, organizationId), isNull(orders.deletedAt)]
  if (params.outletId) {
    conditions.push(eq(orders.outletId, params.outletId))
  }
  if (params.from) {
    conditions.push(gte(orders.orderDate, jakartaDayStart(params.from)))
  }
  if (params.to) {
    conditions.push(lt(orders.orderDate, jakartaNextDayStart(params.to)))
  }

  const whereClause = and(...conditions)

  const [totalsRows, statusRows, paymentRows] = await Promise.all([
    db
      .select({
        totalOrders: count(),
        totalRevenue: sql<number>`coalesce(sum(case when ${orders.status} <> 'cancelled' then ${orders.totalAmount} else 0 end), 0)`,
        paidRevenue: sql<number>`coalesce(sum(case when ${orders.status} <> 'cancelled' then least(${orders.paidAmount}, ${orders.totalAmount}) else 0 end), 0)`,
      })
      .from(orders)
      .where(whereClause),
    db
      .select({
        status: orders.status,
        total: count(),
      })
      .from(orders)
      .where(whereClause)
      .groupBy(orders.status),
    db
      .select({
        paymentStatus: orders.paymentStatus,
        total: count(),
      })
      .from(orders)
      .where(whereClause)
      .groupBy(orders.paymentStatus),
  ])

  const totals = totalsRows[0]
  const totalOrders = Number(totals?.totalOrders ?? 0)
  const totalRevenue = Number(totals?.totalRevenue ?? 0)
  const paidRevenue = Number(totals?.paidRevenue ?? 0)
  const unpaidAmount = Math.max(0, totalRevenue - paidRevenue)

  const statusCounts = emptyStatusCounts()
  for (const row of statusRows) {
    statusCounts[row.status] = Number(row.total ?? 0)
  }

  const paymentStatusCounts = emptyPaymentStatusCounts()
  for (const row of paymentRows) {
    paymentStatusCounts[row.paymentStatus] = Number(row.total ?? 0)
  }

  return {
    totalOrders,
    totalRevenue,
    paidRevenue,
    unpaidAmount,
    statusCounts,
    paymentStatusCounts,
  }
}
