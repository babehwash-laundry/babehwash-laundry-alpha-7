import {
  DeletionRequestStatusDTOSchema,
  PaymentMethodDTOSchema,
  PaymentStatusDTOSchema,
  PaymentTimingDTOSchema,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { z } from 'zod/v4-mini'
import { pageOf } from '@/services/laundry/client'

export const ALL_ORDER_STATUS_LIST = [
  'received',
  'in_production',
  'ready',
  'ready_for_pickup',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
  'cancelled',
] as const

export const AllOrderStatusSchema = z.enum(ALL_ORDER_STATUS_LIST)
export type AllOrderStatus = z.infer<typeof AllOrderStatusSchema>

export type PaymentStatus = z.infer<typeof PaymentStatusDTOSchema>
export type PaymentTiming = z.infer<typeof PaymentTimingDTOSchema>
export type PaymentMethod = z.infer<typeof PaymentMethodDTOSchema>
export type DeletionRequestStatus = z.infer<typeof DeletionRequestStatusDTOSchema>

const optStr = () => z.optional(z.nullable(z.string()))
const numOrDefault = (fallback = 0) => z._default(z.number(), fallback)
const boolOrDefault = (fallback = false) => z._default(z.boolean(), fallback)

export const ExtendedOrderListItemSchema = z.object({
  id: z.string(),
  organizationId: z.optional(z.string()),
  outletId: z.string(),
  outletCode: optStr(),
  outletName: optStr(),
  customerId: z.string(),
  customerName: z.string(),
  customerWhatsapp: optStr(),
  orderNumber: z.optional(z.string()),
  code: z.string(),
  orderDate: z.optional(z.string()),
  estimatedReadyAt: optStr(),
  status: AllOrderStatusSchema,
  paymentTiming: PaymentTimingDTOSchema,
  paymentStatus: PaymentStatusDTOSchema,
  subtotal: numOrDefault(0),
  discountAmount: z.optional(z.number()),
  discount: numOrDefault(0),
  taxAmount: numOrDefault(0),
  serviceFee: numOrDefault(0),
  totalAmount: z.optional(z.number()),
  total: numOrDefault(0),
  paidAmount: numOrDefault(0),
  storageRack: optStr(),
  needsPickup: boolOrDefault(false),
  needsDelivery: boolOrDefault(false),
  note: optStr(),
  createdAt: z.string(),
  updatedAt: z.optional(z.string()),
})

export type ExtendedOrderListItem = z.infer<typeof ExtendedOrderListItemSchema>
export const ExtendedOrderPageSchema = pageOf(ExtendedOrderListItemSchema)

export const ExtendedOrderItemDetailSchema = z.object({
  id: z.optional(z.string()),
  orderLineId: optStr(),
  masterItemId: optStr(),
  name: z.string(),
  quantity: z.number(),
  note: optStr(),
  photoObjectKey: optStr(),
  hasPhoto: boolOrDefault(false),
})

export type ExtendedOrderItemDetail = z.infer<typeof ExtendedOrderItemDetailSchema>

export const ExtendedOrderLineDetailSchema = z.object({
  id: z.optional(z.string()),
  serviceId: z.string(),
  serviceName: z.optional(z.string()),
  serviceUnit: z.optional(z.string()),
  fragranceId: optStr(),
  fragranceName: optStr(),
  quantity: z.number(),
  unitPrice: z.number(),
  subtotal: z.number(),
  items: z._default(z.array(ExtendedOrderItemDetailSchema), []),
})

export type ExtendedOrderLineDetail = z.infer<typeof ExtendedOrderLineDetailSchema>

export const ExtendedOrderPaymentDetailSchema = z.object({
  id: z.optional(z.string()),
  paymentMethodId: optStr(),
  channel: z.optional(PaymentMethodDTOSchema),
  method: PaymentMethodDTOSchema,
  amount: z.number(),
  referenceCode: optStr(),
  paidAt: z.optional(z.string()),
  recordedBy: optStr(),
  note: optStr(),
})

export type ExtendedOrderPaymentDetail = z.infer<typeof ExtendedOrderPaymentDetailSchema>

export const ExtendedProductionStepDetailSchema = z.object({
  id: z.string(),
  orderLineId: optStr(),
  stepKey: z.string(),
  sortOrder: z.number(),
  isRequired: boolOrDefault(true),
  isDone: boolOrDefault(false),
  completedAt: optStr(),
  completedByUserId: optStr(),
  completedByName: optStr(),
})

export type ExtendedProductionStepDetail = z.infer<typeof ExtendedProductionStepDetailSchema>

export const ExtendedOrderDetailSchema = z.extend(ExtendedOrderListItemSchema, {
  voucherId: optStr(),
  voucherCode: optStr(),
  outletAddress: optStr(),
  outletPhone: optStr(),
  customerAddress: optStr(),
  deletedAt: optStr(),
  lines: z._default(z.array(ExtendedOrderLineDetailSchema), []),
  payments: z._default(z.array(ExtendedOrderPaymentDetailSchema), []),
  productionSteps: z._default(z.array(ExtendedProductionStepDetailSchema), []),
})

export type ExtendedOrderDetail = z.infer<typeof ExtendedOrderDetailSchema>

export const ExtendedDeletionRequestSchema = z.object({
  id: z.string(),
  organizationId: z.optional(z.string()),
  outletId: z.optional(z.string()),
  orderId: z.string(),
  orderNumber: optStr(),
  orderTotalAmount: z.optional(z.nullable(z.number())),
  customerName: optStr(),
  requestedBy: z.string(),
  requestedByUserId: z.optional(z.string()),
  requestedByName: optStr(),
  reason: z.string(),
  status: DeletionRequestStatusDTOSchema,
  resolvedByUserId: optStr(),
  resolvedByName: optStr(),
  resolvedAt: optStr(),
  resolutionNote: optStr(),
  createdAt: z.string(),
  updatedAt: z.optional(z.string()),
})

export type ExtendedDeletionRequest = z.infer<typeof ExtendedDeletionRequestSchema>
export const ExtendedDeletionRequestPageSchema = pageOf(ExtendedDeletionRequestSchema)

export type OrderSummaryView = {
  totalOrders: number
  totalRevenue: number
  paidRevenue: number
  unpaidAmount: number
  unpaidOrdersCount: number
  activeOrdersCount: number
  completedOrdersCount: number
}

function toSafeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function toRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** Extracts normalized KPI metrics from the `/orders/summary` response. */
export function extractOrderSummary(raw: Record<string, unknown> | undefined): OrderSummaryView {
  const statusCounts = toRecord(raw?.statusCounts)
  const paymentCounts = toRecord(raw?.paymentStatusCounts)

  const unpaidCount = toSafeNumber(paymentCounts?.unpaid)
  const partialCount = toSafeNumber(paymentCounts?.partial)
  const completedCount = toSafeNumber(statusCounts?.completed)
  const cancelledCount = toSafeNumber(statusCounts?.cancelled)
  const totalOrders = toSafeNumber(raw?.totalOrders)
  const activeOrdersCount = Math.max(0, totalOrders - completedCount - cancelledCount)

  return {
    totalOrders,
    totalRevenue: toSafeNumber(raw?.totalRevenue),
    paidRevenue: toSafeNumber(raw?.paidRevenue),
    unpaidAmount: toSafeNumber(raw?.unpaidAmount),
    unpaidOrdersCount: unpaidCount + partialCount,
    activeOrdersCount,
    completedOrdersCount: completedCount,
  }
}

export type BadgeTone = 'income' | 'expense' | 'capital' | 'due' | 'muted'

export const ORDER_STATUS_META: Record<AllOrderStatus, { label: string; variant: BadgeTone }> = {
  received: { label: 'Diterima', variant: 'muted' },
  in_production: { label: 'Diproses', variant: 'due' },
  ready: { label: 'Siap', variant: 'capital' },
  ready_for_pickup: { label: 'Siap diambil', variant: 'capital' },
  ready_for_delivery: { label: 'Siap diantar', variant: 'capital' },
  out_for_delivery: { label: 'Diantar', variant: 'capital' },
  completed: { label: 'Selesai', variant: 'income' },
  cancelled: { label: 'Dibatalkan', variant: 'expense' },
}

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; variant: BadgeTone }> = {
  paid: { label: 'Lunas', variant: 'income' },
  partial: { label: 'Sebagian', variant: 'due' },
  unpaid: { label: 'Belum bayar', variant: 'expense' },
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Tunai',
  transfer: 'Transfer',
  qris: 'QRIS',
}

