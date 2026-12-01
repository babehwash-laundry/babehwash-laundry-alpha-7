import type { Database } from '../../db/client'
import { actorUserIdOf, throwIfConflictConstraint } from '../../db/repository-helpers'
import { inventoryItems, inventoryMovements } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { assertOutletInOrganization, writeDomainAuditLog } from '../catalog/catalogTypes'
import {
  formatNumeric3,
  roundQty3,
  toInventoryItemDTO,
  type CreateInventoryItemInput,
  type InventoryItemRecordDTO,
} from './inventoryTypes'

/** Creates an inventory item and records an initial movement when initial stock > 0. */
export async function createInventoryItem({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateInventoryItemInput
  actor?: AuditActor | undefined
}): Promise<InventoryItemRecordDTO> {
  const actorUserId = actorUserIdOf({ actor })
  const initialStock = roundQty3(input.stock)

  return db.transaction(async (tx) => {
    await assertOutletInOrganization({
      executor: tx,
      organizationId,
      outletId: input.outletId,
    })

    try {
      const inserted = await tx
        .insert(inventoryItems)
        .values({
          organizationId,
          outletId: input.outletId,
          name: input.name.trim(),
          unit: input.unit.trim(),
          stockQty: formatNumeric3(initialStock),
          minStockQty: formatNumeric3(input.minStock),
          isActive: input.isActive,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = inserted[0]
      if (!row) throw new Error('Inventory item insert returned no row')

      if (initialStock > 0) {
        await tx.insert(inventoryMovements).values({
          organizationId,
          outletId: input.outletId,
          inventoryItemId: row.id,
          movementType: 'in',
          quantityDelta: formatNumeric3(initialStock),
          balanceAfter: formatNumeric3(initialStock),
          note: 'Stok awal',
          actorUserId,
        })
      }

      const dto = toInventoryItemDTO(row)
      await writeDomainAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'inventory_item',
        entityId: dto.id,
        afterData: dto,
      })
      return dto
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Item inventori gagal disimpan' })
    }
  })
}
