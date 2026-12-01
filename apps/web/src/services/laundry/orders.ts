import {
  OrderDTOSchema,
  OrderSummaryDTOSchema,
  SendWaResponseDTOSchema,
  type CreateOrderBodyDTO,
  type OrderPaymentDTO,
  type OrderStatusDTO,
  type PaymentStatusDTO,
  type UpdateOrderBodyDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { apiBlobCall, apiCall, resolveOrganizationEndpoint } from '@/services/http'
import { outletHeaders } from '@/stores/outlet'
import { laundryCall, looseRecordDTOSchema, pageOf, type LaundryListQuery } from './client'

export const OrderPageDTOSchema = pageOf(OrderSummaryDTOSchema)

export type OrderListQuery = LaundryListQuery & {
  status?: OrderStatusDTO
  paymentStatus?: PaymentStatusDTO
  customerId?: string
  from?: string
  to?: string
}

export const getOrderList = (query: OrderListQuery = {}) =>
  laundryCall({ path: '/orders', query, schema: OrderPageDTOSchema })

export const getOrderSummary = (query: LaundryListQuery = {}) =>
  laundryCall({ path: '/orders/summary', query, schema: looseRecordDTOSchema })

export const getOrder = (id: string) =>
  laundryCall({ path: `/orders/${id}`, schema: OrderDTOSchema })

export const createOrder = (body: CreateOrderBodyDTO) =>
  laundryCall({ path: '/orders', method: 'POST', body, schema: OrderDTOSchema })

export const updateOrder = (id: string, body: UpdateOrderBodyDTO) =>
  laundryCall({ path: `/orders/${id}`, method: 'PATCH', body, schema: OrderDTOSchema })

export const addOrderPayment = (id: string, body: OrderPaymentDTO) =>
  laundryCall({ path: `/orders/${id}/payments`, method: 'POST', body, schema: OrderDTOSchema })

export const sendOrderWhatsapp = (id: string, body: Record<string, unknown> = {}) =>
  laundryCall({
    path: `/orders/${id}/send-wa`,
    method: 'POST',
    body,
    schema: SendWaResponseDTOSchema,
  })

export const requestOrderDeletion = (id: string, body: { reason: string }) =>
  laundryCall({
    path: `/orders/${id}/delete-request`,
    method: 'POST',
    body,
    schema: looseRecordDTOSchema,
  })

export async function uploadOrderItemPhoto(orderId: string, itemId: string, file: File) {
  const body = new FormData()
  body.set('file', file)
  return await apiCall({
    url: resolveOrganizationEndpoint({ path: `/orders/${orderId}/items/${itemId}/photo` }),
    schema: looseRecordDTOSchema,
    init: { method: 'POST', headers: outletHeaders(), body },
  })
}

export async function getOrderItemPhotoBlob(orderId: string, itemId: string) {
  return await apiBlobCall({
    url: resolveOrganizationEndpoint({ path: `/orders/${orderId}/items/${itemId}/photo` }),
    init: { headers: outletHeaders() },
  })
}
