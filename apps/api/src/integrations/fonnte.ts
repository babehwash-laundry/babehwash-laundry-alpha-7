const DEFAULT_FONNTE_ENDPOINT = 'https://api.fonnte.com/send'
const DEFAULT_COUNTRY_CODE = '62'
const DEFAULT_TIMEOUT_MS = 10_000

export type OrderReceiptItemInput = {
  serviceName: string
  quantity: number
  unit?: string | null
  subtotal: number
  fragranceName?: string | null
  notes?: string | null
}

export type OrderReceiptPaymentStatus =
  'unpaid' | 'partial' | 'paid' | 'down_payment' | (string & {})

export type FormatOrderReceiptInput = {
  outletName: string
  outletAddress?: string | null
  outletPhone?: string | null
  orderNumber: string
  customerName: string
  items: OrderReceiptItemInput[]
  subtotalAmount?: number
  discountAmount?: number
  taxAmount?: number
  totalAmount: number
  paidAmount?: number
  paymentStatus: OrderReceiptPaymentStatus
  estimatedDoneAt?: string | Date | null
  publicAppUrl?: string | null
  trackingUrl?: string | null
}

export type FonnteSendErrorCode =
  | 'missing_token'
  | 'invalid_target'
  | 'empty_message'
  | 'invalid_token'
  | 'api_error'
  | 'timeout'
  | 'network_error'
  | 'invalid_response'

export type SendFonnteMessageInput = {
  token?: string | null
  fallbackToken?: string | null
  target: string
  message: string
  countryCode?: string
  timeoutMs?: number
  endpoint?: string
  fetchImpl?: typeof fetch
}

export type FonnteSendResult =
  | {
      ok: true
      target: string
      statusCode: number
      messageId: string | null
      detail: string | null
      raw: unknown
    }
  | {
      ok: false
      target: string | null
      statusCode: number | null
      errorCode: FonnteSendErrorCode
      errorMessage: string
      raw?: unknown
    }

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: 'Lunas',
  partial: 'DP / Sebagian',
  down_payment: 'DP / Sebagian',
  unpaid: 'Belum Lunas',
}

function formatIdr(amount: number): string {
  const rounded = Number.isFinite(amount) ? Math.round(amount) : 0
  return `Rp ${new Intl.NumberFormat('id-ID').format(rounded)}`
}

function formatQuantity(quantity: number): string {
  if (!Number.isFinite(quantity)) return '0'
  return Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(2).replace(/\.?0+$/, '')
}

function formatEstimatedDate(value: string | Date | null | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date)
}

/**
 * Resolves the active Fonnte API token, preferring a per-outlet override over the global Worker binding.
 */
export function resolveFonnteToken(
  outletToken?: string | null,
  fallbackEnvToken?: string | null,
): string | null {
  const trimmedOutlet = outletToken?.trim()
  if (trimmedOutlet && trimmedOutlet.length > 0) return trimmedOutlet
  const trimmedFallback = fallbackEnvToken?.trim()
  if (trimmedFallback && trimmedFallback.length > 0) return trimmedFallback
  return null
}

/**
 * Normalizes an Indonesian phone number into Fonnte's `628...` format.
 * Returns `null` if the input does not look like a valid phone number.
 */
export function normalizeIndonesianPhone(rawPhone: string): string | null {
  const cleaned = rawPhone.trim().replace(/[\s\-().]/g, '')
  if (cleaned.length === 0) return null

  const withoutPlus = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned
  if (!/^\d+$/.test(withoutPlus)) return null

  let normalized: string
  if (withoutPlus.startsWith('620')) {
    normalized = `62${withoutPlus.slice(3)}`
  } else if (withoutPlus.startsWith('62')) {
    normalized = withoutPlus
  } else if (withoutPlus.startsWith('0')) {
    normalized = `62${withoutPlus.slice(1)}`
  } else if (withoutPlus.startsWith('8')) {
    normalized = `62${withoutPlus}`
  } else {
    return null
  }

  if (normalized.length < 10 || normalized.length > 15) {
    return null
  }
  return normalized
}

/**
 * Builds a tracking URL `/track/<orderNumber>`, prepending `publicAppUrl` when provided.
 */
