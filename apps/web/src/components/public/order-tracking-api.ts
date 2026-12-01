import { z } from 'zod/v4-mini'
import { getApiBaseUrl } from '@/lib/api'
import { apiCall } from '@/services/http'

export const PublicTrackingStepDTOSchema = z.object({
  stepKey: z.string(),
  isDone: z.boolean(),
  completedAt: z.nullable(z.string()),
})

export const PublicTrackingDTOSchema = z.object({
  orderNumber: z.string(),
  outletName: z.string(),
  status: z.string(),
  paymentStatus: z.string(),
  estimatedReadyAt: z.nullable(z.string()),
  serviceNameList: z.array(z.string()),
  stepList: z.array(PublicTrackingStepDTOSchema),
})

export type PublicTrackingStepDTO = z.infer<typeof PublicTrackingStepDTOSchema>
export type PublicTrackingDTO = z.infer<typeof PublicTrackingDTOSchema>

export type TrackingBadgeTone = 'income' | 'due' | 'capital' | 'expense' | 'muted'

export const ORDER_STATUS_META: Record<string, { label: string; tone: TrackingBadgeTone }> = {
  received: { label: 'Diterima', tone: 'capital' },
  in_production: { label: 'Sedang diproses', tone: 'due' },
  ready: { label: 'Siap diambil / diantar', tone: 'income' },
  ready_for_pickup: { label: 'Siap diambil', tone: 'income' },
  ready_for_delivery: { label: 'Siap diantar', tone: 'income' },
  out_for_delivery: { label: 'Sedang diantar', tone: 'capital' },
  completed: { label: 'Selesai', tone: 'income' },
  cancelled: { label: 'Dibatalkan', tone: 'expense' },
}

export const PAYMENT_STATUS_META: Record<
  string,
  { status: 'paid' | 'partial' | 'unpaid'; label: string }
> = {
  paid: { status: 'paid', label: 'Lunas' },
  partial: { status: 'partial', label: 'DP / Sebagian' },
  down_payment: { status: 'partial', label: 'DP / Sebagian' },
  unpaid: { status: 'unpaid', label: 'Belum lunas' },
}

export const PRODUCTION_STEP_LABELS: Record<string, string> = {
  label: 'Pelabelan item',
  sortir: 'Sortir cucian',
  cleaning: 'Pembersihan awal',
  spotting: 'Penghilang noda',
  detailing: 'Perawatan detail',
  cuci: 'Pencucian',
  kering: 'Pengeringan',
  setrika: 'Penyetrikaan',
  lipat: 'Pelipatan',
  pengemasan: 'Pengemasan',
  rak_penyimpanan: 'Siap di rak penyimpanan',
}

export function getOrderStatusMeta(status: string): { label: string; tone: TrackingBadgeTone } {
  return ORDER_STATUS_META[status.trim().toLowerCase()] ?? { label: status, tone: 'muted' }
}

export function getPaymentStatusMeta(paymentStatus: string): {
  status: 'paid' | 'partial' | 'unpaid'
  label: string
} {
  return (
    PAYMENT_STATUS_META[paymentStatus.trim().toLowerCase()] ?? {
      status: 'unpaid',
      label: 'Belum lunas',
    }
  )
}

export function getProductionStepLabel(stepKey: string): string {
  const normalized = stepKey.trim().toLowerCase()
  if (PRODUCTION_STEP_LABELS[normalized]) {
    return PRODUCTION_STEP_LABELS[normalized]
  }
  return normalized
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

/**
 * Formats an ISO timestamp into short Indonesian date and time in Asia/Jakarta.
 */
export function formatTrackingDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date)
}

/**
 * Extracts a clean order number from either a raw code or a scanned `/track/<orderNumber>` URL.
 */
export function extractOrderNumber(rawValue: string): string | null {
  const trimmed = rawValue.trim()
  if (!trimmed) return null

  let candidate = trimmed
  const trackMatch = /\/track\/([^/?#]+)/i.exec(trimmed)
  if (trackMatch?.[1]) {
    try {
      candidate = decodeURIComponent(trackMatch[1]).trim()
    } catch {
      candidate = trackMatch[1].trim()
    }
  } else if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed)
      const segments = url.pathname.split('/').filter(Boolean)
      const last = segments[segments.length - 1]
      if (last) candidate = decodeURIComponent(last).trim()
    } catch {
      return null
    }
  }

  if (candidate.length === 0 || candidate.length > 64) {
    return null
  }
  return candidate
}

/**
 * Fetches safe public order tracking details from `GET /public/track/:orderNumber`.
 */
export async function fetchPublicTracking(orderNumber: string): Promise<PublicTrackingDTO> {
  const cleanOrderNumber = orderNumber.trim()
  return await apiCall({
    url: `${getApiBaseUrl()}/public/track/${encodeURIComponent(cleanOrderNumber)}`,
    schema: PublicTrackingDTOSchema,
    init: { method: 'GET' },
    fallbackErrorMessage: 'Tidak dapat memuat status pesanan.',
  })
}
