import { qrCodeToSvgMarkup } from '@/components/pos/qr-code'
import { formatCurrency } from '@/lib/format'

export type ThermalPaperWidth = '58mm' | '80mm'

export type ThermalPrintLineItem = {
  name: string
  quantity: number
  note?: string | null
}

export type ThermalPrintLine = {
  serviceName: string
  serviceUnit: string
  quantity: number
  unitPrice: number
  subtotal: number
  fragranceName?: string | null
  items?: readonly ThermalPrintLineItem[]
}

export type ThermalPrintPayload = {
  outletName: string
  outletAddress?: string | null
  outletPhone?: string | null
  orderNumber: string
  qrValue: string
  trackingUrl?: string
  orderDate: string
  estimatedReadyAt?: string | null
  customerName: string
  customerWhatsapp?: string | null
  customerAddress?: string | null
  paymentTiming: 'full_now' | 'pay_on_pickup' | 'down_payment'
  paymentStatus: 'unpaid' | 'partial' | 'paid'
  paymentMethodLabel?: string | null
  subtotal: number
  discountAmount: number
  taxAmount: number
  serviceFee: number
  totalAmount: number
  paidAmount: number
  storageRack?: string | null
  needsPickup?: boolean
  needsDelivery?: boolean
  note?: string | null
  lines: readonly ThermalPrintLine[]
}

type GattCharacteristicLike = {
  properties?: {
    write?: boolean
    writeWithoutResponse?: boolean
  }
  writeValueWithResponse?: (value: BufferSource) => Promise<void>
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>
  writeValue?: (value: BufferSource) => Promise<void>
}

type GattServiceLike = {
  getCharacteristics: () => Promise<GattCharacteristicLike[]>
}

type GattServerLike = {
  connected: boolean
  connect: () => Promise<GattServerLike>
  getPrimaryServices: () => Promise<GattServiceLike[]>
}

type BluetoothDeviceLike = {
  name?: string
  gatt?: GattServerLike
}

type NavigatorBluetoothLike = {
  requestDevice: (options: {
    acceptAllDevices?: boolean
    filters?: Array<{ services?: string[]; namePrefix?: string }>
    optionalServices?: string[]
  }) => Promise<BluetoothDeviceLike>
}

const KNOWN_PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
]

let cachedPrinterDevice: BluetoothDeviceLike | null = null
let cachedCharacteristic: GattCharacteristicLike | null = null

function getNavigatorBluetooth(): NavigatorBluetoothLike | null {
  if (typeof navigator === 'undefined') return null
  const nav = navigator as Navigator & { bluetooth?: NavigatorBluetoothLike }
  return nav.bluetooth ?? null
}

/** Returns true when Web Bluetooth is exposed by the active browser. */
export function isWebBluetoothSupported(): boolean {
  return getNavigatorBluetooth() !== null
}

/** Returns the paired thermal printer name if one is cached in this session. */
export function getConnectedPrinterName(): string | null {
  if (!cachedPrinterDevice?.gatt?.connected) return null
  return cachedPrinterDevice.name ?? 'Printer Thermal Bluetooth'
}

/** Clears the cached Bluetooth printer characteristic. */
export function resetThermalPrinterConnection(): void {
  cachedCharacteristic = null
  cachedPrinterDevice = null
}

function columnsForWidth(width: ThermalPaperWidth): number {
  return width === '80mm' ? 48 : 32
}

function asciiText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
}

function padColumns(left: string, right: string, totalCols: number): string {
  const cleanLeft = asciiText(left)
  const cleanRight = asciiText(right)
  if (cleanLeft.length + cleanRight.length + 1 <= totalCols) {
    return `${cleanLeft}${' '.repeat(totalCols - cleanLeft.length - cleanRight.length)}${cleanRight}`
  }
  const maxLeft = Math.max(4, totalCols - cleanRight.length - 1)
  return `${cleanLeft.slice(0, maxLeft)} ${cleanRight}`
}

