import { and, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  blank,
  resolveAuditActor,
  throwIfConflictConstraint,
} from '../../db/repository-helpers'
import { auditLogs, orderPayments, orders } from '../../db/schema'
import { sanitizeAuditRecord, type AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { derivePaymentStatus } from './pricing'
import type { OrderPaymentDetail, OrderPaymentInput } from './types'

export type AddOrderPaymentResult = {
  payment: OrderPaymentDetail
  orderId: string
  paidAmount: number
  totalAmount: number
  paymentStatus: 'unpaid' | 'partial' | 'paid'
}

/** Records a settlement/DP payment on an existing order and updates paidAmount & paymentStatus atomically. */
export async function addOrderPayment({
  db,
  organizationId,
  orderId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  orderId: string
  input: OrderPaymentInput
  actor?: AuditActor | undefined
}): Promise<AddOrderPaymentResult | null> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new RepositoryError('conflict', 'Nominal pembayaran harus bilangan bulat positif')
  }

  const actorUserId = actorUserIdOf({ actor })
  const now = new Date()

  return db.transaction(async (tx) => {
    const existing = await tx.query.orders.findFirst({
      where: and(
        eq(orders.id, orderId),
        eq(orders.organizationId, organizationId),
        isNull(orders.deletedAt),
      ),
    })
    if (!existing) return null

    if (existing.status === 'cancelled') {
      throw new RepositoryError('conflict', 'Order yang dibatalkan tidak dapat menerima pembayaran')
    }

    try {
      const insertedPayments = await tx
        .insert(orderPayments)
        .values({
          organizationId,
          outletId: existing.outletId,
          orderId: existing.id,
          paymentMethodId: blank(input.paymentMethodId),
          channel: input.method,
          amount: input.amount,
          referenceCode: blank(input.referenceCode),
          paidAt: input.paidAt ? new Date(input.paidAt) : now,
          recordedBy: actorUserId,
          note: blank(input.note),
        })
        .returning()

      const createdPayment = insertedPayments[0]
      if (!createdPayment) {
        throw new RepositoryError('conflict', 'Pembayaran gagal disimpan')
      }

      const nextPaidAmount = existing.paidAmount + input.amount
      const nextPaymentStatus = derivePaymentStatus({
        totalAmount: existing.totalAmount,
        paidAmount: nextPaidAmount,
      })

      await tx
        .update(orders)
        .set({
          paidAmount: nextPaidAmount,
          paymentStatus: nextPaymentStatus,
          updatedBy: actorUserId,
          updatedAt: now,
        })
        .where(and(eq(orders.id, existing.id), eq(orders.organizationId, organizationId)))

      const resolvedActor = await resolveAuditActor({ executor: tx, actor })
      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId: resolvedActor.userId,
        actorEmail: resolvedActor.email,
        actorFullName: resolvedActor.fullName,
        action: 'create',
        entityType: 'order_payment',
        entityId: createdPayment.id,
        afterData: sanitizeAuditRecord({
          orderId: existing.id,
          channel: createdPayment.channel,
          amount: createdPayment.amount,
          paidAmountAfter: nextPaidAmount,
          paymentStatusAfter: nextPaymentStatus,
        }),
      })

      return {
        payment: {
          id: createdPayment.id,
          paymentMethodId: createdPayment.paymentMethodId,
          channel: createdPayment.channel,
          method: createdPayment.channel,
          amount: createdPayment.amount,
          referenceCode: createdPayment.referenceCode,
          paidAt: createdPayment.paidAt.toISOString(),
          recordedBy: createdPayment.recordedBy,
          note: createdPayment.note,
        },
        orderId: existing.id,
        paidAmount: nextPaidAmount,
        totalAmount: existing.totalAmount,
        paymentStatus: nextPaymentStatus,
      }
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Pembayaran gagal disimpan' })
    }
  })
}
