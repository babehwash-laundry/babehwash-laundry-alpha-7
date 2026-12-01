import type {
  DeletionStatusRow,
  OrderStatusRow,
  PaymentChannelRow,
  PaymentStatusRow,
  PaymentTimingRow,
} from './row-types'

export type {
  DeletionStatusRow,
  OrderStatusRow,
  PaymentChannelRow,
  PaymentStatusRow,
  PaymentTimingRow,
}

export type OrderItemInput = {
  masterItemId?: string | null
  name: string
  quantity: number
  note?: string | null
}

export type OrderLineInput = {
  serviceId: string
  quantity: number
  fragranceId?: string | null
  items?: OrderItemInput[]
}

export type OrderPaymentInput = {
  paymentMethodId?: string | null
  method: PaymentChannelRow
  amount: number
  referenceCode?: string | null
  paidAt?: string | null
  note?: string | null
}

export type CreateOrderInput = {
  outletId: string
  customerId: string
  lines: OrderLineInput[]
  voucherCode?: string | null
  paymentTiming: PaymentTimingRow
  payments?: OrderPaymentInput[]
  storageRack?: string | null
  needsPickup?: boolean
  needsDelivery?: boolean
  note?: string | null
}

export type UpdateOrderInput = {
  status?: OrderStatusRow
  storageRack?: string | null
  note?: string | null
  estimatedReadyAt?: string | null
  payments?: OrderPaymentInput[]
}

export type OrderListParams = {
  limit?: number
  offset?: number
  outletId?: string
  status?: OrderStatusRow
  paymentStatus?: PaymentStatusRow
  customerId?: string
  search?: string
  from?: string
  to?: string
  includeDeleted?: boolean
}

export type OrderSummaryParams = {
  outletId?: string
  from?: string
  to?: string
}

export type OrderListItem = {
  id: string
  organizationId: string
  outletId: string
  outletCode: string | null
  outletName: string | null
  customerId: string
  customerName: string
  customerWhatsapp: string | null
  orderNumber: string
  code: string
  qrToken: string
  orderDate: string
  estimatedReadyAt: string | null
  status: OrderStatusRow
  paymentTiming: PaymentTimingRow
  paymentStatus: PaymentStatusRow
  subtotal: number
  discountAmount: number
  discount: number
  taxAmount: number
  serviceFee: number
  totalAmount: number
  total: number
  paidAmount: number
  storageRack: string | null
  needsPickup: boolean
  needsDelivery: boolean
  note: string | null
  createdAt: string
  updatedAt: string
}

export type OrderSummaryMetrics = {
  totalOrders: number
  totalRevenue: number
  paidRevenue: number
  unpaidAmount: number
  statusCounts: Record<OrderStatusRow, number>
  paymentStatusCounts: Record<PaymentStatusRow, number>
}

export type OrderItemDetail = {
  id: string
  orderLineId: string | null
  masterItemId: string | null
  name: string
  quantity: number
  note: string | null
  photoObjectKey: string | null
  hasPhoto: boolean
}

export type OrderLineDetail = {
  id: string
  serviceId: string
  serviceName: string
  serviceUnit: string
  fragranceId: string | null
  fragranceName: string | null
  quantity: number
  unitPrice: number
  subtotal: number
  items: OrderItemDetail[]
}

export type OrderPaymentDetail = {
  id: string
  paymentMethodId: string | null
  channel: PaymentChannelRow
  method: PaymentChannelRow
  amount: number
  referenceCode: string | null
  paidAt: string
  recordedBy: string | null
  note: string | null
}

export type OrderProductionStepDetail = {
  id: string
  orderLineId: string | null
  stepKey: string
  sortOrder: number
  isRequired: boolean
  isDone: boolean
  completedAt: string | null
  completedByUserId: string | null
  completedByName: string | null
}

export type OrderDetail = OrderListItem & {
  voucherId: string | null
  voucherCode: string | null
  outletAddress: string | null
  outletPhone: string | null
  outletFonnteToken: string | null
  customerAddress: string | null
  deletedAt: string | null
  lines: OrderLineDetail[]
  payments: OrderPaymentDetail[]
  productionSteps: OrderProductionStepDetail[]
}

export type DeletionRequestRecord = {
  id: string
  organizationId: string
  outletId: string
  orderId: string
  orderNumber: string | null
  orderTotalAmount: number | null
  customerName: string | null
  requestedBy: string
  requestedByUserId: string
  requestedByName: string | null
  reason: string
  status: DeletionStatusRow
  resolvedByUserId: string | null
  resolvedByName: string | null
  resolvedAt: string | null
  resolutionNote: string | null
  createdAt: string
  updatedAt: string
}

export type DeletionRequestListParams = {
  limit?: number
  offset?: number
  status?: DeletionStatusRow
  outletId?: string
}

export type ResolveDeletionRequestInput = {
  status: 'approved' | 'rejected'
  resolutionNote?: string | null
}

export type WaNotificationLogInput = {
  organizationId: string
  outletId: string
  orderId: string
  recipientPhone: string
  messageBody: string
  status: 'sent' | 'failed'
  providerMessageId?: string | null
  providerResponse?: Record<string, unknown> | null
  errorMessage?: string | null
  sentByUserId?: string | null
}
