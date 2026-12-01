import { and, eq, inArray, sql } from 'drizzle-orm'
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
  inventoryItems,
  inventoryMovements,
  orderDeletionRequests,
  orders,
} from '../../db/schema'
import { sanitizeAuditRecord, type AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import type { DeletionRequestRecord, ResolveDeletionRequestInput } from './types'

export type ResolveDeletionRequestResult = {
  request: DeletionRequestRecord
  restoredInventoryCount: number
}

/**
 * Resolves a pending deletion request (`approved` or `rejected`) inside a single DB transaction.
 * When `approved`, soft-deletes/cancels the order, cancels open courier tasks, and restores
 * all `auto_deduct` inventory movements back to `inventory_items.stock_qty` with `restore` logs.
 */
export async function resolveDeletionRequest({
  db,
  organizationId,
  requestId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  requestId: string
  input: ResolveDeletionRequestInput
  actor?: AuditActor | undefined
}): Promise<ResolveDeletionRequestResult | null> {
  const actorUserId = actorUserIdOf({ actor })
  const now = new Date()

  return db.transaction(async (tx) => {
    const existing = await tx.query.orderDeletionRequests.findFirst({
      where: and(
        eq(orderDeletionRequests.id, requestId),
        eq(orderDeletionRequests.organizationId, organizationId),
      ),
      with: {
        order: {
          with: {
            customer: {
              columns: { fullName: true },
            },
          },
        },
        requestedByUser: {
          columns: { fullName: true, email: true },
        },
      },
    })
    if (!existing) return null

    if (existing.status !== 'pending') {
      throw new RepositoryError('conflict', 'Pengajuan hapus transaksi sudah diproses sebelumnya')
    }

    try {
      const updatedReqRows = await tx
        .update(orderDeletionRequests)
        .set({
          status: input.status,
          resolvedByUserId: actorUserId,
          resolvedAt: now,
          resolutionNote: blank(input.resolutionNote),
          updatedAt: now,
        })
        .where(
          and(
            eq(orderDeletionRequests.id, requestId),
            eq(orderDeletionRequests.organizationId, organizationId),
            eq(orderDeletionRequests.status, 'pending'),
          ),
        )
        .returning()

      const updatedReq = updatedReqRows[0]
      if (!updatedReq) {
        throw new RepositoryError('conflict', 'Pengajuan hapus transaksi sudah diproses sebelumnya')
      }

      let restoredInventoryCount = 0

      if (input.status === 'approved' && existing.order) {
        const targetOrder = existing.order

        await tx
          .update(orders)
          .set({
            status: 'cancelled',
            deletedAt: now,
            updatedBy: actorUserId,
            updatedAt: now,
          })
          .where(and(eq(orders.id, targetOrder.id), eq(orders.organizationId, organizationId)))

        await tx
          .update(courierTasks)
          .set({
            status: 'cancelled',
            updatedBy: actorUserId,
            updatedAt: now,
          })
          .where(
            and(
              eq(courierTasks.orderId, targetOrder.id),
              eq(courierTasks.organizationId, organizationId),
              inArray(courierTasks.status, ['pending', 'assigned']),
            ),
          )

        // Restore auto-deducted inventory movements cleanly (idempotent check against existing restore rows)
        const orderMovements = await tx
          .select()
          .from(inventoryMovements)
          .where(
            and(
              eq(inventoryMovements.organizationId, organizationId),
              eq(inventoryMovements.orderId, targetOrder.id),
            ),
          )

        const alreadyRestored = orderMovements.some((m) => m.movementType === 'restore')
        if (!alreadyRestored) {
          const restoreByItemId = new Map<string, number>()
          for (const movement of orderMovements) {
            if (movement.movementType !== 'auto_deduct') continue
            const delta = Math.abs(Number(movement.quantityDelta))
            if (!Number.isFinite(delta) || delta <= 0) continue
            restoreByItemId.set(
              movement.inventoryItemId,
              (restoreByItemId.get(movement.inventoryItemId) ?? 0) + delta,
            )
          }

          for (const [inventoryItemId, restoreQty] of restoreByItemId.entries()) {
            const restoreStr = restoreQty.toFixed(3)
            const restoredItems = await tx
              .update(inventoryItems)
              .set({
                stockQty: sql`${inventoryItems.stockQty} + ${restoreStr}::numeric`,
                updatedBy: actorUserId,
                updatedAt: now,
              })
              .where(
                and(
                  eq(inventoryItems.id, inventoryItemId),
                  eq(inventoryItems.organizationId, organizationId),
                ),
              )
              .returning({ stockQty: inventoryItems.stockQty, outletId: inventoryItems.outletId })

            const restoredItem = restoredItems[0]
            if (!restoredItem) continue

            await tx.insert(inventoryMovements).values({
              organizationId,
              outletId: restoredItem.outletId,
              inventoryItemId,
              orderId: targetOrder.id,
              movementType: 'restore',
              quantityDelta: restoreStr,
              balanceAfter: restoredItem.stockQty,
              note: `Restore stok dari pembatalan order ${targetOrder.orderNumber}`,
              actorUserId,
            })
            restoredInventoryCount += 1
          }
        }
      }

      const resolvedActor = await resolveAuditActor({ executor: tx, actor })
      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId: resolvedActor.userId,
        actorEmail: resolvedActor.email,
        actorFullName: resolvedActor.fullName,
        action: input.status === 'approved' ? 'delete' : 'update',
        entityType: 'order_deletion_request',
        entityId: updatedReq.id,
        beforeData: sanitizeAuditRecord({ status: existing.status }),
        afterData: sanitizeAuditRecord({
          status: updatedReq.status,
          orderId: updatedReq.orderId,
          resolutionNote: updatedReq.resolutionNote,
          restoredInventoryCount,
        }),
      })

      return {
        request: {
          id: updatedReq.id,
          organizationId: updatedReq.organizationId,
          outletId: updatedReq.outletId,
          orderId: updatedReq.orderId,
          orderNumber: existing.order?.orderNumber ?? null,
          orderTotalAmount: existing.order?.totalAmount ?? null,
          customerName: existing.order?.customer?.fullName ?? null,
          requestedBy: updatedReq.requestedByUserId,
          requestedByUserId: updatedReq.requestedByUserId,
          requestedByName:
            existing.requestedByUser?.fullName ?? existing.requestedByUser?.email ?? null,
          reason: updatedReq.reason,
          status: updatedReq.status,
          resolvedByUserId: updatedReq.resolvedByUserId,
          resolvedByName: resolvedActor.fullName ?? resolvedActor.email ?? null,
          resolvedAt: updatedReq.resolvedAt ? updatedReq.resolvedAt.toISOString() : null,
          resolutionNote: updatedReq.resolutionNote,
          createdAt: updatedReq.createdAt.toISOString(),
          updatedAt: updatedReq.updatedAt.toISOString(),
        },
        restoredInventoryCount,
      }
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({
        error,
        message: 'Pengajuan hapus transaksi gagal diproses',
      })
    }
  })
}
