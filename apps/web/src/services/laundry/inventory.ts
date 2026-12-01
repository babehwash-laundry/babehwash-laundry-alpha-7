import {
  InventoryItemDTOSchema,
  InventoryMovementDTOSchema,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { laundryCall, pageOf, type LaundryListQuery } from './client'

export const InventoryItemPageDTOSchema = pageOf(InventoryItemDTOSchema)
export const InventoryMovementPageDTOSchema = pageOf(InventoryMovementDTOSchema)

export const getInventoryItemList = (query: LaundryListQuery = {}) =>
  laundryCall({ path: '/inventory/items', query, schema: InventoryItemPageDTOSchema })

export const getInventoryItem = (id: string) =>
  laundryCall({ path: `/inventory/items/${id}`, schema: InventoryItemDTOSchema })

export type InventoryItemBodyDTO = {
  outletId?: string | null
  name?: string
  unit?: string
  minStock?: number
  stock?: number
}

export const createInventoryItem = (body: InventoryItemBodyDTO) =>
  laundryCall({
    path: '/inventory/items',
    method: 'POST',
    body,
    schema: InventoryItemDTOSchema,
  })

export const updateInventoryItem = (id: string, body: InventoryItemBodyDTO) =>
  laundryCall({
    path: `/inventory/items/${id}`,
    method: 'PATCH',
    body,
    schema: InventoryItemDTOSchema,
  })

export const deleteInventoryItem = (id: string) =>
  laundryCall({
    path: `/inventory/items/${id}`,
    method: 'DELETE',
    schema: InventoryItemDTOSchema,
  })

export type AdjustInventoryBodyDTO = {
  type?: 'in' | 'out' | 'adjustment'
  quantity: number
  note?: string | null
}

export const adjustInventoryItem = (id: string, body: AdjustInventoryBodyDTO) =>
  laundryCall({
    path: `/inventory/items/${id}/adjust`,
    method: 'POST',
    body,
    schema: InventoryItemDTOSchema,
  })

export const getInventoryMovementList = (query: LaundryListQuery = {}) =>
  laundryCall({ path: '/inventory/movements', query, schema: InventoryMovementPageDTOSchema })
