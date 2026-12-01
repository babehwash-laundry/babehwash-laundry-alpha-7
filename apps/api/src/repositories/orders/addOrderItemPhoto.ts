import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { resolveAuditActor } from '../../db/repository-helpers'
import { auditLogs, orderItems } from '../../db/schema'
import { sanitizeAuditRecord, type AuditActor } from '../../db/types'
import type { OrderItemDetail } from './types'

export type OrderItemPhotoUpdateResult = {
  item: OrderItemDetail
  previousPhotoObjectKey: string | null
}

/** Finds an order item's stored R2 photo object key scoped by organization and order. */
export async function findOrderItemPhoto({
  db,
  organizationId,
  orderId,
  itemId,
}: {
  db: Database
  organizationId: string
  orderId: string
  itemId: string
}): Promise<{ id: string; photoObjectKey: string | null } | null> {
  const row = await db.query.orderItems.findFirst({
    where: and(
      eq(orderItems.id, itemId),
      eq(orderItems.orderId, orderId),
      eq(orderItems.organizationId, organizationId),
    ),
    columns: {
      id: true,
      photoObjectKey: true,
    },
  })

  return row ?? null
}

/** Attaches or replaces an R2 evidence photo object key on an order item. */
export async function addOrderItemPhoto({
  db,
  organizationId,
  orderId,
  itemId,
  photoObjectKey,
  actor,
}: {
  db: Database
  organizationId: string
  orderId: string
  itemId: string
  photoObjectKey: string
  actor?: AuditActor | undefined
}): Promise<OrderItemPhotoUpdateResult | null> {
  return db.transaction(async (tx) => {
    const existing = await tx.query.orderItems.findFirst({
      where: and(
        eq(orderItems.id, itemId),
        eq(orderItems.orderId, orderId),
        eq(orderItems.organizationId, organizationId),
      ),
    })
    if (!existing) return null

    const updatedRows = await tx
      .update(orderItems)
      .set({
        photoObjectKey,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(orderItems.id, itemId),
          eq(orderItems.orderId, orderId),
          eq(orderItems.organizationId, organizationId),
        ),
      )
      .returning()

    const updated = updatedRows[0]
    if (!updated) return null

    const resolvedActor = await resolveAuditActor({ executor: tx, actor })
    await tx.insert(auditLogs).values({
      organizationId,
      actorUserId: resolvedActor.userId,
      actorEmail: resolvedActor.email,
      actorFullName: resolvedActor.fullName,
      action: 'update',
      entityType: 'order_item',
      entityId: updated.id,
      beforeData: sanitizeAuditRecord({ photoObjectKey: existing.photoObjectKey }),
      afterData: sanitizeAuditRecord({ photoObjectKey: updated.photoObjectKey }),
    })

    return {
      item: {
        id: updated.id,
        orderLineId: updated.orderLineId,
        masterItemId: updated.masterItemId,
        name: updated.name,
        quantity: updated.quantity,
        note: updated.note,
        photoObjectKey: updated.photoObjectKey,
        hasPhoto: Boolean(updated.photoObjectKey),
      },
      previousPhotoObjectKey: existing.photoObjectKey,
    }
  })
}
