import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  deleteEntityWithAudit,
  throwIfConflictConstraint,
} from '../../db/repository-helpers'
import { inventoryItems } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { assertOutletInOrganization, writeDomainAuditLog } from '../catalog/catalogTypes'
import {
  formatNumeric3,
  toInventoryItemDTO,
  type InventoryItemRecordDTO,
  type UpdateInventoryItemInput,
} from './inventoryTypes'

/** Updates inventory item metadata (`name`, `unit`, `minStock`, `isActive`, `outletId`). */
export async function updateInventoryItem({
  db,
  organizationId,
  inventoryItemId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  inventoryItemId: string
  input: UpdateInventoryItemInput
  actor?: AuditActor | undefined
}): Promise<InventoryItemRecordDTO | null> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const existing = await tx.query.inventoryItems.findFirst({
      where: and(
        eq(inventoryItems.organizationId, organizationId),
        eq(inventoryItems.id, inventoryItemId),
      ),
    })
    if (!existing) return null

    if (input.outletId !== undefined) {
      await assertOutletInOrganization({
        executor: tx,
        organizationId,
        outletId: input.outletId,
      })
    }

    const patch: Partial<typeof inventoryItems.$inferInsert> = {
      updatedBy: actorUserId,
    }
    if (input.outletId !== undefined) patch.outletId = input.outletId
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.unit !== undefined) patch.unit = input.unit.trim()
    if (input.minStock !== undefined) patch.minStockQty = formatNumeric3(input.minStock)
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedRows = await tx
        .update(inventoryItems)
        .set(patch)
        .where(
          and(
            eq(inventoryItems.organizationId, organizationId),
            eq(inventoryItems.id, inventoryItemId),
          ),
        )
        .returning()
      const updated = updatedRows[0]
      if (!updated) return null

      const afterDto = toInventoryItemDTO(updated)
      await writeDomainAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'inventory_item',
        entityId: inventoryItemId,
        beforeData: toInventoryItemDTO(existing),
        afterData: afterDto,
      })
      return afterDto
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Item inventori gagal diperbarui' })
    }
  })
}

/** Deletes an inventory item with audit snapshot. */
export async function deleteInventoryItem({
  db,
  organizationId,
  inventoryItemId,
  actor,
}: {
  db: Database
  organizationId: string
  inventoryItemId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  return deleteEntityWithAudit({
    db,
    organizationId,
    entityType: 'inventory_item' as never,
    entityId: inventoryItemId,
    actor,
    selectBefore: async (tx) => {
      const row = await tx.query.inventoryItems.findFirst({
        where: and(
          eq(inventoryItems.organizationId, organizationId),
          eq(inventoryItems.id, inventoryItemId),
        ),
      })
      return row ? toInventoryItemDTO(row) : null
    },
    deleteRow: async (tx) => {
      const deleted = await tx
        .delete(inventoryItems)
        .where(
          and(
            eq(inventoryItems.organizationId, organizationId),
            eq(inventoryItems.id, inventoryItemId),
          ),
        )
        .returning({ id: inventoryItems.id })
      return deleted.length > 0
    },
    toSnapshot: (before) => before,
  })
}
