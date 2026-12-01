import { and, count, desc, eq, gte, ilike, isNull, lt, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { escapeLikePattern, totalOf } from '../../db/repository-helpers'
import { customers, orders, outlets } from '../../db/schema'
import { jakartaDayStart, jakartaNextDayStart, type Page } from '../../db/types'
import type { OrderListItem, OrderListParams } from './types'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

/** Lists orders in an organization with server-side pagination and multi-criteria filtering. */
export async function findOrderList({
  db,
  organizationId,
  params = {},
}: {
  db: Database
  organizationId: string
  params?: OrderListParams
}): Promise<Page<OrderListItem>> {
  const limit = Math.min(Math.max(params.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT)
  const offset = Math.max(params.offset ?? 0, 0)

  const conditions: SQL[] = [eq(orders.organizationId, organizationId)]
  if (!params.includeDeleted) {
    conditions.push(isNull(orders.deletedAt))
  }
  if (params.outletId) {
    conditions.push(eq(orders.outletId, params.outletId))
  }
  if (params.status) {
    conditions.push(eq(orders.status, params.status))
  }
  if (params.paymentStatus) {
    conditions.push(eq(orders.paymentStatus, params.paymentStatus))
  }
  if (params.customerId) {
    conditions.push(eq(orders.customerId, params.customerId))
  }
  if (params.from) {
    conditions.push(gte(orders.orderDate, jakartaDayStart(params.from)))
  }
  if (params.to) {
    conditions.push(lt(orders.orderDate, jakartaNextDayStart(params.to)))
  }

  const trimmedSearch = params.search?.trim()
  if (trimmedSearch && trimmedSearch.length > 0) {
    const pattern = `%${escapeLikePattern(trimmedSearch)}%`
    const searchCond = or(
      ilike(orders.orderNumber, pattern),
      ilike(customers.fullName, pattern),
      ilike(customers.whatsappNumber, pattern),
      ilike(orders.storageRack, pattern),
    )
    if (searchCond) {
      conditions.push(searchCond)
    }
  }

  const whereClause = and(...conditions)

  const [rows, totalRows] = await Promise.all([
    db
      .select({
        order: orders,
        customerName: customers.fullName,
        customerWhatsapp: customers.whatsappNumber,
        outletCode: outlets.code,
        outletName: outlets.name,
      })
      .from(orders)
      .innerJoin(customers, eq(orders.customerId, customers.id))
      .leftJoin(outlets, eq(orders.outletId, outlets.id))
      .where(whereClause)
      .orderBy(desc(orders.orderDate), desc(orders.id))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(orders)
      .innerJoin(customers, eq(orders.customerId, customers.id))
      .where(whereClause),
  ])

  const items: OrderListItem[] = rows.map(
    ({ order, customerName, customerWhatsapp, outletCode, outletName }) => ({
      id: order.id,
      organizationId: order.organizationId,
      outletId: order.outletId,
      outletCode: outletCode ?? null,
      outletName: outletName ?? null,
      customerId: order.customerId,
      customerName,
      customerWhatsapp: customerWhatsapp ?? null,
      orderNumber: order.orderNumber,
      code: order.orderNumber,
      qrToken: order.qrToken,
      orderDate: order.orderDate.toISOString(),
      estimatedReadyAt: order.estimatedReadyAt ? order.estimatedReadyAt.toISOString() : null,
      status: order.status,
      paymentTiming: order.paymentTiming,
      paymentStatus: order.paymentStatus,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      discount: order.discountAmount,
      taxAmount: order.taxAmount,
      serviceFee: order.serviceFee,
      totalAmount: order.totalAmount,
      total: order.totalAmount,
      paidAmount: order.paidAmount,
      storageRack: order.storageRack,
      needsPickup: order.needsPickup,
      needsDelivery: order.needsDelivery,
      note: order.note,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    }),
  )

  return {
    items,
    limit,
    offset,
    total: totalOf(totalRows),
  }
}
