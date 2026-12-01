import type { Database } from '../../db/client'
import { adjustInventoryStock } from './adjustInventoryStock'
import { createInventoryItem } from './createInventoryItem'
import { findInventoryItemById, findInventoryList } from './findInventoryList'
import { findInventoryMovements } from './findInventoryMovements'
import type { InventoryRepository } from './inventoryTypes'
import { deleteInventoryItem, updateInventoryItem } from './updateInventoryItem'

export * from './adjustInventoryStock'
export * from './createInventoryItem'
export * from './findInventoryList'
export * from './findInventoryMovements'
export * from './inventoryTypes'
export * from './updateInventoryItem'

/** Creates a Drizzle-backed InventoryRepository bound to the given Database instance. */
export function createInventoryRepository(db: Database): InventoryRepository {
  return {
    listItems: (organizationId, query) => findInventoryList({ db, organizationId, query }),
    getItem: (organizationId, inventoryItemId) =>
      findInventoryItemById({ db, organizationId, inventoryItemId }),
    createItem: (organizationId, input, actor) =>
      createInventoryItem({ db, organizationId, input, actor }),
    updateItem: (organizationId, inventoryItemId, input, actor) =>
      updateInventoryItem({ db, organizationId, inventoryItemId, input, actor }),
    deleteItem: (organizationId, inventoryItemId, actor) =>
      deleteInventoryItem({ db, organizationId, inventoryItemId, actor }),
    adjustStock: (organizationId, inventoryItemId, input, actor) =>
      adjustInventoryStock({ db, organizationId, inventoryItemId, input, actor }),
    listMovements: (organizationId, query) => findInventoryMovements({ db, organizationId, query }),
  }
}