function formatShortDateTime(iso: string | null | undefined): string {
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

function paymentStatusText(status: ThermalPrintPayload['paymentStatus']): string {
  if (status === 'paid') return 'LUNAS'
  if (status === 'partial') return 'DP / SEBAGIAN'
  return 'BELUM BAYAR'
}

function buildEscPosQrCommands(content: string): number[] {
  const data = new TextEncoder().encode(content)
  const len = data.length + 3
  const pL = len & 0xff
  const pH = (len >> 8) & 0xff
  return [
    // Model 2
    0x1d,
    0x28,
    0x6b,
    0x04,
    0x00,
    0x31,
    0x41,
    0x32,
    0x00,
    // Module size (5)
    0x1d,
    0x28,
    0x6b,
    0x03,
    0x00,
    0x31,
    0x43,
    0x05,
    // Error correction level M (49)
    0x1d,
    0x28,
    0x6b,
    0x03,
    0x00,
    0x31,
    0x45,
    0x31,
    // Store data
    0x1d,
    0x28,
    0x6b,
    pL,
    pH,
    0x31,
    0x50,
    0x30,
    ...data,
    // Print QR
    0x1d,
    0x28,
    0x6b,
    0x03,
    0x00,
    0x31,
    0x51,
    0x30,
  ]
}

function encodeLines(lines: readonly string[]): number[] {
  const encoder = new TextEncoder()
  const bytes: number[] = []
  for (const line of lines) {
    const encoded = encoder.encode(`${asciiText(line)}\n`)
    for (const b of encoded) bytes.push(b)
  }
  return bytes
}

/** Builds an ESC/POS byte buffer for a 58mm/80mm customer receipt. */
export function buildReceiptEscPos(
  payload: ThermalPrintPayload,
  width: ThermalPaperWidth = '58mm',
): Uint8Array {
  const cols = columnsForWidth(width)
  const divider = '-'.repeat(cols)
  const bytes: number[] = [
    0x1b,
    0x40, // Initialize
    0x1b,
    0x61,
    0x01, // Center
    0x1b,
    0x45,
    0x01, // Bold on
    0x1d,
    0x21,
    0x11, // Double width+height
    ...encodeLines([payload.outletName]),
    0x1d,
    0x21,
    0x00, // Normal size
    0x1b,
    0x45,
    0x00, // Bold off
  ]

  const headerMeta: string[] = []
  if (payload.outletAddress) headerMeta.push(payload.outletAddress)
  if (payload.outletPhone) headerMeta.push(`Telp: ${payload.outletPhone}`)
  headerMeta.push(divider)
  bytes.push(...encodeLines(headerMeta))

  bytes.push(0x1b, 0x61, 0x00) // Left align
  bytes.push(
    ...encodeLines([
      padColumns('Nota', payload.orderNumber, cols),
      padColumns('Tgl', formatShortDateTime(payload.orderDate), cols),
      padColumns('Selesai', formatShortDateTime(payload.estimatedReadyAt), cols),
      padColumns('Pelanggan', payload.customerName, cols),
      ...(payload.customerWhatsapp ? [padColumns('WA', payload.customerWhatsapp, cols)] : []),
      divider,
    ]),
  )

  for (const line of payload.lines) {
    bytes.push(
      ...encodeLines([
        line.serviceName,
        padColumns(
          `${formatQty(line.quantity)} ${line.serviceUnit} x ${formatCurrency(line.unitPrice)}`,
          formatCurrency(line.subtotal),
          cols,
        ),
      ]),
    )
    if (line.fragranceName) {
      bytes.push(...encodeLines([`  Parfum: ${line.fragranceName}`]))
    }
    if (line.items && line.items.length > 0) {
      const summary = line.items.map((item) => `${item.name} x${item.quantity}`).join(', ')
      bytes.push(...encodeLines([`  Item: ${summary}`]))
    }
  }

  const remaining = Math.max(0, payload.totalAmount - payload.paidAmount)
  bytes.push(
    ...encodeLines([
      divider,
      padColumns('Subtotal', formatCurrency(payload.subtotal), cols),
      ...(payload.discountAmount > 0
        ? [padColumns('Diskon', `-${formatCurrency(payload.discountAmount)}`, cols)]
        : []),
      ...(payload.taxAmount > 0
        ? [padColumns('Pajak', formatCurrency(payload.taxAmount), cols)]
        : []),
      ...(payload.serviceFee > 0
        ? [padColumns('Biaya layanan', formatCurrency(payload.serviceFee), cols)]
        : []),
      divider,
    ]),
  )

  bytes.push(0x1b, 0x45, 0x01)
  bytes.push(...encodeLines([padColumns('TOTAL', formatCurrency(payload.totalAmount), cols)]))
  bytes.push(0x1b, 0x45, 0x00)

  bytes.push(
    ...encodeLines([
      padColumns('Dibayar', formatCurrency(payload.paidAmount), cols),
      padColumns('Sisa', formatCurrency(remaining), cols),
      padColumns('Status', paymentStatusText(payload.paymentStatus), cols),
      ...(payload.paymentMethodLabel
        ? [padColumns('Metode', payload.paymentMethodLabel, cols)]
        : []),
      ...(payload.needsPickup || payload.needsDelivery
        ? [
            padColumns(
              'Kurir',
              [payload.needsPickup ? 'Jemput' : '', payload.needsDelivery ? 'Antar' : '']
                .filter(Boolean)
                .join(' + '),
              cols,
            ),
          ]
        : []),
      ...(payload.note ? [`Catatan: ${payload.note}`] : []),
      divider,
    ]),
  )

  bytes.push(0x1b, 0x61, 0x01) // Center QR
  bytes.push(...buildEscPosQrCommands(payload.trackingUrl ?? payload.qrValue))
  bytes.push(
    ...encodeLines(['Scan QR untuk lacak cucian', payload.orderNumber, 'Terima kasih!', '', '']),
  )
  bytes.push(0x1d, 0x56, 0x42, 0x00) // Cut paper

  return new Uint8Array(bytes)
}

/** Builds an ESC/POS byte buffer for a workshop production label. */
export function buildProductionLabelEscPos(
  payload: ThermalPrintPayload,
  width: ThermalPaperWidth = '58mm',
): Uint8Array {
  const cols = columnsForWidth(width)
  const divider = '='.repeat(cols)
  const bytes: number[] = [
    0x1b,
    0x40,
    0x1b,
    0x61,
    0x01,
    0x1b,
    0x45,
    0x01,
    ...encodeLines(['LABEL PRODUKSI', payload.outletName]),
    0x1d,
    0x21,
    0x11,
    ...encodeLines([payload.orderNumber]),
    0x1d,
    0x21,
    0x00,
    0x1b,
    0x45,
    0x00,
    ...encodeLines([divider]),
    0x1b,
    0x61,
    0x00,
    ...encodeLines([
      padColumns('Pelanggan', payload.customerName, cols),
      padColumns('Target', formatShortDateTime(payload.estimatedReadyAt), cols),
      ...(payload.storageRack ? [padColumns('Rak', payload.storageRack, cols)] : []),
      ...(payload.needsDelivery ? ['[ANTAR KURIR]'] : []),
      '-'.repeat(cols),
    ]),
  ]

  for (const line of payload.lines) {
    bytes.push(
      ...encodeLines([
        `* ${line.serviceName} (${formatQty(line.quantity)} ${line.serviceUnit})`,
        ...(line.fragranceName ? [`  Parfum: ${line.fragranceName}`] : []),
      ]),
    )
    if (line.items && line.items.length > 0) {
      for (const item of line.items) {
        bytes.push(
          ...encodeLines([
            `  - ${item.name} x${item.quantity}${item.note ? ` (${item.note})` : ''}`,
          ]),
        )
      }
    }
  }

  if (payload.note) {
    bytes.push(...encodeLines(['-'.repeat(cols), `Catatan: ${payload.note}`]))
  }

  bytes.push(0x1b, 0x61, 0x01)
  bytes.push(...buildEscPosQrCommands(payload.orderNumber))
  bytes.push(...encodeLines([payload.orderNumber, '', '']))
  bytes.push(0x1d, 0x56, 0x42, 0x00)

  return new Uint8Array(bytes)
}

async function resolveWritableCharacteristic(): Promise<{
  deviceName: string
  characteristic: GattCharacteristicLike
}> {
  if (cachedDeviceIsConnected() && cachedCharacteristic) {
    return {
      deviceName: cachedPrinterDevice?.name ?? 'Printer Thermal Bluetooth',
      characteristic: cachedCharacteristic,
    }
  }

  const bt = getNavigatorBluetooth()
  if (!bt) {
    throw new Error('Peramban ini belum mendukung Web Bluetooth.')
  }

  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: KNOWN_PRINTER_SERVICE_UUIDS,
  })
  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth tidak memiliki layanan GATT.')
  }

  const server = await device.gatt.connect()
  const services = await server.getPrimaryServices()
  for (const service of services) {
    const chars = await service.getCharacteristics()
    for (const ch of chars) {
      if (ch.properties?.writeWithoutResponse || ch.properties?.write) {
        cachedPrinterDevice = device
        cachedCharacteristic = ch
        return {
          deviceName: device.name ?? 'Printer Thermal Bluetooth',
          characteristic: ch,
        }
      }
    }
  }

  throw new Error('Karakteristik tulis ESC/POS tidak ditemukan pada printer.')
}

