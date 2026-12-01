import { RepositoryError } from '../../http/errors'
import type { PaymentStatusRow, PaymentTimingRow } from './row-types'

export type PricedLineInput = {
  serviceId: string
  serviceName: string
  unitPrice: number
  quantity: number
  estimatedHours: number
}

export type PricedLineResult = {
  serviceId: string
  unitPrice: number
  quantity: number
  subtotal: number
}

export type VoucherPricingRule = {
  id: string
  code: string
  discountType: string
  value: number
  minSubtotal: number
  maxDiscount: number | null
  usageLimit: number | null
  usedCount: number
  validFrom: Date | null
  validUntil: Date | null
  isActive: boolean
}

export type ComputeOrderTotalsInput = {
  lines: PricedLineInput[]
  voucher?: VoucherPricingRule | null
  taxRateBps: number
  serviceFee: number
  now?: Date
}

export type ComputedOrderTotals = {
  lines: PricedLineResult[]
  subtotal: number
  discountAmount: number
  taxAmount: number
  serviceFee: number
  totalAmount: number
  maxEstimatedHours: number
}

/** Validates voucher eligibility and computes authoritative server-side discount amount in IDR. */
export function computeVoucherDiscount({
  voucher,
  subtotal,
  now = new Date(),
}: {
  voucher: VoucherPricingRule
  subtotal: number
  now?: Date
}): number {
  if (!voucher.isActive) {
    throw new RepositoryError('conflict', 'Voucher tidak aktif')
  }
  if (voucher.validFrom && now.getTime() < voucher.validFrom.getTime()) {
    throw new RepositoryError('conflict', 'Voucher belum berlaku')
  }
  if (voucher.validUntil && now.getTime() > voucher.validUntil.getTime()) {
    throw new RepositoryError('conflict', 'Voucher sudah kedaluwarsa')
  }
  if (subtotal < voucher.minSubtotal) {
    throw new RepositoryError(
      'conflict',
      `Subtotal belum memenuhi minimal transaksi voucher (Rp ${voucher.minSubtotal})`,
    )
  }
  if (voucher.usageLimit !== null && voucher.usedCount >= voucher.usageLimit) {
    throw new RepositoryError('conflict', 'Kuota penggunaan voucher sudah habis')
  }

  let rawDiscount = 0
  if (voucher.discountType === 'percent') {
    rawDiscount = Math.round((subtotal * voucher.value) / 100)
    if (voucher.maxDiscount !== null) {
      rawDiscount = Math.min(rawDiscount, voucher.maxDiscount)
    }
  } else {
    rawDiscount = voucher.value
  }

  return Math.max(0, Math.min(rawDiscount, subtotal))
}

/** Computes server-authoritative order line subtotals, voucher discount, tax, service fee, and total. */
export function computeOrderTotals(input: ComputeOrderTotalsInput): ComputedOrderTotals {
  const now = input.now ?? new Date()
  let subtotal = 0
  let maxEstimatedHours = 0

  const lines: PricedLineResult[] = input.lines.map((line) => {
    const unitPrice = Math.max(0, Math.round(line.unitPrice))
    const lineSubtotal = Math.max(0, Math.round(line.quantity * unitPrice))
    subtotal += lineSubtotal
    if (line.estimatedHours > maxEstimatedHours) {
      maxEstimatedHours = line.estimatedHours
    }
    return {
      serviceId: line.serviceId,
      unitPrice,
      quantity: line.quantity,
      subtotal: lineSubtotal,
    }
  })

  const discountAmount = input.voucher
    ? computeVoucherDiscount({ voucher: input.voucher, subtotal, now })
    : 0

  const taxableBase = Math.max(0, subtotal - discountAmount)
  const clampedBps = Math.max(0, Math.min(10_000, Math.round(input.taxRateBps)))
  const taxAmount = Math.round((taxableBase * clampedBps) / 10_000)
  const serviceFee = Math.max(0, Math.round(input.serviceFee))
  const totalAmount = Math.max(0, taxableBase + taxAmount + serviceFee)

  return {
    lines,
    subtotal,
    discountAmount,
    taxAmount,
    serviceFee,
    totalAmount,
    maxEstimatedHours,
  }
}

/** Computes payment status from paidAmount vs totalAmount. */
export function derivePaymentStatus({
  totalAmount,
  paidAmount,
}: {
  totalAmount: number
  paidAmount: number
}): PaymentStatusRow {
  if (totalAmount <= 0 || paidAmount >= totalAmount) return 'paid'
  if (paidAmount > 0) return 'partial'
  return 'unpaid'
}

/** Validates initial payment totals against the chosen payment timing. */
export function validateInitialPayments({
  paymentTiming,
  totalAmount,
  paidAmount,
}: {
  paymentTiming: PaymentTimingRow
  totalAmount: number
  paidAmount: number
}): void {
  if (paymentTiming === 'full_now' && totalAmount > 0 && paidAmount < totalAmount) {
    throw new RepositoryError(
      'conflict',
      'Pembayaran lunas (full_now) harus minimal sebesar total tagihan',
    )
  }
  if (paymentTiming === 'down_payment' && totalAmount > 0 && paidAmount <= 0) {
    throw new RepositoryError('conflict', 'Pembayaran DP harus lebih dari 0')
  }
}

/** Formats a Date as `YYYYMMDD` in Asia/Jakarta timezone (UTC+7). */
export function formatJakartaDateStamp(date: Date = new Date()): string {
  const jakartaMs = date.getTime() + 7 * 60 * 60 * 1000
  const jakarta = new Date(jakartaMs)
  const year = jakarta.getUTCFullYear()
  const month = String(jakarta.getUTCMonth() + 1).padStart(2, '0')
  const day = String(jakarta.getUTCDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

/** Formats the canonical order number `BW-{OUTLET_CODE}-{YYYYMMDD}-{SEQ}`. */
export function formatOrderNumber({
  outletCode,
  date = new Date(),
  sequence,
}: {
  outletCode: string
  date?: Date
  sequence: number
}): string {
  const normalizedCode = outletCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  const codeSegment = normalizedCode.length > 0 ? normalizedCode : 'OUTLET'
  const dateSegment = formatJakartaDateStamp(date)
  const seqSegment = String(Math.max(1, Math.floor(sequence))).padStart(4, '0')
  return `BW-${codeSegment}-${dateSegment}-${seqSegment}`
}

/** Generates a URL-safe random QR token for order tracking/scanning. */
export function generateQrToken(): string {
  return crypto.randomUUID().replace(/-/g, '')
}
