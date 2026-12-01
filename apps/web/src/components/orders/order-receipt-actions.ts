import { formatCurrency } from '@/lib/format'
import {
  formatOrderDateTime,
  getRemainingAmount,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_META,
  type ExtendedOrderDetail,
} from './orders-types'

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function openPrintDocument(html: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.setAttribute('aria-hidden', 'true')
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document
  if (!doc) {
    document.body.removeChild(iframe)
    return false
  }

  doc.open()
  doc.write(html)
  doc.close()

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe)
      }
    }, 1000)
  }

  const win = iframe.contentWindow
  if (!win) {
    cleanup()
    return false
  }

  win.focus()
  win.print()
  cleanup()
  return true
}

/** Prints a compact 58mm/80mm thermal receipt via browser print dialog. */
export function printOrderThermalReceipt(order: ExtendedOrderDetail): boolean {
  const orderCode = order.orderNumber ?? order.code
  const grandTotal = order.totalAmount ?? order.total
  const discount = order.discountAmount ?? order.discount
  const remaining = getRemainingAmount(order)
  const paymentLabel = PAYMENT_STATUS_META[order.paymentStatus].label

  const linesHtml = order.lines
    .map((line) => {
      const name = escapeHtml(line.serviceName ?? 'Layanan')
      const unit = escapeHtml(line.serviceUnit ?? 'unit')
      const fragrance = line.fragranceName ? ` (${escapeHtml(line.fragranceName)})` : ''
      return `
        <div class="row">
          <div class="item-name">${name}${fragrance}</div>
          <div class="item-meta">${line.quantity} ${unit} x ${escapeHtml(formatCurrency(line.unitPrice))}</div>
          <div class="item-total">${escapeHtml(formatCurrency(line.subtotal))}</div>
        </div>
      `
    })
    .join('')

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Struk ${escapeHtml(orderCode)}</title>
<style>
  @page { margin: 4mm; size: 80mm auto; }
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #111; margin: 0; padding: 8px; max-width: 72mm; }
  .center { text-align: center; }
  .title { font-size: 13px; font-weight: 700; margin-bottom: 2px; }
  .muted { color: #444; font-size: 10px; }
  .hr { border-top: 1px dashed #333; margin: 8px 0; }
  .kv { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; }
  .row { margin: 5px 0; }
  .item-name { font-weight: 600; }
  .item-meta { font-size: 10px; color: #444; }
  .item-total { text-align: right; font-weight: 600; }
  .bold { font-weight: 700; }
</style>
</head>
<body>
  <div class="center">
    <div class="title">${escapeHtml(order.outletName ?? 'BabehWash Laundry')}</div>
    ${order.outletAddress ? `<div class="muted">${escapeHtml(order.outletAddress)}</div>` : ''}
    ${order.outletPhone ? `<div class="muted">${escapeHtml(order.outletPhone)}</div>` : ''}
  </div>
  <div class="hr"></div>
  <div class="kv"><span>No.</span><span class="bold">${escapeHtml(orderCode)}</span></div>
  <div class="kv"><span>Tanggal</span><span>${escapeHtml(formatOrderDateTime(order.orderDate ?? order.createdAt))}</span></div>
  <div class="kv"><span>Pelanggan</span><span>${escapeHtml(order.customerName)}</span></div>
  ${order.storageRack ? `<div class="kv"><span>Rak</span><span>${escapeHtml(order.storageRack)}</span></div>` : ''}
  <div class="hr"></div>
  ${linesHtml}
  <div class="hr"></div>
  <div class="kv"><span>Subtotal</span><span>${escapeHtml(formatCurrency(order.subtotal))}</span></div>
  ${discount > 0 ? `<div class="kv"><span>Diskon</span><span>-${escapeHtml(formatCurrency(discount))}</span></div>` : ''}
  ${order.taxAmount > 0 ? `<div class="kv"><span>Pajak</span><span>${escapeHtml(formatCurrency(order.taxAmount))}</span></div>` : ''}
  ${order.serviceFee > 0 ? `<div class="kv"><span>Biaya layanan</span><span>${escapeHtml(formatCurrency(order.serviceFee))}</span></div>` : ''}
  <div class="kv bold"><span>Total</span><span>${escapeHtml(formatCurrency(grandTotal))}</span></div>
  <div class="kv"><span>Dibayar</span><span>${escapeHtml(formatCurrency(order.paidAmount))}</span></div>
  ${remaining > 0 ? `<div class="kv bold"><span>Sisa</span><span>${escapeHtml(formatCurrency(remaining))}</span></div>` : ''}
  <div class="kv"><span>Status bayar</span><span class="bold">${escapeHtml(paymentLabel)}</span></div>
  <div class="hr"></div>
  <div class="center muted">Terima kasih telah mempercayakan cucian Anda kepada kami.</div>
</body>
</html>`

  return openPrintDocument(html)
}

/** Opens the browser print / Save-as-PDF dialog for an A4 transaction invoice. */
export function printOrderInvoicePdf(order: ExtendedOrderDetail): boolean {
  const orderCode = order.orderNumber ?? order.code
  const grandTotal = order.totalAmount ?? order.total
  const discount = order.discountAmount ?? order.discount
  const remaining = getRemainingAmount(order)

  const linesRows = order.lines
    .map((line, index) => {
      const name = escapeHtml(line.serviceName ?? 'Layanan')
      const unit = escapeHtml(line.serviceUnit ?? 'unit')
      const fragrance = line.fragranceName
        ? `<div class="sub">Parfum: ${escapeHtml(line.fragranceName)}</div>`
        : ''
      const itemsText =
        line.items.length > 0
          ? `<div class="sub">${line.items.map((item) => `${item.quantity}x ${escapeHtml(item.name)}`).join(', ')}</div>`
          : ''
      return `
        <tr>
          <td>${index + 1}</td>
          <td><strong>${name}</strong>${fragrance}${itemsText}</td>
          <td class="num">${line.quantity} ${unit}</td>
          <td class="num">${escapeHtml(formatCurrency(line.unitPrice))}</td>
          <td class="num"><strong>${escapeHtml(formatCurrency(line.subtotal))}</strong></td>
        </tr>
      `
    })
    .join('')

  const paymentRows =
    order.payments.length > 0
      ? order.payments
          .map(
            (payment) => `
          <tr>
            <td>${escapeHtml(PAYMENT_METHOD_LABEL[payment.method])}</td>
            <td>${escapeHtml(formatOrderDateTime(payment.paidAt))}</td>
            <td>${escapeHtml(payment.referenceCode ?? payment.note ?? '-')}</td>
            <td class="num">${escapeHtml(formatCurrency(payment.amount))}</td>
          </tr>
        `,
          )
          .join('')
      : `<tr><td colspan="4" class="muted">Belum ada catatan pembayaran.</td></tr>`

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Invoice ${escapeHtml(orderCode)}</title>
<style>
  @page { margin: 16mm; size: A4; }
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; color: #0e0f0c; margin: 0; font-size: 13px; line-height: 1.5; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #d4d7d0; padding-bottom: 16px; margin-bottom: 20px; }
  .brand { font-size: 20px; font-weight: 800; color: #163300; }
  .muted { color: #5c5f58; font-size: 12px; }
  .sub { color: #5c5f58; font-size: 11px; margin-top: 2px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
  .box { border: 1px solid #e2e5de; border-radius: 8px; padding: 12px; }
  .box-title { font-size: 11px; font-weight: 600; color: #5c5f58; text-transform: uppercase; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
  th, td { border-bottom: 1px solid #e7e9e3; padding: 8px 6px; text-align: left; vertical-align: top; }
  th { font-size: 11px; color: #5c5f58; font-weight: 600; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .totals { margin-left: auto; width: 280px; }
  .total-row { display: flex; justify-content: space-between; padding: 4px 0; font-variant-numeric: tabular-nums; }
  .total-grand { border-top: 1px solid #0e0f0c; margin-top: 6px; padding-top: 8px; font-weight: 700; font-size: 15px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${escapeHtml(order.outletName ?? 'BabehWash Laundry')}</div>
      ${order.outletAddress ? `<div class="muted">${escapeHtml(order.outletAddress)}</div>` : ''}
      ${order.outletPhone ? `<div class="muted">Telp: ${escapeHtml(order.outletPhone)}</div>` : ''}
    </div>
    <div style="text-align:right">
      <div style="font-size:18px;font-weight:700">INVOICE</div>
      <div class="muted">${escapeHtml(orderCode)}</div>
      <div class="muted">${escapeHtml(formatOrderDateTime(order.orderDate ?? order.createdAt))}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <div class="box-title">Pelanggan</div>
      <div><strong>${escapeHtml(order.customerName)}</strong></div>
      ${order.customerWhatsapp ? `<div class="muted">WA: ${escapeHtml(order.customerWhatsapp)}</div>` : ''}
      ${order.customerAddress ? `<div class="muted">${escapeHtml(order.customerAddress)}</div>` : ''}
    </div>
    <div class="box">
      <div class="box-title">Ringkasan Pembayaran</div>
      <div>Status: <strong>${escapeHtml(PAYMENT_STATUS_META[order.paymentStatus].label)}</strong></div>
      ${order.estimatedReadyAt ? `<div class="muted">Estimasi selesai: ${escapeHtml(formatOrderDateTime(order.estimatedReadyAt))}</div>` : ''}
      ${order.storageRack ? `<div class="muted">Rak penyimpanan: ${escapeHtml(order.storageRack)}</div>` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:32px">#</th>
        <th>Layanan</th>
        <th class="num">Qty</th>
        <th class="num">Harga</th>
        <th class="num">Subtotal</th>
      </tr>
    </thead>
    <tbody>${linesRows}</tbody>
  </table>

  <div class="totals">
    <div class="total-row"><span>Subtotal</span><span>${escapeHtml(formatCurrency(order.subtotal))}</span></div>
    ${discount > 0 ? `<div class="total-row"><span>Diskon${order.voucherCode ? ` (${escapeHtml(order.voucherCode)})` : ''}</span><span>-${escapeHtml(formatCurrency(discount))}</span></div>` : ''}
    ${order.taxAmount > 0 ? `<div class="total-row"><span>Pajak</span><span>${escapeHtml(formatCurrency(order.taxAmount))}</span></div>` : ''}
    ${order.serviceFee > 0 ? `<div class="total-row"><span>Biaya layanan</span><span>${escapeHtml(formatCurrency(order.serviceFee))}</span></div>` : ''}
    <div class="total-row total-grand"><span>Total</span><span>${escapeHtml(formatCurrency(grandTotal))}</span></div>
    <div class="total-row"><span>Dibayar</span><span>${escapeHtml(formatCurrency(order.paidAmount))}</span></div>
    ${remaining > 0 ? `<div class="total-row" style="font-weight:700"><span>Sisa tagihan</span><span>${escapeHtml(formatCurrency(remaining))}</span></div>` : ''}
  </div>

  <div style="margin-top:24px">
    <div class="box-title">Riwayat Pembayaran</div>
    <table>
      <thead>
        <tr>
          <th>Metode</th>
          <th>Waktu</th>
          <th>Referensi / Catatan</th>
          <th class="num">Nominal</th>
        </tr>
      </thead>
      <tbody>${paymentRows}</tbody>
    </table>
  </div>
</body>
</html>`

  return openPrintDocument(html)
}
