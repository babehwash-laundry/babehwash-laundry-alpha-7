import { and, asc, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import type { DbExecutor } from '../../db/repository-helpers'
import {
  orderItems,
  orderLines,
  orderPayments,
  orderProductionSteps,
  orders,
} from '../../db/schema'
import type {
  OrderDetail,
  OrderItemDetail,
  OrderLineDetail,
  OrderPaymentDetail,
  OrderProductionStepDetail,
} from './types'

/** Loads a full order detail (outlet, customer, lines, items, payments, production steps). */
export async function findOrderById({
  db,
  organizationId,
  orderId,
}: {
  db: Database | DbExecutor
  organizationId: string
  orderId: string
}): Promise<OrderDetail | null> {
  const row = await db.query.orders.findFirst({
    where: and(eq(orders.id, orderId), eq(orders.organizationId, organizationId)),
    with: {
      outlet: true,
      customer: true,
      lines: {
        orderBy: [asc(orderLines.createdAt), asc(orderLines.id)],
      },
      items: {
        orderBy: [asc(orderItems.createdAt), asc(orderItems.id)],
      },
      payments: {
        orderBy: [asc(orderPayments.paidAt), asc(orderPayments.id)],
      },
      productionSteps: {
        orderBy: [asc(orderProductionSteps.sortOrder), asc(orderProductionSteps.id)],
      },
    },
  })

  if (!row || !row.customer) return null

  const itemsByLineId = new Map<string, OrderItemDetail[]>()
  for (const item of row.items) {
    const detail: OrderItemDetail = {
      id: item.id,
      orderLineId: item.orderLineId,
      masterItemId: item.masterItemId,
      name: item.name,
      quantity: item.quantity,
      note: item.note,
      photoObjectKey: item.photoObjectKey,
      hasPhoto: Boolean(item.photoObjectKey && item.photoObjectKey.trim().length > 0),
    }
    const key = item.orderLineId ?? '__unlinked__'
    const list = itemsByLineId.get(key)
    if (list) {
      list.push(detail)
    } else {
      itemsByLineId.set(key, [detail])
    }
  }

  const lines: OrderLineDetail[] = row.lines.map((line) => ({
    id: line.id,
    serviceId: line.serviceId,
    serviceName: line.serviceNameSnapshot,
    serviceUnit: line.serviceUnitSnapshot,
    fragranceId: line.fragranceId,
    fragranceName: line.fragranceNameSnapshot,
    quantity: Number(line.quantity),
    unitPrice: line.unitPrice,
    subtotal: line.subtotal,
    items: itemsByLineId.get(line.id) ?? [],
  }))

  const payments: OrderPaymentDetail[] = row.payments.map((payment) => ({
    id: payment.id,
    paymentMethodId: payment.paymentMethodId,
    channel: payment.channel,
    method: payment.channel,
    amount: payment.amount,
    referenceCode: payment.referenceCode,
    paidAt: payment.paidAt.toISOString(),
    recordedBy: payment.recordedBy,
    note: payment.note,
  }))

  const productionSteps: OrderProductionStepDetail[] = row.productionSteps.map((step) => ({
    id: step.id,
    orderLineId: step.orderLineId,
    stepKey: step.stepKey,
    sortOrder: step.sortOrder,
    isRequired: step.isRequired,
    isDone: step.isDone,
    completedAt: step.completedAt ? step.completedAt.toISOString() : null,
    completedByUserId: step.completedByUserId,
    completedByName: step.completedByName,
  }))

  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    outletCode: row.outlet?.code ?? null,
    outletName: row.outlet?.name ?? null,
    outletAddress: row.outlet?.address ?? null,
    outletPhone: row.outlet?.phone ?? null,
    outletFonnteToken: row.outlet?.fonnteToken ?? null,
    customerId: row.customerId,
    customerName: row.customer.fullName,
    customerWhatsapp: row.customer.whatsappNumber,
    customerAddress: row.customer.address,
    orderNumber: row.orderNumber,
    code: row.orderNumber,
    qrToken: row.qrToken,
    orderDate: row.orderDate.toISOString(),
    estimatedReadyAt: row.estimatedReadyAt ? row.estimatedReadyAt.toISOString() : null,
    status: row.status,
    paymentTiming: row.paymentTiming,
    paymentStatus: row.paymentStatus,
    voucherId: row.voucherId,
    voucherCode: row.voucherCode,
    subtotal: row.subtotal,
    discountAmount: row.discountAmount,
    discount: row.discountAmount,
    taxAmount: row.taxAmount,
    serviceFee: row.serviceFee,
    totalAmount: row.totalAmount,
    total: row.totalAmount,
    paidAmount: row.paidAmount,
    storageRack: row.storageRack,
    needsPickup: row.needsPickup,
    needsDelivery: row.needsDelivery,
    note: row.note,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    lines,
    payments,
    productionSteps,
  }
}
