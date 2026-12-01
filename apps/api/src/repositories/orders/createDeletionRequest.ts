import { and, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  resolveAuditActor,
  throwIfConflictConstraint,
} from '../../db/repository-helpers'
import { auditLogs, orderDeletionRequests, orders } from '../../db/schema'
import { sanitizeAuditRecord, type AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import type { DeletionRequestRecord } from './types'

/** Submits a pending deletion request (`Hapus Transaksi`) for Owner/Admin approval. */
export async function createDeletionRequest({
  db,
  organizationId,
  orderId,
  reason,
  actor,
}: {
  db: Database
  organizationId: string
  orderId: string
  reason: string
  actor?: AuditActor | undefined
}): Promise<DeletionRequestRecord | null> {
  const actorUserId = actorUserIdOf({ actor })
  if (!actorUserId) {
    throw new RepositoryError(
      'conflict',
      'Identitas pengguna wajib untuk pengajuan hapus transaksi',
    )
  }

  return db.transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({
      where: and(
        eq(orders.id, orderId),
        eq(orders.organizationId, organizationId),
        isNull(orders.deletedAt),
      ),
      with: {
        customer: {
          columns: { fullName: true },
        },
      },
    })
    if (!order) return null

    if (order.status === 'cancelled') {
      throw new RepositoryError('conflict', 'Order sudah dibatalkan')
    }

    const existingPending = await tx.query.orderDeletionRequests.findFirst({
      where: and(
        eq(orderDeletionRequests.organizationId, organizationId),
        eq(orderDeletionRequests.orderId, orderId),
        eq(orderDeletionRequests.status, 'pending'),
      ),
      columns: { id: true },
    })
    if (existingPending) {
      throw new RepositoryError(
        'conflict',
        'Pengajuan hapus transaksi untuk order ini sudah menunggu persetujuan',
      )
    }

    try {
      const inserted = await tx
        .insert(orderDeletionRequests)
        .values({
          organizationId,
          outletId: order.outletId,
          orderId: order.id,
          requestedByUserId: actorUserId,
          reason: reason.trim(),
          status: 'pending',
        })
        .returning()

      const row = inserted[0]
      if (!row) {
        throw new RepositoryError('conflict', 'Pengajuan hapus transaksi gagal disimpan')
      }

      const resolvedActor = await resolveAuditActor({ executor: tx, actor })
      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId: resolvedActor.userId,
        actorEmail: resolvedActor.email,
        actorFullName: resolvedActor.fullName,
        action: 'create',
        entityType: 'order_deletion_request',
        entityId: row.id,
        afterData: sanitizeAuditRecord({
          id: row.id,
          orderId: row.orderId,
          orderNumber: order.orderNumber,
          reason: row.reason,
          status: row.status,
        }),
      })

      return {
        id: row.id,
        organizationId: row.organizationId,
        outletId: row.outletId,
        orderId: row.orderId,
        orderNumber: order.orderNumber,
        orderTotalAmount: order.totalAmount,
        customerName: order.customer?.fullName ?? null,
        requestedBy: row.requestedByUserId,
        requestedByUserId: row.requestedByUserId,
        requestedByName: resolvedActor.fullName ?? resolvedActor.email ?? null,
        reason: row.reason,
        status: row.status,
        resolvedByUserId: row.resolvedByUserId,
        resolvedByName: null,
        resolvedAt: null,
        resolutionNote: row.resolutionNote,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({
        error,
        message: 'Pengajuan hapus transaksi gagal disimpan',
      })
    }
  })
}