export function buildOrderTrackingLink(orderNumber: string, publicAppUrl?: string | null): string {
  const path = `/track/${encodeURIComponent(orderNumber.trim())}`
  const baseUrl = publicAppUrl?.trim().replace(/\/+$/, '')
  return baseUrl && baseUrl.length > 0 ? `${baseUrl}${path}` : path
}

/**
 * Formats an Indonesian WhatsApp receipt message for a laundry order.
 */
export function formatOrderReceiptMessage(input: FormatOrderReceiptInput): string {
  const trackingLink =
    input.trackingUrl?.trim() || buildOrderTrackingLink(input.orderNumber, input.publicAppUrl)
  const paymentLabel =
    PAYMENT_STATUS_LABELS[input.paymentStatus.trim().toLowerCase()] ?? input.paymentStatus
  const estimatedText = formatEstimatedDate(input.estimatedDoneAt)

  const lines: string[] = [`*${input.outletName.trim()}*`]
  if (input.outletAddress?.trim()) {
    lines.push(input.outletAddress.trim())
  }
  if (input.outletPhone?.trim()) {
    lines.push(`Telp/WA: ${input.outletPhone.trim()}`)
  }

  lines.push('', '*Struk Order Laundry*')
  lines.push(`No. Order: *${input.orderNumber.trim()}*`)
  lines.push(`Pelanggan: ${input.customerName.trim()}`)
  if (estimatedText) {
    lines.push(`Estimasi Selesai: ${estimatedText}`)
  }

  lines.push('', '*Rincian Layanan:*')
  if (input.items.length === 0) {
    lines.push('- (Tidak ada item)')
  } else {
    for (const item of input.items) {
      const unitLabel = item.unit?.trim() || 'pcs'
      const qtyText = `${formatQuantity(item.quantity)} ${unitLabel}`
      const fragranceSuffix = item.fragranceName?.trim()
        ? ` [Parfum: ${item.fragranceName.trim()}]`
        : ''
      lines.push(
        `- ${item.serviceName.trim()} (${qtyText})${fragranceSuffix} — ${formatIdr(item.subtotal)}`,
      )
      if (item.notes?.trim()) {
        lines.push(`  Catatan: ${item.notes.trim()}`)
      }
    }
  }

  lines.push('')
  if (
    input.subtotalAmount !== undefined &&
    ((input.discountAmount ?? 0) > 0 || (input.taxAmount ?? 0) > 0)
  ) {
    lines.push(`Subtotal: ${formatIdr(input.subtotalAmount)}`)
  }
  if ((input.discountAmount ?? 0) > 0) {
    lines.push(`Diskon: -${formatIdr(input.discountAmount ?? 0)}`)
  }
  if ((input.taxAmount ?? 0) > 0) {
    lines.push(`Biaya/Pajak: ${formatIdr(input.taxAmount ?? 0)}`)
  }
  lines.push(`*Total: ${formatIdr(input.totalAmount)}*`)

  if (
    input.paidAmount !== undefined &&
    input.paidAmount > 0 &&
    input.paidAmount < input.totalAmount
  ) {
    lines.push(`Dibayar: ${formatIdr(input.paidAmount)}`)
    lines.push(`Sisa Tagihan: ${formatIdr(input.totalAmount - input.paidAmount)}`)
  }

  lines.push(`Status Pembayaran: *${paymentLabel}*`)
  lines.push('', `Cek status cucian Anda di: ${trackingLink}`)
  lines.push(`Terima kasih telah menggunakan layanan ${input.outletName.trim()}.`)

  return lines.join('\n')
}

function isTokenRejection(statusCode: number, reason: string): boolean {
  if (statusCode === 401 || statusCode === 403) return true
  const lowered = reason.toLowerCase()
  return (
    lowered.includes('invalid token') ||
    lowered.includes('token') ||
    lowered.includes('unauthorized')
  )
}

function extractMessageId(raw: Record<string, unknown>): string | null {
  if (typeof raw.id === 'string' && raw.id.trim().length > 0) return raw.id.trim()
  if (Array.isArray(raw.id) && typeof raw.id[0] === 'string' && raw.id[0].trim().length > 0) {
    return raw.id[0].trim()
  }
  return null
}