function cachedDeviceIsConnected(): boolean {
  return Boolean(cachedPrinterDevice?.gatt?.connected)
}

async function writeBleChunked(
  characteristic: GattCharacteristicLike,
  payload: Uint8Array,
): Promise<void> {
  const chunkSize = 96
  for (let offset = 0; offset < payload.length; offset += chunkSize) {
    const chunk = payload.slice(offset, offset + chunkSize)
    if (
      characteristic.properties?.writeWithoutResponse &&
      characteristic.writeValueWithoutResponse
    ) {
      await characteristic.writeValueWithoutResponse(chunk)
    } else if (characteristic.writeValueWithResponse) {
      await characteristic.writeValueWithResponse(chunk)
    } else if (characteristic.writeValue) {
      await characteristic.writeValue(chunk)
    } else {
      throw new Error('Karakteristik printer tidak mendukung pengiriman data.')
    }
    await new Promise((resolve) => setTimeout(resolve, 24))
  }
}

/** Sends raw ESC/POS bytes to a paired Web Bluetooth thermal printer. */
export async function printThermalViaBluetooth(bytes: Uint8Array): Promise<{ deviceName: string }> {
  const { deviceName, characteristic } = await resolveWritableCharacteristic()
  try {
    await writeBleChunked(characteristic, bytes)
  } catch (error) {
    resetThermalPrinterConnection()
    throw error
  }
  return { deviceName }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function printHtmlDocument(html: string): void {
  if (typeof document === 'undefined') return
  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.setAttribute('aria-hidden', 'true')
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc || !iframe.contentWindow) {
    iframe.remove()
    return
  }

  doc.open()
  doc.write(html)
  doc.close()

  const cleanup = () => {
    window.setTimeout(() => {
      iframe.remove()
    }, 500)
  }

  iframe.contentWindow.addEventListener('afterprint', cleanup, { once: true })
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      window.setTimeout(cleanup, 2000)
    }
  }, 150)
}

