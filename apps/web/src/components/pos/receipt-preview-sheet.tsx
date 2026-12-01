import {
  BluetoothIcon,
  CheckCircle2Icon,
  FileDownIcon,
  MessageCircleIcon,
  PrinterIcon,
  RefreshCwIcon,
  TagIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormErrorAlert } from '@/components/ui/field'
import { Money } from '@/components/ui/money'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { StatusNotice } from '@/components/ui/states'
import {
  useSendLaundryOrderWhatsapp,
  useUploadLaundryOrderItemPhoto,
} from '@/hooks/api/useLaundryResources'
import { formatCurrency } from '@/lib/format'
import { downloadInvoicePdf } from '@/lib/invoice-pdf'
import {
  isWebBluetoothSupported,
  printCashierReceipt,
  printProductionLabel,
  type ThermalPaperWidth,
  type ThermalPrintPayload,
} from '@/lib/thermal-print'
import { useCreatePosOrder, type CreatePosOrderPayload } from './pos-api'
import {
  formatJakartaDateTime,
  formatPosQuantity,
  type PosCreatedOrder,
  type PosDraftState,
  type PosEstimate,
  type PosOutletPricing,
} from './pos-types'
import { QrCodeSvg } from './qr-code'

type PendingPhotoUpload = {
  itemId: string
  itemName: string
  file: File
}

function buildTrackingUrl(orderNumber: string): string {
  if (typeof window === 'undefined') return `/track/${orderNumber}`
  return `${window.location.origin}/track/${orderNumber}`
}

function paymentTimingLabel(timing: PosDraftState['payment']['timing']): string {
  if (timing === 'full_now') return 'Lunasi saat ini'
  if (timing === 'down_payment') return 'Down Payment'
  return 'Bayar saat ambil'
}

function channelLabel(channel: PosDraftState['payment']['channel']): string {
  if (channel === 'qris') return 'QRIS'
  if (channel === 'transfer') return 'Transfer'
  return 'Cash'
}

function toPrintPayload(
  order: PosCreatedOrder,
  fallbackOutlet: PosOutletPricing | null,
): ThermalPrintPayload {
  const trackingUrl = buildTrackingUrl(order.orderNumber)
  const methodSummary =
    order.payments.length > 0 ? order.payments.map((p) => p.method.toUpperCase()).join(', ') : null

  return {
    outletName: order.outletName ?? fallbackOutlet?.name ?? 'BabehWash Laundry',
    outletAddress: order.outletAddress ?? fallbackOutlet?.address ?? null,
    outletPhone: order.outletPhone ?? fallbackOutlet?.phone ?? null,
    orderNumber: order.orderNumber,
    qrValue: order.qrToken || order.orderNumber,
    trackingUrl,
    orderDate: order.orderDate,
    estimatedReadyAt: order.estimatedReadyAt,
    customerName: order.customerName,
    customerWhatsapp: order.customerWhatsapp,
    customerAddress: order.customerAddress,
    paymentTiming: order.paymentTiming,
    paymentStatus: order.paymentStatus,
    paymentMethodLabel: methodSummary,
    subtotal: order.subtotal,
    discountAmount: order.discountAmount,
    taxAmount: order.taxAmount,
    serviceFee: order.serviceFee,
    totalAmount: order.totalAmount,
    paidAmount: order.paidAmount,
    storageRack: order.storageRack,
    needsPickup: order.needsPickup,
    needsDelivery: order.needsDelivery,
    note: order.note,
    lines: order.lines.map((line) => ({
      serviceName: line.serviceName,
      serviceUnit: line.serviceUnit,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      subtotal: line.subtotal,
      fragranceName: line.fragranceName,
      items: line.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        note: item.note,
      })),
    })),
  }
}

export type ReceiptPreviewSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  outlet: PosOutletPricing | null
  orderTimestamp: number
  draft: PosDraftState
  estimate: PosEstimate
  createdOrder: PosCreatedOrder | null
  onOrderCreated: (order: PosCreatedOrder) => void
  onStartNewOrder: () => void
}