function extractDetailMessage(raw: Record<string, unknown>, fallback: string): string {
  for (const key of ['reason', 'detail', 'message'] as const) {
    const val = raw[key]
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim()
    }
  }
  return fallback
}

/**
 * Sends a WhatsApp message via the Fonnte API with Indonesian phone normalization and timeout handling.
 */
export async function sendFonnteMessage(input: SendFonnteMessageInput): Promise<FonnteSendResult> {
  const token = resolveFonnteToken(input.token, input.fallbackToken)
  if (!token) {
    return {
      ok: false,
      target: null,
      statusCode: null,
      errorCode: 'missing_token',
      errorMessage: 'Token Fonnte belum dikonfigurasi',
    }
  }

  const normalizedTarget = normalizeIndonesianPhone(input.target)
  if (!normalizedTarget) {
    return {
      ok: false,
      target: null,
      statusCode: null,
      errorCode: 'invalid_target',
      errorMessage: 'Nomor WhatsApp tujuan tidak valid',
    }
  }

  const message = input.message.trim()
  if (message.length === 0) {
    return {
      ok: false,
      target: normalizedTarget,
      statusCode: null,
      errorCode: 'empty_message',
      errorMessage: 'Pesan WhatsApp tidak boleh kosong',
    }
  }

  const fetchImpl = input.fetchImpl ?? fetch
  const endpoint = input.endpoint ?? DEFAULT_FONNTE_ENDPOINT
  const countryCode = input.countryCode ?? DEFAULT_COUNTRY_CODE
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS

  const controller = new AbortController()
  const timeoutId = setTimeout(() => {
    controller.abort(new Error(`Fonnte request timed out after ${timeoutMs}ms`))
  }, timeoutMs)

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        target: normalizedTarget,
        message,
        countryCode,
      }),
      signal: controller.signal,
    })

    const rawText = await response.text()
    let parsed: unknown = null
    if (rawText.trim().length > 0) {
      try {
        parsed = JSON.parse(rawText) as unknown
      } catch {
        return {
          ok: false,
          target: normalizedTarget,
          statusCode: response.status,
          errorCode: response.ok ? 'invalid_response' : 'api_error',
          errorMessage: response.ok
            ? 'Respons Fonnte bukan JSON yang valid'
            : `Fonnte API error (${response.status}): ${rawText.slice(0, 200)}`,
          raw: rawText,
        }
      }
    }

    const record =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null

    if (!response.ok || !record || record.status === false) {
      const fallbackError = response.ok
        ? 'Fonnte menolak pengiriman pesan'
        : `Fonnte API error (${response.status})`
      const errorMessage = record ? extractDetailMessage(record, fallbackError) : fallbackError
      return {
        ok: false,
        target: normalizedTarget,
        statusCode: response.status,
        errorCode: isTokenRejection(response.status, errorMessage) ? 'invalid_token' : 'api_error',
        errorMessage,
        raw: parsed ?? rawText,
      }
    }

    if (record.status !== true) {
      return {
        ok: false,
        target: normalizedTarget,
        statusCode: response.status,
        errorCode: 'invalid_response',
        errorMessage: 'Respons Fonnte tidak menyertakan status keberhasilan',
        raw: parsed,
      }
    }

    return {
      ok: true,
      target: normalizedTarget,
      statusCode: response.status,
      messageId: extractMessageId(record),
      detail: typeof record.detail === 'string' ? record.detail : null,
      raw: parsed,
    }
  } catch (error) {
    const isAbort =
      controller.signal.aborted ||
      (error instanceof Error &&
        (error.name === 'AbortError' || error.message.includes('timed out')))
    if (isAbort) {
      return {
        ok: false,
        target: normalizedTarget,
        statusCode: null,
        errorCode: 'timeout',
        errorMessage: `Koneksi ke Fonnte timeout setelah ${timeoutMs}ms`,
      }
    }

    return {
      ok: false,
      target: normalizedTarget,
      statusCode: null,
      errorCode: 'network_error',
      errorMessage: error instanceof Error ? error.message : 'Gagal terhubung ke server Fonnte',
    }
  } finally {
    clearTimeout(timeoutId)
  }
}
