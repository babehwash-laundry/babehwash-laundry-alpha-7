import { encodeQrMatrix } from '@/components/pos/qr-code'
import { formatCurrency } from '@/lib/format'
import type { ThermalPrintPayload } from '@/lib/thermal-print'

export type InvoicePdfPayload = ThermalPrintPayload

const PAGE_WIDTH = 595.28 // A4 width in pt
const PAGE_HEIGHT = 841.89 // A4 height in pt
const MARGIN_X = 42

function asciiSafe(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
}

function pdfEscape(value: string): string {
  return asciiSafe(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function formatDateTimeLabel(iso: string | null | undefined): string {
  if (!iso) return '-'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '')
}

function paymentStatusLabel(status: InvoicePdfPayload['paymentStatus']): string {
  if (status === 'paid') return 'LUNAS'
  if (status === 'partial') return 'DP / SEBAGIAN'
  return 'BELUM BAYAR'
}

function paymentTimingLabel(timing: InvoicePdfPayload['paymentTiming']): string {
  if (timing === 'full_now') return 'Lunasi saat ini'
  if (timing === 'down_payment') return 'Down Payment'
  return 'Bayar saat ambil'
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = asciiSafe(text)
  if (!clean) return []
  const words = clean.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    if (!current) {
      current = word.slice(0, maxChars)
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`
    } else {
      lines.push(current)
      current = word.slice(0, maxChars)
    }
  }
  if (current) lines.push(current)
  return lines
}

/** Builds a valid single-page A4 PDF 1.4 invoice with vector QR code and zero external deps. */
export function buildInvoicePdfBytes(payload: InvoicePdfPayload): Uint8Array {
  const ops: string[] = []

  const drawText = (
    text: string,
    x: number,
    y: number,
    size = 10,
    font: 'F1' | 'F2' = 'F1',
    rgb: [number, number, number] = [0.055, 0.059, 0.047],
  ) => {
    ops.push(
      `BT /${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEscape(text)}) Tj ET`,
    )
  }

  const drawRightText = (
    text: string,
    rightX: number,
    y: number,
    size = 10,
    font: 'F1' | 'F2' = 'F1',
    rgb: [number, number, number] = [0.055, 0.059, 0.047],
  ) => {
    const approxWidth = asciiSafe(text).length * size * 0.52
    drawText(text, Math.max(MARGIN_X, rightX - approxWidth), y, size, font, rgb)
  }

  const drawLine = (x1: number, y1: number, x2: number, y2: number, width = 0.6) => {
    ops.push(
      `0.82 0.84 0.80 RG ${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
    )
  }

  const drawFilledRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number],
  ) => {
    ops.push(
      `${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`,
    )
  }

  let cursorY = PAGE_HEIGHT - 48
  const rightEdge = PAGE_WIDTH - MARGIN_X

  // Header band
  drawFilledRect(MARGIN_X, cursorY - 26, rightEdge - MARGIN_X, 56, [0.086, 0.2, 0])
  drawText(payload.outletName, MARGIN_X + 16, cursorY + 8, 16, 'F2', [1, 1, 1])
  const contactParts = [payload.outletAddress, payload.outletPhone].filter(Boolean).join(' | ')
  if (contactParts) {
    drawText(contactParts.slice(0, 70), MARGIN_X + 16, cursorY - 12, 9, 'F1', [0.83, 0.95, 0.75])
  }
  drawRightText('INVOICE', rightEdge - 16, cursorY + 6, 14, 'F2', [0.624, 0.91, 0.439])
  drawRightText(payload.orderNumber, rightEdge - 16, cursorY - 12, 9, 'F2', [1, 1, 1])

  cursorY -= 54

  // Order & Customer metadata columns
  drawText('Pelanggan', MARGIN_X, cursorY, 9, 'F2', [0.27, 0.28, 0.27])
  drawText('Detail Pesanan', 320, cursorY, 9, 'F2', [0.27, 0.28, 0.27])
  cursorY -= 16

  drawText(payload.customerName, MARGIN_X, cursorY, 11, 'F2')
  drawText(`No. Order: ${payload.orderNumber}`, 320, cursorY, 10, 'F2')
  cursorY -= 15

  if (payload.customerWhatsapp) {
    drawText(`WA: ${payload.customerWhatsapp}`, MARGIN_X, cursorY, 9.5, 'F1')
  }
  drawText(`Tanggal: ${formatDateTimeLabel(payload.orderDate)}`, 320, cursorY, 9.5, 'F1')
  cursorY -= 14

  if (payload.customerAddress) {
    drawText(payload.customerAddress.slice(0, 44), MARGIN_X, cursorY, 9, 'F1', [0.35, 0.36, 0.35])
  }
  drawText(
    `Est. Selesai: ${formatDateTimeLabel(payload.estimatedReadyAt)}`,
    320,
    cursorY,
    9.5,
    'F1',
  )
  cursorY -= 14

  const courierSummary = [
    payload.needsPickup ? 'Jemput Kurir' : '',
    payload.needsDelivery ? 'Antar Kurir' : '',
  ]
    .filter(Boolean)
    .join(' & ')
  if (courierSummary) {
    drawText(`Kurir: ${courierSummary}`, MARGIN_X, cursorY, 9, 'F1')
  }
  drawText(`Status Bayar: ${paymentStatusLabel(payload.paymentStatus)}`, 320, cursorY, 9.5, 'F2')

  cursorY -= 22
  drawLine(MARGIN_X, cursorY, rightEdge, cursorY, 0.8)
  cursorY -= 18

  // Table header
  drawFilledRect(MARGIN_X, cursorY - 6, rightEdge - MARGIN_X, 22, [0.95, 0.96, 0.94])
  drawText('Layanan', MARGIN_X + 8, cursorY + 1, 9.5, 'F2')
  drawText('Qty', 310, cursorY + 1, 9.5, 'F2')
  drawRightText('Harga', 440, cursorY + 1, 9.5, 'F2')
  drawRightText('Subtotal', rightEdge - 8, cursorY + 1, 9.5, 'F2')
  cursorY -= 24

  for (const line of payload.lines) {
    if (cursorY < 220) break
    drawText(line.serviceName.slice(0, 38), MARGIN_X + 8, cursorY, 10, 'F2')
    drawText(`${formatQty(line.quantity)} ${line.serviceUnit}`, 310, cursorY, 9.5, 'F1')
    drawRightText(formatCurrency(line.unitPrice), 440, cursorY, 9.5, 'F1')
    drawRightText(formatCurrency(line.subtotal), rightEdge - 8, cursorY, 10, 'F2')
    cursorY -= 14

    if (line.fragranceName) {
      drawText(
        `Parfum: ${line.fragranceName}`,
        MARGIN_X + 16,
        cursorY,
        8.5,
        'F1',
        [0.35, 0.36, 0.35],
      )
      cursorY -= 12
    }
    if (line.items && line.items.length > 0) {
      const itemSummary = line.items.map((i) => `${i.name} x${i.quantity}`).join(', ')
      for (const wrapped of wrapText(`Item: ${itemSummary}`, 54)) {
        drawText(wrapped, MARGIN_X + 16, cursorY, 8.5, 'F1', [0.35, 0.36, 0.35])
        cursorY -= 12
      }
    }
    drawLine(MARGIN_X, cursorY + 4, rightEdge, cursorY + 4, 0.4)
    cursorY -= 8
  }

  cursorY -= 6
  const summaryLeft = 325
  const remaining = Math.max(0, payload.totalAmount - payload.paidAmount)

  drawText('Subtotal', summaryLeft, cursorY, 10, 'F1')
  drawRightText(formatCurrency(payload.subtotal), rightEdge - 8, cursorY, 10, 'F1')
  cursorY -= 15

  if (payload.discountAmount > 0) {
    drawText('Diskon Voucher', summaryLeft, cursorY, 10, 'F1')
    drawRightText(`-${formatCurrency(payload.discountAmount)}`, rightEdge - 8, cursorY, 10, 'F1')
    cursorY -= 15
  }

  if (payload.taxAmount > 0) {
    drawText('Pajak', summaryLeft, cursorY, 10, 'F1')
    drawRightText(formatCurrency(payload.taxAmount), rightEdge - 8, cursorY, 10, 'F1')
    cursorY -= 15
  }

  if (payload.serviceFee > 0) {
    drawText('Biaya Layanan', summaryLeft, cursorY, 10, 'F1')
    drawRightText(formatCurrency(payload.serviceFee), rightEdge - 8, cursorY, 10, 'F1')
    cursorY -= 15
  }

  drawLine(summaryLeft, cursorY + 5, rightEdge, cursorY + 5, 0.8)
  cursorY -= 12
  drawText('Total Tagihan', summaryLeft, cursorY, 11.5, 'F2')
  drawRightText(formatCurrency(payload.totalAmount), rightEdge - 8, cursorY, 11.5, 'F2')
  cursorY -= 16

  drawText('Sudah Dibayar', summaryLeft, cursorY, 10, 'F1')
  drawRightText(formatCurrency(payload.paidAmount), rightEdge - 8, cursorY, 10, 'F1')
  cursorY -= 15

  drawText('Sisa Tagihan', summaryLeft, cursorY, 10, 'F2')
  drawRightText(formatCurrency(remaining), rightEdge - 8, cursorY, 10, 'F2')

  // Payment & Note on left side alongside QR
  const footerBlockTop = Math.min(cursorY - 24, 190)
  drawText(
    `Skema: ${paymentTimingLabel(payload.paymentTiming)}`,
    MARGIN_X,
    footerBlockTop + 14,
    9.5,
    'F1',
  )
  if (payload.paymentMethodLabel) {
    drawText(`Metode: ${payload.paymentMethodLabel}`, MARGIN_X, footerBlockTop, 9.5, 'F1')
  }
  if (payload.note) {
    const noteLines = wrapText(`Catatan: ${payload.note}`, 46)
    noteLines.slice(0, 3).forEach((line, idx) => {
      drawText(line, MARGIN_X, footerBlockTop - 16 - idx * 12, 9, 'F1', [0.35, 0.36, 0.35])
    })
  }

  // Vector QR code at bottom right
  const qrPayload = payload.trackingUrl ?? payload.qrValue
  const matrix = encodeQrMatrix(qrPayload)
  const qrModules = matrix.length
  const qrSizePt = 84
  const modSize = qrSizePt / qrModules
  const qrOriginX = rightEdge - qrSizePt
  const qrOriginY = 74

  for (let r = 0; r < qrModules; r += 1) {
    for (let c = 0; c < qrModules; c += 1) {
      if (!matrix[r]![c]) continue
      const x = qrOriginX + c * modSize
      const y = qrOriginY + (qrModules - 1 - r) * modSize
      drawFilledRect(x, y, modSize, modSize, [0.055, 0.059, 0.047])
    }
  }
  drawRightText('Scan QR untuk lacak status cucian', rightEdge, 58, 8.5, 'F1', [0.35, 0.36, 0.35])
  drawText(
    `Terima kasih telah mencuci di ${payload.outletName}.`,
    MARGIN_X,
    58,
    9,
    'F1',
    [0.35, 0.36, 0.35],
  )

  const contentStream = ops.join('\n')
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objects) {
    offsets.push(pdf.length)
    pdf += obj
  }
  const xrefOffset = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]!).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  return new TextEncoder().encode(pdf)
}

/** Creates a downloadable PDF Blob for the given invoice payload. */
export function createInvoicePdfBlob(payload: InvoicePdfPayload): Blob {
  const bytes = buildInvoicePdfBytes(payload)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Blob([copy], { type: 'application/pdf' })
}

/** Generates and downloads `Invoice-<orderNumber>.pdf` in the browser. */
export function downloadInvoicePdf(payload: InvoicePdfPayload): { filename: string } {
  const safeOrder = payload.orderNumber.replace(/[^A-Za-z0-9_-]/g, '_')
  const filename = `Invoice-${safeOrder}.pdf`
  const blob = createInvoicePdfBlob(payload)
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return { filename }
}
