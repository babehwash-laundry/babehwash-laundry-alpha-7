import type { OrderSummaryDTO } from '@babehwash-laundry-alpha-7/shared/laundry'

export type DashboardPeriodKey = 'today' | '7d' | '30d' | 'all'

export type OrderSummaryMetrics = {
  totalOrders: number
  totalRevenue: number
  paidRevenue: number
  unpaidAmount: number
  statusCounts: Record<string, number>
  paymentStatusCounts: Record<string, number>
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const

const jakartaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Returns YYYY-MM-DD in Asia/Jakarta for `date` (defaults to now). */
export function toJakartaIsoDate(date: Date = new Date()): string {
  const parts = jakartaDateFormatter.formatToParts(date)
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

export function jakartaDaysAgoIso(days: number): string {
  const target = new Date(Date.now() - days * 86_400_000)
  return toJakartaIsoDate(target)
}

export function resolvePeriodRange(period: DashboardPeriodKey): { from?: string; to?: string } {
  const today = toJakartaIsoDate()
  if (period === 'today') return { from: today, to: today }
  if (period === '7d') return { from: jakartaDaysAgoIso(6), to: today }
  if (period === '30d') return { from: jakartaDaysAgoIso(29), to: today }
  return {}
}

export function formatDayMonthLabel(isoDate: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!parts) return isoDate
  const monthIdx = Number(parts[2]) - 1
  const day = Number(parts[3])
  const monthName = SHORT_MONTHS[monthIdx]
  if (!monthName || Number.isNaN(day)) return isoDate
  return `${day} ${monthName}`
}

function asNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

function asNumberRecord(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object') return {}
  const out: Record<string, number> = {}
  for (const [key, entry] of Object.entries(value)) {
    out[key] = asNumber(entry)
  }
  return out
}

export function parseOrderSummaryMetrics(
  raw: Record<string, unknown> | undefined,
): OrderSummaryMetrics {
  return {
    totalOrders: asNumber(raw?.totalOrders),
    totalRevenue: asNumber(raw?.totalRevenue),
    paidRevenue: asNumber(raw?.paidRevenue),
    unpaidAmount: asNumber(raw?.unpaidAmount),
    statusCounts: asNumberRecord(raw?.statusCounts),
    paymentStatusCounts: asNumberRecord(raw?.paymentStatusCounts),
  }
}

export type DailyChartPoint = {
  dateKey: string
  label: string
  revenue: number
  orderCount: number
}

/**
 * Aggregates real orders into daily buckets in Asia/Jakarta time.
 * For bounded periods (`today`, `7d`, `30d`), generates the exact calendar buckets with zero defaults.
 */
export function buildDailyChartSeries(
  orders: readonly OrderSummaryDTO[],
  period: DashboardPeriodKey,
): DailyChartPoint[] {
  const bucketMap = new Map<string, { revenue: number; orderCount: number }>()

  for (const order of orders) {
    if (order.status === 'cancelled') continue
    const parsed = new Date(order.createdAt)
    if (Number.isNaN(parsed.getTime())) continue
    const key = toJakartaIsoDate(parsed)
    const current = bucketMap.get(key) ?? { revenue: 0, orderCount: 0 }
    current.revenue += order.total
    current.orderCount += 1
    bucketMap.set(key, current)
  }

  if (period === 'all') {
    return Array.from(bucketMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([dateKey, stats]) => ({
        dateKey,
        label: formatDayMonthLabel(dateKey),
        revenue: stats.revenue,
        orderCount: stats.orderCount,
      }))
  }

  const totalDays = period === 'today' ? 1 : period === '7d' ? 7 : 14
  const points: DailyChartPoint[] = []
  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
    const dateKey = jakartaDaysAgoIso(offset)
    const stats = bucketMap.get(dateKey) ?? { revenue: 0, orderCount: 0 }
    points.push({
      dateKey,
      label: formatDayMonthLabel(dateKey),
      revenue: stats.revenue,
      orderCount: stats.orderCount,
    })
  }
  return points
}