export const PAYMENT_TIMING_LABEL: Record<PaymentTiming, string> = {
  full_now: 'Bayar lunas di muka',
  down_payment: 'Uang muka (DP)',
  pay_on_pickup: 'Bayar saat ambil',
}

export const DELETION_STATUS_META: Record<
  DeletionRequestStatus,
  { label: string; variant: BadgeTone }
> = {
  pending: { label: 'Menunggu', variant: 'due' },
  approved: { label: 'Disetujui', variant: 'income' },
  rejected: { label: 'Ditolak', variant: 'expense' },
}

export const PRODUCTION_STEP_LABEL: Record<string, string> = {
  label: 'Pelabelan',
  sortir: 'Sortir',
  cleaning: 'Pembersihan',
  spotting: 'Penghilangan noda',
  detailing: 'Detailing',
  cuci: 'Cuci',
  kering: 'Pengeringan',
  setrika: 'Setrika',
  lipat: 'Lipat',
  pengemasan: 'Pengemasan',
  rak_penyimpanan: 'Rak penyimpanan',
}

/** Formats an ISO timestamp into compact WIB date and time without timezone clutter. */
export function formatOrderDateTime(value: string | null | undefined, includeTime = true): string {
  if (!value) return '-'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value

  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed)

  if (!includeTime) return datePart

  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(parsed)
    .replace(':', '.')

  return `${datePart}, ${timePart}`
}

/** Resolves remaining payable balance for an order. */
export function getRemainingAmount(order: {
  total: number
  totalAmount?: number
  paidAmount: number
  status?: string
}): number {
  if (order.status === 'cancelled') return 0
  const grandTotal = order.totalAmount ?? order.total
  return Math.max(0, grandTotal - order.paidAmount)
}