function buildThermalPrintHtml({
  payload,
  width,
  kind,
}: {
  payload: ThermalPrintPayload
  width: ThermalPaperWidth
  kind: 'receipt' | 'label'
}): string {
  const paperMm = width === '80mm' ? '80mm' : '58mm'
  const qrMarkup = qrCodeToSvgMarkup(
    kind === 'receipt' ? (payload.trackingUrl ?? payload.qrValue) : payload.orderNumber,
    width === '80mm' ? 128 : 108,
  )
  const remaining = Math.max(0, payload.totalAmount - payload.paidAmount)

  const linesHtml = payload.lines
    .map((line) => {
      const itemsHtml =
        line.items && line.items.length > 0
          ? `<div class="sub">${line.items
              .map(
                (item) =>
                  `• ${escapeHtml(item.name)} x${item.quantity}${
                    item.note ? ` (${escapeHtml(item.note)})` : ''
                  }`,
              )
              .join('<br/>')}</div>`
          : ''

      return `
        <div class="line">
          <div class="bold">${escapeHtml(line.serviceName)}</div>
          ${
            kind === 'receipt'
              ? `<div class="row"><span>${formatQty(line.quantity)} ${escapeHtml(
                  line.serviceUnit,
                )} x ${escapeHtml(formatCurrency(line.unitPrice))}</span><span>${escapeHtml(
                  formatCurrency(line.subtotal),
                )}</span></div>`
              : `<div class="sub">${formatQty(line.quantity)} ${escapeHtml(line.serviceUnit)}</div>`
          }
          ${line.fragranceName ? `<div class="sub">Parfum: ${escapeHtml(line.fragranceName)}</div>` : ''}
          ${itemsHtml}
        </div>`
    })
    .join('')

  const bodyHtml =
    kind === 'receipt'
      ? `
      <div class="center">
        <div class="title">${escapeHtml(payload.outletName)}</div>
        ${payload.outletAddress ? `<div class="sub">${escapeHtml(payload.outletAddress)}</div>` : ''}
        ${payload.outletPhone ? `<div class="sub">Telp: ${escapeHtml(payload.outletPhone)}</div>` : ''}
      </div>
      <div class="dash"></div>
      <div class="row"><span>Nota</span><span class="bold">${escapeHtml(payload.orderNumber)}</span></div>
      <div class="row"><span>Tanggal</span><span>${escapeHtml(formatShortDateTime(payload.orderDate))}</span></div>
      <div class="row"><span>Est. Selesai</span><span>${escapeHtml(formatShortDateTime(payload.estimatedReadyAt))}</span></div>
      <div class="row"><span>Pelanggan</span><span>${escapeHtml(payload.customerName)}</span></div>
      ${
        payload.customerWhatsapp
          ? `<div class="row"><span>WA</span><span>${escapeHtml(payload.customerWhatsapp)}</span></div>`
          : ''
      }
      <div class="dash"></div>
      ${linesHtml}
      <div class="dash"></div>
      <div class="row"><span>Subtotal</span><span>${escapeHtml(formatCurrency(payload.subtotal))}</span></div>
      ${
        payload.discountAmount > 0
          ? `<div class="row"><span>Diskon</span><span>-${escapeHtml(
              formatCurrency(payload.discountAmount),
            )}</span></div>`
          : ''
      }
      ${
        payload.taxAmount > 0
          ? `<div class="row"><span>Pajak</span><span>${escapeHtml(
              formatCurrency(payload.taxAmount),
            )}</span></div>`
          : ''
      }
      ${
        payload.serviceFee > 0
          ? `<div class="row"><span>Biaya layanan</span><span>${escapeHtml(
              formatCurrency(payload.serviceFee),
            )}</span></div>`
          : ''
      }
      <div class="row total"><span>TOTAL</span><span>${escapeHtml(formatCurrency(payload.totalAmount))}</span></div>
      <div class="row"><span>Dibayar</span><span>${escapeHtml(formatCurrency(payload.paidAmount))}</span></div>
      <div class="row"><span>Sisa</span><span>${escapeHtml(formatCurrency(remaining))}</span></div>
      <div class="row"><span>Status</span><span class="bold">${paymentStatusText(payload.paymentStatus)}</span></div>
      ${payload.note ? `<div class="dash"></div><div class="sub">Catatan: ${escapeHtml(payload.note)}</div>` : ''}
      <div class="dash"></div>
      <div class="center">
        <div class="qr">${qrMarkup}</div>
        <div class="sub">Scan QR untuk lacak status cucian</div>
        <div class="bold">${escapeHtml(payload.orderNumber)}</div>
      </div>`
      : `
      <div class="center">
        <div class="sub bold">LABEL PRODUKSI</div>
        <div class="sub">${escapeHtml(payload.outletName)}</div>
        <div class="label-code">${escapeHtml(payload.orderNumber)}</div>
      </div>
      <div class="dash"></div>
      <div class="row"><span>Pelanggan</span><span class="bold">${escapeHtml(payload.customerName)}</span></div>
      <div class="row"><span>Target</span><span>${escapeHtml(formatShortDateTime(payload.estimatedReadyAt))}</span></div>
      ${payload.storageRack ? `<div class="row"><span>Rak</span><span>${escapeHtml(payload.storageRack)}</span></div>` : ''}
      ${payload.needsDelivery ? `<div class="bold center">[ANTAR KURIR]</div>` : ''}
      <div class="dash"></div>
      ${linesHtml}
      ${payload.note ? `<div class="dash"></div><div class="sub">Catatan: ${escapeHtml(payload.note)}</div>` : ''}
      <div class="dash"></div>
      <div class="center">
        <div class="qr">${qrMarkup}</div>
      </div>`

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(payload.orderNumber)}</title>
<style>
  @page { size: ${paperMm} auto; margin: 2mm; }
  * { box-sizing: border-box; }
  body {
    width: ${paperMm};
    margin: 0 auto;
    padding: 4px 6px 14px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: ${width === '80mm' ? '12px' : '11px'};
    line-height: 1.35;
    color: #000;
    background: #fff;
  }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .title { font-size: 14px; font-weight: 700; }
  .label-code { font-size: 15px; font-weight: 700; margin-top: 2px; }
  .sub { font-size: 10px; }
  .dash { border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; }
  .line { margin-bottom: 5px; }
  .total { font-size: 13px; font-weight: 700; margin-top: 3px; }
  .qr { display: inline-block; margin: 4px auto; }
  @media print {
    body { width: 100%; margin: 0; }
  }
