import { and, count, desc, eq, ilike, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { escapeLikePattern, totalOf } from '../../db/repository-helpers'
import { inventoryItems, inventoryMovements, users } from '../../db/schema'
import type { Page } from '../../db/types'
import {
  toInventoryMovementDTO,
  type InventoryMovementRecordDTO,
  type InventoryMovementsQuery,
} from './inventoryTypes'

/** Lists paginated inventory stock movements for an organization with item and actor metadata. */
export async function findInventoryMovements({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: InventoryMovementsQuery
}): Promise<Page<InventoryMovementRecordDTO>> {
  const limit = query.limit ?? 20
  const offset = query.offset ?? 0

  const conditions: SQL[] = [eq(inventoryMovements.organizationId, organizationId)]
  if (query.outletId) conditions.push(eq(inventoryMovements.outletId, query.outletId))
  if (query.inventoryItemId) {
    conditions.push(eq(inventoryMovements.inventoryItemId, query.inventoryItemId))
  }
  if (query.type) conditions.push(eq(inventoryMovements.movementType, query.type))

  const term = query.search?.trim()
  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`
    const searchCond = or(
      ilike(inventoryItems.name, pattern),
      ilike(inventoryMovements.note, pattern),
    )
    if (searchCond) conditions.push(searchCond)
  }

  const where = and(...conditions)

  const [rows, countRows] = await Promise.all([
    db
      .select({
        movement: inventoryMovements,
        itemName: inventoryItems.name,
        itemUnit: inventoryItems.unit,
        actorFullName: users.fullName,
        actorEmail: users.email,
      })
      .from(inventoryMovements)
      .leftJoin(inventoryItems, eq(inventoryMovements.inventoryItemId, inventoryItems.id))
      .leftJoin(users, eq(inventoryMovements.actorUserId, users.id))
      .where(where)
      .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(inventoryMovements)
      .leftJoin(inventoryItems, eq(inventoryMovements.inventoryItemId, inventoryItems.id))
      .where(where),
  ])

  return {
    items: rows.map((entry) =>
      toInventoryMovementDTO(entry.movement, {
        inventoryItemName: entry.itemName,
        unit: entry.itemUnit,
        actorName: entry.actorFullName ?? entry.actorEmail,
      }),
    ),
    limit,
    offset,
    total: totalOf(countRows),
  }
}
