import type {
  CustomerDTO,
  PaymentMethodDTO,
  PaymentTimingDTO,
  ServiceDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'

export type PosStepId = 'customer' | 'cart' | 'payment' | 'items'

export const POS_STEPS: ReadonlyArray<{ id: PosStepId; label: string; shortLabel: string }> = [
  { id: 'customer', label: 'Pelanggan', shortLabel: '1. Pelanggan' },
  { id: 'cart', label: 'Layanan', shortLabel: '2. Layanan' },
  { id: 'payment', label: 'Pembayaran', shortLabel: '3. Bayar' },
  { id: 'items', label: 'Item & Foto', shortLabel: '4. Item' },
]

export type PosItemEvidence = {
  localId: string
  masterItemId: string | null
  name: string
  quantity: number
  note: string
  photoFile: File | null
  photoPreviewUrl: string | null
  photoSizeBytes: number | null
}

export type PosCartLine = {
  localId: string
  service: ServiceDTO
  quantity: number
  fragranceId: string | null
  items: PosItemEvidence[]
}

export type PosVoucherState = {
  code: string
  discountAmount: number
  message: string
}

export type PosPaymentMethodOption = {
  id: string
  name: string
  channel: PaymentMethodDTO
  accountNumber: string | null
  accountHolder: string | null
  isActive: boolean
}

export type PosPaymentDraft = {
  timing: PaymentTimingDTO
  channel: PaymentMethodDTO
  paymentMethodId: string | null
  downPaymentAmount: number
  cashTendered: number
  referenceCode: string
}

export type PosOutletPricing = {
  id: string
  code: string
  name: string
  address: string | null
  phone: string | null
  isActive: boolean
  taxRateBps: number
  serviceFee: number
}

export type PosEstimate = {
  subtotal: number
  discountAmount: number
  taxAmount: number
  serviceFee: number
  totalAmount: number
  maxEstimatedHours: number
  paidAmount: number
  remainingAmount: number
}

export type PosCreatedOrderLineItem = {
  id: string
  orderLineId: string | null
  masterItemId: string | null
  name: string
  quantity: number
  note: string | null
  photoObjectKey: string | null
  hasPhoto: boolean
}

export type PosCreatedOrderLine = {
  id: string
  serviceId: string
  serviceName: string
  serviceUnit: string
  fragranceId: string | null
  fragranceName: string | null
  quantity: number
  unitPrice: number
  subtotal: number
  items: PosCreatedOrderLineItem[]
}

export type PosCreatedOrderPayment = {
  id: string
  paymentMethodId: string | null
  channel: PaymentMethodDTO
  method: PaymentMethodDTO
  amount: number
  referenceCode: string | null
  paidAt: string
  note: string | null
}

export type PosCreatedOrder = {
  id: string
  organizationId: string
  outletId: string
  outletCode: string | null
  outletName: string | null
  outletAddress: string | null
  outletPhone: string | null
  customerId: string
  customerName: string
  customerWhatsapp: string | null
  customerAddress: string | null
  orderNumber: string
  code: string
  qrToken: string
  orderDate: string
  estimatedReadyAt: string | null
  status: string
  paymentTiming: PaymentTimingDTO
  paymentStatus: 'unpaid' | 'partial' | 'paid'
  voucherCode: string | null
  subtotal: number
  discountAmount: number
  taxAmount: number
  serviceFee: number
  totalAmount: number
  paidAmount: number
  storageRack: string | null
  needsPickup: boolean
  needsDelivery: boolean
  note: string | null
  createdAt: string
  lines: PosCreatedOrderLine[]
  payments: PosCreatedOrderPayment[]
}

export type PosDraftState = {
  customer: CustomerDTO | null
  lines: PosCartLine[]
  voucher: PosVoucherState | null
  needsPickup: boolean
  needsDelivery: boolean
  note: string
  payment: PosPaymentDraft
}

/** Client-side mirror of server-authoritative order pricing (`apps/api/src/repositories/orders/pricing.ts`). */
export function computePosEstimate({
  lines,
  discountAmount,
  taxRateBps,
  serviceFee,
  payment,
}: {
  lines: readonly PosCartLine[]
  discountAmount: number
  taxRateBps: number
  serviceFee: number
  payment: PosPaymentDraft
}): PosEstimate {
  let subtotal = 0
  let maxEstimatedHours = 0

  for (const line of lines) {
    const unitPrice = Math.max(0, Math.round(line.service.price))
    const lineSubtotal = Math.max(0, Math.round(line.quantity * unitPrice))
    subtotal += lineSubtotal
    if (line.service.estimatedHours > maxEstimatedHours) {
      maxEstimatedHours = line.service.estimatedHours
    }
  }

  const clampedDiscount = Math.max(0, Math.min(Math.round(discountAmount), subtotal))
  const taxableBase = Math.max(0, subtotal - clampedDiscount)
  const clampedBps = Math.max(0, Math.min(10_000, Math.round(taxRateBps)))
  const taxAmount = Math.round((taxableBase * clampedBps) / 10_000)
  const appliedServiceFee = lines.length > 0 ? Math.max(0, Math.round(serviceFee)) : 0
  const totalAmount = Math.max(0, taxableBase + taxAmount + appliedServiceFee)

  let paidAmount = 0
  if (payment.timing === 'full_now') {
    paidAmount = totalAmount
  } else if (payment.timing === 'down_payment') {
    paidAmount = Math.max(0, Math.min(Math.round(payment.downPaymentAmount), totalAmount))
  }

  return {
    subtotal,
    discountAmount: clampedDiscount,
    taxAmount,
    serviceFee: appliedServiceFee,
    totalAmount,
    maxEstimatedHours,
    paidAmount,
    remainingAmount: Math.max(0, totalAmount - paidAmount),
  }
}

export function formatPosQuantity(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '')
}

export function formatJakartaDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '-'
  const date = iso instanceof Date ? iso : new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
