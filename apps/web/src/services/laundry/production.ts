import {
  ProductionOrderDTOSchema,
  type OrderStatusDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { laundryCall, looseRecordDTOSchema, pageOf, type LaundryListQuery } from './client'

export const ProductionQueuePageDTOSchema = pageOf(ProductionOrderDTOSchema)

export const getProductionQueue = (query: LaundryListQuery & { status?: OrderStatusDTO } = {}) =>
  laundryCall({ path: '/production/queue', query, schema: ProductionQueuePageDTOSchema })

export const lookupProductionOrder = (code: string) =>
  laundryCall({
    path: `/production/orders/lookup/${encodeURIComponent(code)}`,
    schema: looseRecordDTOSchema,
  })

export const toggleProductionStep = (orderId: string, stepId: string, isDone: boolean) =>
  laundryCall({
    path: `/production/orders/${orderId}/steps/${stepId}`,
    method: 'PATCH',
    body: { isDone },
    schema: looseRecordDTOSchema,
  })

export const setStorageRack = (orderId: string, storageRack: string | null) =>
  laundryCall({
    path: `/production/orders/${orderId}/storage-rack`,
    method: 'PATCH',
    body: { storageRack },
    schema: looseRecordDTOSchema,
  })
