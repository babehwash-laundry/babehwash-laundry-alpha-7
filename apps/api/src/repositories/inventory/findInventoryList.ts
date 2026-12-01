import { and, asc, count, eq, ilike, lte, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { escapeLikePattern, totalOf } from '../../db/repository-helpers'
import { inventoryItems } from '../../db/schema'
import type { Page } from '../../db/types'
import {
  toInventoryItemDTO,
  type InventoryItemRecordDTO,
  type InventoryListQuery,
} from './inventoryTypes'

/** Lists inventory items for an organization/outlet with server-side pagination and search. */
export async function findInventoryList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: InventoryListQuery
}): Promise<Page<InventoryItemRecordDTO>> {
  const limit = query.limit ?? 20
  const offset = query.offset ?? 0

  const conditions: SQL[] = [eq(inventoryItems.organizationId, organizationId)]
  if (query.outletId) conditions.push(eq(inventoryItems.outletId, query.outletId))
  if (query.isActive !== undefined) conditions.push(eq(inventoryItems.isActive, query.isActive))
  if (query.lowStockOnly) {
    conditions.push(lte(inventoryItems.stockQty, inventoryItems.minStockQty))
  }

  const term = query.search?.trim()
  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`
    const searchCond = or(ilike(inventoryItems.name, pattern), ilike(inventoryItems.unit, pattern))
    if (searchCond) conditions.push(searchCond)
  }

  const where = and(...conditions)
  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(inventoryItems)
      .where(where)
      .orderBy(asc(inventoryItems.createdAt), asc(inventoryItems.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(inventoryItems).where(where),
  ])

  return {
    items: rows.map(toInventoryItemDTO),
    limit,
    offset,
    total: totalOf(countRows),
  }
}

/** Finds a single inventory item by ID within an organization. */
export async function findInventoryItemById({
  db,
  organizationId,
  inventoryItemId,
}: {
  db: Database
  organizationId: string
  inventoryItemId: string
}): Promise<InventoryItemRecordDTO | null> {
  const row = await db.query.inventoryItems.findFirst({
    where: and(
      eq(inventoryItems.organizationId, organizationId),
      eq(inventoryItems.id, inventoryItemId),
    ),
  })
  return row ? toInventoryItemDTO(row) : null
}