</style>
</head>
<body>${bodyHtml}</body>
</html>`
}

/** Triggers a 58mm/80mm browser `@media print` receipt fallback. */
export function printThermalReceiptFallback(
  payload: ThermalPrintPayload,
  width: ThermalPaperWidth = '58mm',
): void {
  printHtmlDocument(buildThermalPrintHtml({ payload, width, kind: 'receipt' }))
}

/** Triggers a 58mm/80mm browser `@media print` production label fallback. */
export function printProductionLabelFallback(
  payload: ThermalPrintPayload,
  width: ThermalPaperWidth = '58mm',
): void {
  printHtmlDocument(buildThermalPrintHtml({ payload, width, kind: 'label' }))
}

export type PrintResult = {
  mode: 'bluetooth' | 'browser-print'
  deviceName?: string
}

/** Prints cashier receipt via Web Bluetooth ESC/POS when requested/supported, else `@media print` fallback. */
export async function printCashierReceipt(
  payload: ThermalPrintPayload,
  options: { width?: ThermalPaperWidth; useBluetooth?: boolean } = {},
): Promise<PrintResult> {
  const width = options.width ?? '58mm'
  if (options.useBluetooth && isWebBluetoothSupported()) {
    const bytes = buildReceiptEscPos(payload, width)
    const { deviceName } = await printThermalViaBluetooth(bytes)
    return { mode: 'bluetooth', deviceName }
  }
  printThermalReceiptFallback(payload, width)
  return { mode: 'browser-print' }
}

/** Prints workshop production label via Web Bluetooth ESC/POS when requested/supported, else `@media print` fallback. */
export async function printProductionLabel(
  payload: ThermalPrintPayload,
  options: { width?: ThermalPaperWidth; useBluetooth?: boolean } = {},
): Promise<PrintResult> {
  const width = options.width ?? '58mm'
  if (options.useBluetooth && isWebBluetoothSupported()) {
    const bytes = buildProductionLabelEscPos(payload, width)
    const { deviceName } = await printThermalViaBluetooth(bytes)
    return { mode: 'bluetooth', deviceName }
  }
  printProductionLabelFallback(payload, width)
  return { mode: 'browser-print' }
}
