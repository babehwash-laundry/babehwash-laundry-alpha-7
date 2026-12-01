import type { CourierTaskDTO } from '@babehwash-laundry-alpha-7/shared/laundry'

export type ExtendedCourierTaskStatus = CourierTaskDTO['status'] | 'assigned' | 'cancelled'

export type CourierTaskItem = {
  id: string
  orderId: string
  outletId: string
  taskType: 'pickup' | 'delivery'
  status: ExtendedCourierTaskStatus
  courierUserId: string | null
  address: string | null
  note: string | null
  hasProof: boolean
  scheduledAt: string | null
  completedAt: string | null
  createdAt: string
}

export type CourierOrderMeta = {
  id: string
  code: string
  customerName: string
  customerWhatsapp: string | null
  status: string
  paymentStatus: string
  total: number
  createdAt: string
}

export type CourierFilterKey = 'all' | 'pickup' | 'delivery' | 'done'

const VALID_TASK_TYPES = new Set(['pickup', 'delivery'])
const VALID_TASK_STATUSES = new Set([
  'pending',
  'assigned',
  'on_the_way',
  'done',
  'failed',
  'cancelled',
])

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

/** Parses unknown API task records into strongly-typed `CourierTaskItem` entries. */
export function parseCourierTasks(items: readonly Record<string, unknown>[]): CourierTaskItem[] {
  const result: CourierTaskItem[] = []
  for (const raw of items) {
    const id = asString(raw.id)
    const orderId = asString(raw.orderId)
    const outletId = asString(raw.outletId) ?? ''
    const rawType = asString(raw.taskType ?? raw.type)
    const rawStatus = asString(raw.status)
    if (!id || !orderId || !rawType || !rawStatus) continue
    if (!VALID_TASK_TYPES.has(rawType) || !VALID_TASK_STATUSES.has(rawStatus)) continue

    result.push({
      id,
      orderId,
      outletId,
      taskType: rawType as 'pickup' | 'delivery',
      status: rawStatus as ExtendedCourierTaskStatus,
      courierUserId: asString(raw.courierUserId ?? raw.courierId),
      address: asString(raw.address),
      note: asString(raw.note),
      hasProof: Boolean(raw.hasProof),
      scheduledAt: asString(raw.scheduledAt),
      completedAt: asString(raw.completedAt),
      createdAt: asString(raw.createdAt) ?? new Date().toISOString(),
    })
  }
  return result
}

/** Normalizes an Indonesian phone number to `628...` digits for WhatsApp/tel links. */
export function normalizeIndonesianPhoneDigits(raw: string | null | undefined): string | null {
  if (!raw) return null
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 8) return null
  if (digits.startsWith('62')) return digits
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  if (digits.startsWith('8')) return `62${digits}`
  return digits
}

export function buildWhatsappHref(
  phone: string | null | undefined,
  message?: string,
): string | null {
  const normalized = normalizeIndonesianPhoneDigits(phone)
  if (!normalized) return null
  const textParam = message ? `?text=${encodeURIComponent(message)}` : ''
  return `https://wa.me/${normalized}${textParam}`
}

export function buildTelHref(phone: string | null | undefined): string | null {
  const normalized = normalizeIndonesianPhoneDigits(phone)
  if (!normalized) return null
  return `tel:+${normalized}`
}

export const COURIER_STATUS_META: Record<
  ExtendedCourierTaskStatus,
  { label: string; variant: 'muted' | 'capital' | 'due' | 'income' | 'expense' }
> = {
  pending: { label: 'Menunggu', variant: 'muted' },
  assigned: { label: 'Siap jalan', variant: 'capital' },
  on_the_way: { label: 'Dalam perjalanan', variant: 'due' },
  done: { label: 'Selesai', variant: 'income' },
  failed: { label: 'Gagal', variant: 'expense' },
  cancelled: { label: 'Dibatalkan', variant: 'muted' },
}

export const COURIER_TYPE_META: Record<
  'pickup' | 'delivery',
  { label: string; actionStart: string; variant: 'capital' | 'income' }
> = {
  pickup: { label: 'Jemput', actionStart: 'Mulai Jemput', variant: 'capital' },
  delivery: { label: 'Antar', actionStart: 'Mulai Antar', variant: 'income' },
}

export function formatJakartaDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
