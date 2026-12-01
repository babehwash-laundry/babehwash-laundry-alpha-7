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
import { findOrderById } from './findOrderById'
import { derivePaymentStatus } from './pricing'
import type { OrderDetail, UpdateOrderInput } from './types'

/** Updates mutable order metadata (status, rack, note, estimatedReadyAt) and optional payments. */
export async function updateOrder({
  db,
  organizationId,
  orderId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  orderId: string
  input: UpdateOrderInput
  actor?: AuditActor | undefined
}): Promise<OrderDetail | null> {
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
      throw new RepositoryError('conflict', 'Order yang dibatalkan tidak dapat diubah')
    }

    const patch: Partial<typeof orders.$inferInsert> = {
      updatedBy: actorUserId,
      updatedAt: now,
    }

    if (input.status !== undefined) patch.status = input.status
    if (input.storageRack !== undefined) patch.storageRack = blank(input.storageRack)
    if (input.note !== undefined) patch.note = blank(input.note)
    if (input.estimatedReadyAt !== undefined) {
      patch.estimatedReadyAt = input.estimatedReadyAt ? new Date(input.estimatedReadyAt) : null
    }

    try {
      if (input.payments && input.payments.length > 0) {
        await tx.insert(orderPayments).values(
          input.payments.map((payment) => ({
            organizationId,
            outletId: existing.outletId,
            orderId: existing.id,
            paymentMethodId: blank(payment.paymentMethodId),
            channel: payment.method,
            amount: payment.amount,
            referenceCode: blank(payment.referenceCode),
            paidAt: payment.paidAt ? new Date(payment.paidAt) : now,
            recordedBy: actorUserId,
            note: blank(payment.note),
          })),
        )

        const addedAmount = input.payments.reduce((sum, p) => sum + p.amount, 0)
        const nextPaidAmount = existing.paidAmount + addedAmount
        patch.paidAmount = nextPaidAmount
        patch.paymentStatus = derivePaymentStatus({
          totalAmount: existing.totalAmount,
          paidAmount: nextPaidAmount,
        })
      }

      await tx
        .update(orders)
        .set(patch)
        .where(and(eq(orders.id, orderId), eq(orders.organizationId, organizationId)))

      const resolvedActor = await resolveAuditActor({ executor: tx, actor })
      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId: resolvedActor.userId,
        actorEmail: resolvedActor.email,
        actorFullName: resolvedActor.fullName,
        action: 'update',
        entityType: 'order',
        entityId: existing.id,
        beforeData: sanitizeAuditRecord({
          status: existing.status,
          storageRack: existing.storageRack,
          note: existing.note,
          paidAmount: existing.paidAmount,
          paymentStatus: existing.paymentStatus,
        }),
        afterData: sanitizeAuditRecord({
          status: patch.status ?? existing.status,
          storageRack: patch.storageRack !== undefined ? patch.storageRack : existing.storageRack,
          note: patch.note !== undefined ? patch.note : existing.note,
          paidAmount: patch.paidAmount ?? existing.paidAmount,
          paymentStatus: patch.paymentStatus ?? existing.paymentStatus,
        }),
      })

      return findOrderById({ db: tx, organizationId, orderId })
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Order gagal diperbarui' })
    }
  })
}
