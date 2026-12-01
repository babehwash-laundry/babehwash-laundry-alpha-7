import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf } from '../../db/repository-helpers'
import { inventoryItems, inventoryMovements } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { writeDomainAuditLog } from '../catalog/catalogTypes'
import {
  computeStockAdjustment,
  formatNumeric3,
  parseNumeric3,
  toInventoryItemDTO,
  toInventoryMovementDTO,
  type AdjustInventoryStockInput,
  type InventoryAdjustResultDTO,
} from './inventoryTypes'

/** Atomically adjusts inventory stock inside a row-locked transaction and appends an immutable movement row. */
export async function adjustInventoryStock({
  db,
  organizationId,
  inventoryItemId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  inventoryItemId: string
  input: AdjustInventoryStockInput
  actor?: AuditActor | undefined
}): Promise<InventoryAdjustResultDTO | null> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const lockedRows = await tx
      .select()
      .from(inventoryItems)
      .where(
        and(
          eq(inventoryItems.organizationId, organizationId),
          eq(inventoryItems.id, inventoryItemId),
        ),
      )
      .for('update')
      .limit(1)

    const current = lockedRows[0]
    if (!current) return null

    const currentStock = parseNumeric3(current.stockQty)
    const { delta, nextStock } = computeStockAdjustment({
      currentStock,
      type: input.type,
      quantity: input.quantity,
      targetStock: input.targetStock,
    })

    const updatedRows = await tx
      .update(inventoryItems)
      .set({
        stockQty: formatNumeric3(nextStock),
        updatedBy: actorUserId,
      })
      .where(
        and(
          eq(inventoryItems.organizationId, organizationId),
          eq(inventoryItems.id, inventoryItemId),
        ),
      )
      .returning()

    const updated = updatedRows[0]
    if (!updated) return null

    const movementRows = await tx
      .insert(inventoryMovements)
      .values({
        organizationId,
        outletId: current.outletId,
        inventoryItemId: current.id,
        movementType: input.type,
        quantityDelta: formatNumeric3(delta),
        balanceAfter: formatNumeric3(nextStock),
        note: input.note?.trim() || null,
        actorUserId,
      })
      .returning()

    const movement = movementRows[0]
    if (!movement) throw new Error('Inventory movement insert returned no row')

    const beforeDto = toInventoryItemDTO(current)
    const afterDto = toInventoryItemDTO(updated)
    const movementDto = toInventoryMovementDTO(movement, {
      inventoryItemName: updated.name,
      unit: updated.unit,
      actorName: actor?.fullName ?? actor?.email ?? null,
    })

    await writeDomainAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'update',
      entityType: 'inventory_item',
      entityId: inventoryItemId,
      beforeData: beforeDto,
      afterData: afterDto,
      metadata: {
        movementId: movement.id,
        movementType: input.type,
        quantityDelta: delta,
      },
    })

    return { item: afterDto, movement: movementDto }
  })
}
