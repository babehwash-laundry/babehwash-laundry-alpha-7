import { and, eq, inArray, like, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  blank,
  resolveAuditActor,
  throwIfConflictConstraint,
} from '../../db/repository-helpers'
import {
  auditLogs,
  courierTasks,
  customers,
  fragrances,
  inventoryItems,
  inventoryMovements,
  orderItems,
  orderLines,
  orderPayments,
  orderProductionSteps,
  orders,
  outlets,
  serviceInventoryUsages,
  services,
  vouchers,
} from '../../db/schema'
import { sanitizeAuditRecord, type AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { findOrderById } from './findOrderById'
import {
  computeOrderTotals,
  derivePaymentStatus,
  formatJakartaDateStamp,
  formatOrderNumber,
  generateQrToken,
  validateInitialPayments,
} from './pricing'
import type { CreateOrderInput, OrderDetail } from './types'

/**
 * Creates a laundry order inside a single DB transaction:
 * - Server-authoritative pricing, voucher discount, tax, service fee, and order date
 * - Unique `orderNumber` (`BW-{OUTLET_CODE}-{YYYYMMDD}-{SEQ}`) and `qrToken`
 * - Atomic `inventory_items.stock_qty` deduction + `inventory_movements` (`auto_deduct`)
 * - Initial `order_production_steps` seeding from service workflow steps
 * - Optional `courier_tasks` seeding when `needsPickup` or `needsDelivery` is set
 */
export async function createOrder({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateOrderInput
  actor?: AuditActor | undefined
}): Promise<OrderDetail> {
  if (input.lines.length === 0) {
    throw new RepositoryError('conflict', 'Order harus memiliki minimal satu layanan')
  }

  const actorUserId = actorUserIdOf({ actor })
  const orderDate = new Date()

  return db.transaction(async (tx) => {
    const outlet = await tx.query.outlets.findFirst({
      where: and(eq(outlets.id, input.outletId), eq(outlets.organizationId, organizationId)),
    })
    if (!outlet) {
      throw new RepositoryError('not_found', 'Outlet tidak ditemukan')
    }
    if (!outlet.isActive) {
      throw new RepositoryError('conflict', 'Outlet tidak aktif')
    }

    const customer = await tx.query.customers.findFirst({
      where: and(eq(customers.id, input.customerId), eq(customers.organizationId, organizationId)),
    })
    if (!customer) {
      throw new RepositoryError('not_found', 'Pelanggan tidak ditemukan')
    }

    const uniqueServiceIds = [...new Set(input.lines.map((line) => line.serviceId))]
    const serviceRows = await tx
      .select()
      .from(services)
      .where(
        and(eq(services.organizationId, organizationId), inArray(services.id, uniqueServiceIds)),
      )

    const serviceById = new Map(serviceRows.map((row) => [row.id, row]))
    for (const serviceId of uniqueServiceIds) {
      const svc = serviceById.get(serviceId)
      if (!svc) {
        throw new RepositoryError('not_found', 'Layanan tidak ditemukan')
      }
      if (!svc.isActive) {
        throw new RepositoryError('conflict', `Layanan "${svc.name}" sedang tidak aktif`)
      }
    }

    const uniqueFragranceIds = [
      ...new Set(
        input.lines
          .map((line) => line.fragranceId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      ),
    ]
    const fragranceById = new Map<string, { id: string; name: string }>()
    if (uniqueFragranceIds.length > 0) {
      const fragranceRows = await tx
        .select({ id: fragrances.id, name: fragrances.name })
        .from(fragrances)
        .where(
          and(
            eq(fragrances.organizationId, organizationId),
            inArray(fragrances.id, uniqueFragranceIds),
          ),
        )
      for (const row of fragranceRows) {
        fragranceById.set(row.id, row)
      }
      for (const fragranceId of uniqueFragranceIds) {
        if (!fragranceById.has(fragranceId)) {
          throw new RepositoryError('not_found', 'Parfum tidak ditemukan')
        }
      }
    }

    const trimmedVoucherCode = input.voucherCode?.trim()
    let appliedVoucher: typeof vouchers.$inferSelect | null = null
    if (trimmedVoucherCode && trimmedVoucherCode.length > 0) {
      const foundVoucher = await tx.query.vouchers.findFirst({
        where: and(
          eq(vouchers.organizationId, organizationId),
          sql`upper(btrim(${vouchers.code})) = ${trimmedVoucherCode.toUpperCase()}`,
        ),
      })
      if (!foundVoucher) {
        throw new RepositoryError('not_found', 'Kode voucher tidak ditemukan')
      }
      if (foundVoucher.outletId && foundVoucher.outletId !== outlet.id) {
        throw new RepositoryError('conflict', 'Voucher tidak berlaku untuk outlet ini')
      }
      appliedVoucher = foundVoucher
    }

    const pricedTotals = computeOrderTotals({
      lines: input.lines.map((line) => {
        const svc = serviceById.get(line.serviceId)!
        return {
          serviceId: svc.id,
          serviceName: svc.name,
          unitPrice: svc.price,
          quantity: line.quantity,
          estimatedHours: svc.estimatedHours,
        }
      }),
      voucher: appliedVoucher,
      taxRateBps: outlet.taxRateBps,
      serviceFee: outlet.serviceFee,
      now: orderDate,
    })

    const initialPayments = input.payments ?? []
    const paidAmount = initialPayments.reduce((sum, payment) => sum + payment.amount, 0)
    validateInitialPayments({
      paymentTiming: input.paymentTiming,
      totalAmount: pricedTotals.totalAmount,
      paidAmount,
    })
    const computedPaymentStatus = derivePaymentStatus({
      totalAmount: pricedTotals.totalAmount,
      paidAmount,
    })

    const dateStamp = formatJakartaDateStamp(orderDate)
    const normalizedOutletCode = outlet.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
    const codePrefix = `BW-${normalizedOutletCode.length > 0 ? normalizedOutletCode : 'OUTLET'}-${dateStamp}-`

    const existingTodayRows = await tx
      .select({ orderNumber: orders.orderNumber })
      .from(orders)
      .where(
        and(eq(orders.organizationId, organizationId), like(orders.orderNumber, `${codePrefix}%`)),
      )

    let maxSeq = 0
    for (const row of existingTodayRows) {
      const suffix = row.orderNumber.slice(codePrefix.length)
      const parsed = Number.parseInt(suffix, 10)
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed
      }
    }

    const orderNumber = formatOrderNumber({
      outletCode: outlet.code,
      date: orderDate,
      sequence: maxSeq + 1,
    })
    const qrToken = generateQrToken()
    const estimatedReadyAt =
      pricedTotals.maxEstimatedHours > 0
        ? new Date(orderDate.getTime() + pricedTotals.maxEstimatedHours * 3_600_000)
        : null

    try {
      if (appliedVoucher) {
        const voucherUpdate = await tx
          .update(vouchers)
          .set({
            usedCount: sql`${vouchers.usedCount} + 1`,
            updatedBy: actorUserId,
            updatedAt: orderDate,
          })
          .where(
            and(
              eq(vouchers.id, appliedVoucher.id),
              eq(vouchers.organizationId, organizationId),
              appliedVoucher.usageLimit !== null
                ? sql`${vouchers.usedCount} < ${appliedVoucher.usageLimit}`
                : sql`true`,
            ),
          )
          .returning({ id: vouchers.id })

        if (!voucherUpdate[0]) {
          throw new RepositoryError('conflict', 'Kuota penggunaan voucher sudah habis')
        }
      }

      const insertedOrders = await tx
        .insert(orders)
        .values({
          organizationId,
          outletId: outlet.id,
          customerId: customer.id,
          orderNumber,
          qrToken,
          orderDate,
          estimatedReadyAt,
          status: 'received',
          paymentTiming: input.paymentTiming,
          paymentStatus: computedPaymentStatus,
          voucherId: appliedVoucher?.id ?? null,
          voucherCode: appliedVoucher?.code ?? null,
          subtotal: pricedTotals.subtotal,
          discountAmount: pricedTotals.discountAmount,
          taxAmount: pricedTotals.taxAmount,
          serviceFee: pricedTotals.serviceFee,
          totalAmount: pricedTotals.totalAmount,
          paidAmount,
          storageRack: blank(input.storageRack),
          needsPickup: Boolean(input.needsPickup),
          needsDelivery: Boolean(input.needsDelivery),
          note: blank(input.note),
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()

      const createdOrder = insertedOrders[0]
      if (!createdOrder) {
        throw new RepositoryError('conflict', 'Order gagal disimpan')
      }

      const productionStepValues: Array<typeof orderProductionSteps.$inferInsert> = []
      const itemValues: Array<typeof orderItems.$inferInsert> = []

      for (let idx = 0; idx < input.lines.length; idx += 1) {
        const lineInput = input.lines[idx]!
        const pricedLine = pricedTotals.lines[idx]!
        const svc = serviceById.get(lineInput.serviceId)!
        const fragrance = lineInput.fragranceId ? fragranceById.get(lineInput.fragranceId) : null

        const insertedLines = await tx
          .insert(orderLines)
          .values({
            organizationId,
            outletId: outlet.id,
            orderId: createdOrder.id,
            serviceId: svc.id,
            serviceNameSnapshot: svc.name,
            serviceUnitSnapshot: svc.unit,
            fragranceId: fragrance?.id ?? null,
            fragranceNameSnapshot: fragrance?.name ?? null,
            quantity: lineInput.quantity.toFixed(3),
            unitPrice: pricedLine.unitPrice,
            subtotal: pricedLine.subtotal,
          })
          .returning({ id: orderLines.id })

        const createdLine = insertedLines[0]
        if (!createdLine) {
          throw new RepositoryError('conflict', 'Detail layanan order gagal disimpan')
        }

        const lineItems = lineInput.items ?? []
        for (const item of lineItems) {
          itemValues.push({
            organizationId,
            outletId: outlet.id,
            orderId: createdOrder.id,
            orderLineId: createdLine.id,
            masterItemId: blank(item.masterItemId),
            name: item.name.trim(),
            quantity: item.quantity,
            note: blank(item.note),
          })
        }

        const sortedSteps = [...(svc.workflowSteps ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)
        for (const step of sortedSteps) {
          productionStepValues.push({
            organizationId,
            outletId: outlet.id,
            orderId: createdOrder.id,
            orderLineId: createdLine.id,
            stepKey: step.stepKey,
            sortOrder: step.sortOrder,
            isRequired: step.isRequired,
            isDone: false,
          })
        }
      }

      if (itemValues.length > 0) {
        await tx.insert(orderItems).values(itemValues)
      }

      if (productionStepValues.length > 0) {
        await tx.insert(orderProductionSteps).values(productionStepValues)
      }

      if (initialPayments.length > 0) {
        await tx.insert(orderPayments).values(
          initialPayments.map((payment) => ({
            organizationId,
            outletId: outlet.id,
            orderId: createdOrder.id,
            paymentMethodId: blank(payment.paymentMethodId),
            channel: payment.method,
            amount: payment.amount,
            referenceCode: blank(payment.referenceCode),
            paidAt: payment.paidAt ? new Date(payment.paidAt) : orderDate,
            recordedBy: actorUserId,
            note: blank(payment.note),
          })),
        )
      }

      // Automatic inventory deduction via service_inventory_usages
      const usages = await tx
        .select({
          serviceId: serviceInventoryUsages.serviceId,
          inventoryItemId: serviceInventoryUsages.inventoryItemId,
          qtyPerServiceUnit: serviceInventoryUsages.qtyPerServiceUnit,
          itemOutletId: inventoryItems.outletId,
        })
        .from(serviceInventoryUsages)
        .innerJoin(inventoryItems, eq(serviceInventoryUsages.inventoryItemId, inventoryItems.id))
        .where(
          and(
            eq(serviceInventoryUsages.organizationId, organizationId),
            inArray(serviceInventoryUsages.serviceId, uniqueServiceIds),
            eq(inventoryItems.outletId, outlet.id),
          ),
        )

      const deductionByItemId = new Map<string, number>()
      for (const lineInput of input.lines) {
        for (const usage of usages) {
          if (usage.serviceId !== lineInput.serviceId) continue
          const perUnit = Number(usage.qtyPerServiceUnit)
          if (!Number.isFinite(perUnit) || perUnit <= 0) continue
          const qtyToDeduct = lineInput.quantity * perUnit
          deductionByItemId.set(
            usage.inventoryItemId,
            (deductionByItemId.get(usage.inventoryItemId) ?? 0) + qtyToDeduct,
          )
        }
      }

      for (const [inventoryItemId, deductQty] of deductionByItemId.entries()) {
        if (deductQty <= 0) continue
        const deductStr = deductQty.toFixed(3)
        const updatedItems = await tx
          .update(inventoryItems)
          .set({
            stockQty: sql`${inventoryItems.stockQty} - ${deductStr}::numeric`,
            updatedBy: actorUserId,
            updatedAt: orderDate,
          })
          .where(
            and(
              eq(inventoryItems.id, inventoryItemId),
              eq(inventoryItems.organizationId, organizationId),
              eq(inventoryItems.outletId, outlet.id),
            ),
          )
          .returning({ stockQty: inventoryItems.stockQty })

        const updatedItem = updatedItems[0]
        if (!updatedItem) continue

        await tx.insert(inventoryMovements).values({
          organizationId,
          outletId: outlet.id,
          inventoryItemId,
          orderId: createdOrder.id,
          movementType: 'auto_deduct',
          quantityDelta: (-deductQty).toFixed(3),
          balanceAfter: updatedItem.stockQty,
          note: `Auto-deduct untuk order ${orderNumber}`,
          actorUserId,
        })
      }

      // Seed courier tasks when requested
      const courierTaskValues: Array<typeof courierTasks.$inferInsert> = []
      if (input.needsPickup) {
        courierTaskValues.push({
          organizationId,
          outletId: outlet.id,
          orderId: createdOrder.id,
          taskType: 'pickup',
          status: 'pending',
          address: customer.address,
          note: blank(input.note),
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
      }
      if (input.needsDelivery) {
        courierTaskValues.push({
          organizationId,
          outletId: outlet.id,
          orderId: createdOrder.id,
          taskType: 'delivery',
          status: 'pending',
          address: customer.address,
          note: blank(input.note),
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
      }
      if (courierTaskValues.length > 0) {
        await tx.insert(courierTasks).values(courierTaskValues)
      }

      const resolvedActor = await resolveAuditActor({ executor: tx, actor })
      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId: resolvedActor.userId,
        actorEmail: resolvedActor.email,
        actorFullName: resolvedActor.fullName,
        action: 'create',
        entityType: 'order',
        entityId: createdOrder.id,
        afterData: sanitizeAuditRecord({
          id: createdOrder.id,
          orderNumber: createdOrder.orderNumber,
          outletId: createdOrder.outletId,
          customerId: createdOrder.customerId,
          subtotal: createdOrder.subtotal,
          discountAmount: createdOrder.discountAmount,
          taxAmount: createdOrder.taxAmount,
          serviceFee: createdOrder.serviceFee,
          totalAmount: createdOrder.totalAmount,
          paidAmount: createdOrder.paidAmount,
          paymentStatus: createdOrder.paymentStatus,
        }),
      })

      const detail = await findOrderById({
        db: tx,
        organizationId,
        orderId: createdOrder.id,
      })
      if (!detail) {
        throw new RepositoryError('conflict', 'Order gagal dimuat setelah disimpan')
      }
      return detail
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Order gagal disimpan' })
    }
  })
}