export function ReceiptPreviewSheet({
  open,
  onOpenChange,
  outlet,
  orderTimestamp,
  draft,
  estimate,
  createdOrder,
  onOrderCreated,
  onStartNewOrder,
}: ReceiptPreviewSheetProps) {
  const createOrderMutation = useCreatePosOrder()
  const uploadPhotoMutation = useUploadLaundryOrderItemPhoto()
  const sendWaMutation = useSendLaundryOrderWhatsapp()

  const [submitError, setSubmitError] = useState<string | null>(null)
  const [failedPhotos, setFailedPhotos] = useState<PendingPhotoUpload[]>([])
  const [retryingPhotos, setRetryingPhotos] = useState(false)
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>('58mm')
  const [useBluetooth, setUseBluetooth] = useState(() => isWebBluetoothSupported())
  const [actionNotice, setActionNotice] = useState<{
    tone: 'ok' | 'error'
    text: string
    detail?: string
  } | null>(null)
  const [printingKind, setPrintingKind] = useState<'receipt' | 'label' | null>(null)

  const bluetoothSupported = useMemo(() => isWebBluetoothSupported(), [])
  const isSubmitting = createOrderMutation.isPending || retryingPhotos

  const totalItemCount = useMemo(
    () => draft.lines.reduce((sum, line) => sum + line.items.length, 0),
    [draft.lines],
  )
  const totalPhotoCount = useMemo(
    () =>
      draft.lines.reduce(
        (sum, line) => sum + line.items.filter((item) => Boolean(item.photoFile)).length,
        0,
      ),
    [draft.lines],
  )

  const handleCreateOrder = async () => {
    if (!outlet?.id) {
      setSubmitError('Outlet aktif belum tersedia.')
      return
    }
    if (!draft.customer) {
      setSubmitError('Pilih pelanggan terlebih dahulu.')
      return
    }
    if (draft.lines.length === 0) {
      setSubmitError('Tambahkan minimal satu layanan.')
      return
    }

    const paidAmountNow =
      draft.payment.timing === 'full_now'
        ? estimate.totalAmount
        : draft.payment.timing === 'down_payment'
          ? draft.payment.downPaymentAmount
          : 0

    if (draft.payment.timing !== 'pay_on_pickup' && paidAmountNow <= 0) {
      setSubmitError('Nominal pembayaran harus lebih dari Rp 0.')
      return
    }

    setSubmitError(null)
    setActionNotice(null)
    setFailedPhotos([])

    const payload: CreatePosOrderPayload = {
      outletId: outlet.id,
      customerId: draft.customer.id,
      lines: draft.lines.map((line) => ({
        serviceId: line.service.id,
        quantity: line.quantity,
        fragranceId: line.fragranceId,
        items: line.items.map((item) => ({
          masterItemId: item.masterItemId,
          name: item.name,
          quantity: item.quantity,
          note: item.note.trim() || null,
        })),
      })),
      voucherCode: draft.voucher?.code ?? null,
      paymentTiming: draft.payment.timing,
      payments:
        draft.payment.timing === 'pay_on_pickup'
          ? []
          : [
              {
                paymentMethodId: draft.payment.paymentMethodId,
                method: draft.payment.channel,
                amount: paidAmountNow,
                referenceCode: draft.payment.referenceCode.trim() || null,
              },
            ],
      needsPickup: draft.needsPickup,
      needsDelivery: draft.needsDelivery,
      note: draft.note.trim() || null,
    }

    try {
      const order = await createOrderMutation.mutateAsync(payload)

      // Upload attached evidence photos mapped by line & item index
      const pendingUploads: PendingPhotoUpload[] = []
      draft.lines.forEach((draftLine, lineIdx) => {
        const createdLine = order.lines[lineIdx]
        if (!createdLine) return
        draftLine.items.forEach((draftItem, itemIdx) => {
          const createdItem = createdLine.items[itemIdx]
          if (draftItem.photoFile && createdItem) {
            pendingUploads.push({
              itemId: createdItem.id,
              itemName: draftItem.name,
              file: draftItem.photoFile,
            })
          }
        })
      })

      if (pendingUploads.length > 0) {
        const failures: PendingPhotoUpload[] = []
        await Promise.all(
          pendingUploads.map(async (upload) => {
            try {
              await uploadPhotoMutation.mutateAsync({
                orderId: order.id,
                itemId: upload.itemId,
                file: upload.file,
              })
            } catch {
              failures.push(upload)
            }
          }),
        )
        setFailedPhotos(failures)
      }

      onOrderCreated(order)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Gagal membuat pesanan.')
    }
  }

  const handleRetryFailedPhotos = async () => {
    if (!createdOrder || failedPhotos.length === 0) return
    setRetryingPhotos(true)
    const remaining: PendingPhotoUpload[] = []
    for (const upload of failedPhotos) {
      try {
        await uploadPhotoMutation.mutateAsync({
          orderId: createdOrder.id,
          itemId: upload.itemId,
          file: upload.file,
        })
      } catch {
        remaining.push(upload)
      }
    }
    setFailedPhotos(remaining)
    setRetryingPhotos(false)
  }

  const printPayload = useMemo(
    () => (createdOrder ? toPrintPayload(createdOrder, outlet) : null),
    [createdOrder, outlet],
  )

  const handlePrint = async (kind: 'receipt' | 'label') => {
    if (!printPayload) return
    setPrintingKind(kind)
    setActionNotice(null)
    try {
      const runner = kind === 'receipt' ? printCashierReceipt : printProductionLabel
      const result = await runner(printPayload, {
        width: paperWidth,
        useBluetooth: bluetoothSupported && useBluetooth,
      })
      setActionNotice({
        tone: 'ok',
        text:
          result.mode === 'bluetooth'
            ? `${kind === 'receipt' ? 'Nota' : 'Label'} dikirim ke ${result.deviceName ?? 'printer Bluetooth'}`
            : `Dialog cetak ${paperWidth} dibuka`,
      })
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gagal mencetak.'
      // Automatic thermal browser fallback if Bluetooth fails or is cancelled
      if (useBluetooth) {
        try {
          const fallbackRunner = kind === 'receipt' ? printCashierReceipt : printProductionLabel
          await fallbackRunner(printPayload, { width: paperWidth, useBluetooth: false })
          setActionNotice({
            tone: 'ok',
            text: `Bluetooth dilewati (${msg}). Membuka cetak thermal ${paperWidth}.`,
          })
          return
        } catch {
          // Ignore fallback errors
        }
      }
      setActionNotice({ tone: 'error', text: msg })
    } finally {
      setPrintingKind(null)
    }
  }

  const handleDownloadPdf = () => {
    if (!printPayload) return
    setActionNotice(null)
    try {
      const { filename } = downloadInvoicePdf(printPayload)
      setActionNotice({ tone: 'ok', text: `Invoice diunduh: ${filename}` })
    } catch (error) {
      setActionNotice({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Gagal membuat PDF invoice.',
      })
    }
  }

  const handleSendWhatsapp = async () => {
    if (!createdOrder) return
    setActionNotice(null)
    try {
      const result = await sendWaMutation.mutateAsync(createdOrder.id)
      if (result.success) {
        setActionNotice({
          tone: 'ok',
          text: `Nota WA terkirim ke ${createdOrder.customerWhatsapp ?? createdOrder.customerName}`,
          detail: result.messageId ? `ID pesan: ${result.messageId}` : undefined,
        })
      } else {
        setActionNotice({
          tone: 'error',
          text: result.error ?? 'Pengiriman WA gagal.',
        })
      }
    } catch (error) {
      setActionNotice({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Gagal mengirim nota WhatsApp.',
      })
    }
  }

  if (!createdOrder) {
    return (
      <ResponsiveModal
        open={open}
        onOpenChange={(next) => {
          if (!isSubmitting) onOpenChange(next)
        }}
        dismissible={!isSubmitting}
        title="Preview nota pesanan"
        description="Periksa rincian pesanan sebelum menerbitkan nomor nota."
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="min-h-11"
            >
              Kembali edit
            </Button>
            <Button
              type="button"
              loading={isSubmitting}
              onClick={() => void handleCreateOrder()}
              className="min-h-11"
            >
              {isSubmitting ? 'Membuat nota…' : 'Buat pesanan & terbitkan nota'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormErrorAlert message={submitError} />

          <Card className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">Pelanggan</span>
              <span className="text-sm font-semibold text-foreground">
                {draft.customer?.fullName ?? '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">WhatsApp</span>
              <span className="text-sm text-foreground tabular-nums">
                {draft.customer?.whatsappNumber ?? '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">Outlet</span>
              <span className="text-sm font-medium text-foreground">{outlet?.name ?? '-'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">Tanggal order</span>
              <span className="text-sm text-foreground tabular-nums">
                {formatJakartaDateTime(new Date(orderTimestamp))}
              </span>
            </div>
            {estimate.maxEstimatedHours > 0 ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">Estimasi selesai</span>
                <span className="text-sm text-foreground tabular-nums">
                  {formatJakartaDateTime(
                    new Date(orderTimestamp + estimate.maxEstimatedHours * 3_600_000),
                  )}
                </span>
              </div>
            ) : null}
          </Card>

          <Card className="divide-y divide-border p-4">
            {draft.lines.map((line) => (
              <div
                key={line.localId}
                className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{line.service.name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatPosQuantity(line.quantity)} {line.service.unit} x{' '}
                    {formatCurrency(line.service.price)}
                    {line.items.length > 0 ? ` · ${line.items.length} item` : ''}
                  </p>
                </div>
                <Money
                  amount={Math.round(line.quantity * line.service.price)}
                  className="text-sm font-semibold"
                />
              </div>
            ))}
          </Card>

          <Card className="space-y-2 p-4 text-sm">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Subtotal</span>
              <Money amount={estimate.subtotal} />
            </div>
            {estimate.discountAmount > 0 ? (
              <div className="flex items-center justify-between text-income">
                <span>Diskon ({draft.voucher?.code})</span>
                <Money amount={-estimate.discountAmount} tone="income" />
              </div>
            ) : null}
            {estimate.taxAmount > 0 ? (
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Pajak</span>
                <Money amount={estimate.taxAmount} />
              </div>
            ) : null}
            {estimate.serviceFee > 0 ? (
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Biaya layanan</span>
                <Money amount={estimate.serviceFee} />
              </div>
            ) : null}
            <div className="flex items-center justify-between border-t border-border pt-2 text-base font-bold text-foreground">
              <span>Estimasi total</span>
              <Money
                amount={estimate.totalAmount}
                className="font-display text-lg font-extrabold"
              />
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>
                {paymentTimingLabel(draft.payment.timing)}
                {draft.payment.timing !== 'pay_on_pickup'
                  ? ` (${channelLabel(draft.payment.channel)})`
                  : ''}
              </span>
              <Money amount={estimate.paidAmount} className="font-semibold" />
            </div>
            {totalItemCount > 0 || totalPhotoCount > 0 ? (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Item & foto bukti</span>
                <span className="tabular-nums">
                  {totalItemCount} item · {totalPhotoCount} foto
                </span>
              </div>
            ) : null}
          </Card>
        </div>
      </ResponsiveModal>
    )
  }

  const trackingUrl = buildTrackingUrl(createdOrder.orderNumber)

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title="Nota berhasil dibuat"
      description="Cetak nota, tempel label produksi, atau kirim langsung via WhatsApp."
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            className="min-h-11 w-full sm:w-auto"
            onClick={() => {
              setActionNotice(null)
              setSubmitError(null)
              setFailedPhotos([])
              onStartNewOrder()
            }}
          >
            Transaksi baru
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Card className="flex flex-col items-center gap-3 p-4 text-center sm:flex-row sm:justify-between sm:text-left">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-income">
              <CheckCircle2Icon className="size-4" aria-hidden="true" />
              <span>Pesanan tercatat</span>
            </div>
            <p className="font-mono text-lg font-bold tracking-tight text-foreground">
              {createdOrder.orderNumber}
            </p>
            <p className="text-sm text-muted-foreground">
              {createdOrder.customerName} · {formatCurrency(createdOrder.totalAmount)}
            </p>
            <div className="pt-1">
              <StatusBadge status={createdOrder.paymentStatus} />
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center gap-1">
            <QrCodeSvg
              value={trackingUrl}
              size={120}
              label={`QR lacak ${createdOrder.orderNumber}`}
            />
            <span className="text-xs text-muted-foreground">Scan lacak cucian</span>
          </div>
        </Card>

        {failedPhotos.length > 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-expense/30 bg-expense-soft px-3.5 py-2.5 text-sm text-expense">
            <span>{failedPhotos.length} foto item gagal diunggah ke server.</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={retryingPhotos}
              onClick={() => void handleRetryFailedPhotos()}
              className="min-h-11 shrink-0"
            >
              <RefreshCwIcon className="size-3.5" aria-hidden="true" />
              <span>Coba lagi</span>
            </Button>
          </div>
        ) : null}

        {actionNotice ? (
          <StatusNotice
            tone={actionNotice.tone}
            text={actionNotice.text}
            detail={actionNotice.detail}
            onDismiss={() => setActionNotice(null)}
          />
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-muted/40 p-3">
          <SegmentedControl
            ariaLabel="Ukuran kertas thermal"
            value={paperWidth}
            onValueChange={setPaperWidth}
            options={[
              { value: '58mm', label: '58mm' },
              { value: '80mm', label: '80mm' },
            ]}
          />
          {bluetoothSupported ? (
            <button
              type="button"
              aria-pressed={useBluetooth}
              onClick={() => setUseBluetooth((prev) => !prev)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-sm font-semibold text-foreground"
            >
              <BluetoothIcon
                className={useBluetooth ? 'size-4 text-income' : 'size-4 text-muted-foreground'}
                aria-hidden="true"
              />
              <span>{useBluetooth ? 'Bluetooth aktif' : 'Cetak browser'}</span>
            </button>
          ) : (
            <span className="px-2 text-xs text-muted-foreground">Mode cetak thermal browser</span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Button
            type="button"
            variant="secondary"
            loading={printingKind === 'receipt'}
            onClick={() => void handlePrint('receipt')}
            className="min-h-12 justify-start"
          >
            <PrinterIcon className="size-4" aria-hidden="true" />
            <span>Cetak nota ({paperWidth})</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            loading={printingKind === 'label'}
            onClick={() => void handlePrint('label')}
            className="min-h-12 justify-start"
          >
            <TagIcon className="size-4" aria-hidden="true" />
            <span>Label produksi ({paperWidth})</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadPdf}
            className="min-h-12 justify-start"
          >
            <FileDownIcon className="size-4" aria-hidden="true" />
            <span>PDF invoice</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            loading={sendWaMutation.isPending}
            disabled={!createdOrder.customerWhatsapp}
            onClick={() => void handleSendWhatsapp()}
            className="min-h-12 justify-start"
          >
            <MessageCircleIcon className="size-4" aria-hidden="true" />
            <span>{sendWaMutation.isPending ? 'Mengirim WA…' : 'Kirim nota WA'}</span>
          </Button>
        </div>
      </div>
    </ResponsiveModal>
  )
}
