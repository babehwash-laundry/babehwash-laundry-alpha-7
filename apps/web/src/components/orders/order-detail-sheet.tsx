import {
  ORDER_STATUS_LIST,
  PAYMENT_METHOD_LIST,
  type OrderStatusDTO,
  type PaymentMethodDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  CircleIcon,
  FileDownIcon,
  MessageCircleIcon,
  PencilIcon,
  PrinterIcon,
  Trash2Icon,
  WalletIcon,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Money } from '@/components/ui/money'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { ErrorState, StatusNotice } from '@/components/ui/states'
import { Textarea } from '@/components/ui/textarea'
import {
  useAddLaundryOrderPayment,
  useRequestLaundryOrderDeletion,
  useSendLaundryOrderWhatsapp,
  useUpdateLaundryOrder,
} from '@/hooks/api/useLaundryResources'
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from '@/lib/format'
import { OrderItemPhotoRow } from './order-item-photo'
import { useExtendedOrderDetail } from './orders-queries'
import { printOrderInvoicePdf, printOrderThermalReceipt } from './order-receipt-actions'
import {
  formatOrderDateTime,
  getRemainingAmount,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
  PAYMENT_TIMING_LABEL,
  PRODUCTION_STEP_LABEL,
  type ExtendedOrderDetail,
} from './orders-types'

export type OrderSheetMode = 'detail' | 'payment' | 'edit' | 'delete-request'

export type OrderDetailSheetProps = {
  orderId: string | null
  initialMode?: 'detail' | 'payment'
  onOpenChange: (open: boolean) => void
  onNotice: (notice: { tone: 'ok' | 'error'; text: string; detail?: string }) => void
}

const PAYMENT_METHOD_OPTIONS: ReadonlyArray<SelectOption<PaymentMethodDTO>> =
  PAYMENT_METHOD_LIST.map((method) => ({
    value: method,
    label: PAYMENT_METHOD_LABEL[method],
  }))

const EDITABLE_STATUS_OPTIONS: ReadonlyArray<SelectOption<OrderStatusDTO>> =
  ORDER_STATUS_LIST.filter((status) => status !== 'cancelled').map((status) => ({
    value: status,
    label: ORDER_STATUS_META[status].label,
  }))

function toEditableStatus(status: string): OrderStatusDTO {
  if ((ORDER_STATUS_LIST as readonly string[]).includes(status)) {
    return status as OrderStatusDTO
  }
  if (status === 'ready_for_pickup' || status === 'ready_for_delivery') {
    return 'ready'
  }
  return 'received'
}

/** Responsive bottom-sheet/dialog for order detail, settlement, edit, WA, print, and deletion request. */
export function OrderDetailSheet({
  orderId,
  initialMode = 'detail',
  onOpenChange,
  onNotice,
}: OrderDetailSheetProps) {
  const detailQuery = useExtendedOrderDetail(orderId)
  const addPaymentMutation = useAddLaundryOrderPayment()
  const updateOrderMutation = useUpdateLaundryOrder()
  const sendWaMutation = useSendLaundryOrderWhatsapp()
  const deleteRequestMutation = useRequestLaundryOrderDeletion()

  const [mode, setMode] = useState<OrderSheetMode>(initialMode)
  const [sheetNotice, setSheetNotice] = useState<{
    tone: 'ok' | 'error'
    text: string
    detail?: string
  } | null>(null)

  const [payMethod, setPayMethod] = useState<PaymentMethodDTO>('cash')
  const [payAmountDraft, setPayAmountDraft] = useState<string | null>(null)
  const [payError, setPayError] = useState<string | null>(null)

  const [editStatusDraft, setEditStatusDraft] = useState<OrderStatusDTO | null>(null)
  const [editNoteDraft, setEditNoteDraft] = useState<string | null>(null)
  const [editError, setEditError] = useState<string | null>(null)

  const [deleteReason, setDeleteReason] = useState('')
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const order = detailQuery.data

  const isMutating =
    addPaymentMutation.isPending ||
    updateOrderMutation.isPending ||
    sendWaMutation.isPending ||
    deleteRequestMutation.isPending

  const orderCode = order ? (order.orderNumber ?? order.code) : 'Detail transaksi'
  const remainingAmount = order ? getRemainingAmount(order) : 0
  const isCancelled = order?.status === 'cancelled'

  const payAmountInput =
    payAmountDraft ?? (remainingAmount > 0 ? formatCurrencyInput(remainingAmount) : '')
  const editStatus = editStatusDraft ?? (order ? toEditableStatus(order.status) : 'received')
  const editNote = editNoteDraft ?? order?.note ?? ''

  const sheetTitleMap: Record<OrderSheetMode, string> = {
    detail: orderCode,
    payment: `Pelunasan ${orderCode}`,
    edit: `Ubah ${orderCode}`,
    'delete-request': `Ajukan hapus ${orderCode}`,
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isMutating) return
    onOpenChange(nextOpen)
  }

  const handleSendWhatsapp = async () => {
    if (!order) return
    setSheetNotice(null)
    try {
      const result = await sendWaMutation.mutateAsync(order.id)
      if (result.success) {
        setSheetNotice({
          tone: 'ok',
          text: 'Nota WhatsApp berhasil dikirim',
          detail: result.messageId ? `ID pesan: ${result.messageId}` : undefined,
        })
      } else {
        setSheetNotice({
          tone: 'error',
          text: 'Gagal mengirim nota WhatsApp',
          detail: result.error ?? undefined,
        })
      }
    } catch (error) {
      setSheetNotice({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Gagal mengirim nota WhatsApp.',
      })
    }
  }

  const handleSubmitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!order) return
    setPayError(null)
    const parsedDigits = parseCurrencyInput(payAmountInput)
    const amount = parsedDigits ? Number(parsedDigits) : 0
    if (!Number.isInteger(amount) || amount < 1) {
      setPayError('Masukkan nominal pembayaran minimal Rp 1.')
      return
    }

    try {
      await addPaymentMutation.mutateAsync({
        id: order.id,
        body: { method: payMethod, amount },
      })
      await detailQuery.refetch()
      setPayAmountDraft(null)
      setMode('detail')
      const message = `Pembayaran ${formatCurrency(amount)} dicatat`
      setSheetNotice({ tone: 'ok', text: message })
      onNotice({ tone: 'ok', text: `${message} untuk ${orderCode}` })
    } catch (error) {
      setPayError(error instanceof Error ? error.message : 'Gagal mencatat pembayaran.')
    }
  }

  const handleSubmitEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!order) return
    setEditError(null)
    const trimmedNote = editNote.trim()

    try {
      await updateOrderMutation.mutateAsync({
        id: order.id,
        body: {
          status: editStatus,
          note: trimmedNote.length > 0 ? trimmedNote : null,
        },
      })
      await detailQuery.refetch()
      setEditStatusDraft(null)
      setEditNoteDraft(null)
      setMode('detail')
      setSheetNotice({ tone: 'ok', text: 'Perubahan transaksi disimpan' })
      onNotice({ tone: 'ok', text: `Transaksi ${orderCode} diperbarui` })
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Gagal menyimpan perubahan.')
    }
  }

  const handleSubmitDeleteRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!order) return
    setDeleteError(null)
    const trimmedReason = deleteReason.trim()
    if (trimmedReason.length < 3) {
      setDeleteError('Alasan pengajuan hapus minimal 3 karakter.')
      return
    }

    try {
      await deleteRequestMutation.mutateAsync({
        id: order.id,
        reason: trimmedReason,
      })
      onOpenChange(false)
      onNotice({
        tone: 'ok',
        text: `Pengajuan hapus ${orderCode} dikirim`,
        detail: 'Menunggu persetujuan owner atau admin.',
      })
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : 'Gagal mengirim pengajuan hapus transaksi.',
      )
    }
  }

  const handlePrintThermal = (targetOrder: ExtendedOrderDetail) => {
    const ok = printOrderThermalReceipt(targetOrder)
    if (!ok) {
      setSheetNotice({ tone: 'error', text: 'Gagal membuka jendela cetak struk.' })
    }
  }

  const handlePrintPdf = (targetOrder: ExtendedOrderDetail) => {
    const ok = printOrderInvoicePdf(targetOrder)
    if (!ok) {
      setSheetNotice({ tone: 'error', text: 'Gagal membuka pratinjau invoice PDF.' })
    }
  }

  let bodyContent = null
  let footerContent = null

  if (detailQuery.isLoading) {
    bodyContent = (
      <div className="space-y-4 py-2" role="status" aria-label="Memuat detail transaksi">
        <div className="h-24 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />
        <div className="h-32 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />
        <div className="h-20 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />
      </div>
    )
  } else if (detailQuery.isError || !order) {
    bodyContent = (
      <ErrorState
        title="Detail transaksi gagal dimuat"
        description={
          detailQuery.error instanceof Error
            ? detailQuery.error.message
            : 'Data transaksi tidak tersedia.'
        }
        onRetry={() => void detailQuery.refetch()}
      />
    )
  } else if (mode === 'payment') {
    bodyContent = (
      <form
        id="order-settlement-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmitPayment(event)}
      >
        <FormErrorAlert message={payError} />

        <div className="rounded-xl border border-border bg-muted/40 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Sisa tagihan</span>
            <Money amount={remainingAmount} className="text-base font-bold" />
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Total transaksi</span>
            <Money amount={order.totalAmount ?? order.total} className="text-sm" />
          </div>
        </div>

        <FormField label="Metode pembayaran" htmlFor="settlement-method" required>
          <SimpleSelect
            id="settlement-method"
            ariaLabel="Metode pembayaran"
            options={PAYMENT_METHOD_OPTIONS}
            value={payMethod}
            disabled={addPaymentMutation.isPending}
            onValueChange={setPayMethod}
          />
        </FormField>

        <FormField
          label="Nominal pembayaran"
          htmlFor="settlement-amount"
          required
          helperText={
            remainingAmount > 0
              ? `Maksimal sisa tagihan ${formatCurrency(remainingAmount)}.`
              : undefined
          }
        >
          <CurrencyInput
            id="settlement-amount"
            value={payAmountInput}
            disabled={addPaymentMutation.isPending}
            onValueChange={setPayAmountDraft}
            endAddon={
              remainingAmount > 0 ? (
                <button
                  type="button"
                  onClick={() => setPayAmountDraft(formatCurrencyInput(remainingAmount))}
                  className="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  Lunas
                </button>
              ) : undefined
            }
          />
        </FormField>
      </form>
    )

    footerContent = (
      <div className="mobile-stack-reverse flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={addPaymentMutation.isPending}
          className="min-h-11 sm:min-h-10"
          onClick={() => {
            setPayError(null)
            setMode('detail')
          }}
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          Kembali
        </Button>
        <Button
          type="submit"
          form="order-settlement-form"
          loading={addPaymentMutation.isPending}
          className="min-h-11 sm:min-h-10"
        >
          Simpan pelunasan
        </Button>
      </div>
    )
  } else if (mode === 'edit') {
    bodyContent = (
      <form
        id="order-edit-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmitEdit(event)}
      >
        <FormErrorAlert message={editError} />

        <FormField label="Status pesanan" htmlFor="order-edit-status" required>
          <SimpleSelect
            id="order-edit-status"
            ariaLabel="Status pesanan"
            options={EDITABLE_STATUS_OPTIONS}
            value={editStatus}
            disabled={updateOrderMutation.isPending}
            onValueChange={setEditStatusDraft}
          />
        </FormField>

        <FormField
          label="Catatan transaksi"
          htmlFor="order-edit-note"
          helperText="Opsional, maksimal 1000 karakter."
        >
          <Textarea
            id="order-edit-note"
            value={editNote}
            maxLength={1000}
            disabled={updateOrderMutation.isPending}
            placeholder="Catatan khusus pelanggan atau pencucian…"
            className="text-base md:text-sm"
            onChange={(event) => setEditNoteDraft(event.target.value)}
          />
        </FormField>
      </form>
    )

    footerContent = (
      <div className="mobile-stack-reverse flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={updateOrderMutation.isPending}
          className="min-h-11 sm:min-h-10"
          onClick={() => {
            setEditError(null)
            setMode('detail')
          }}
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          Kembali
        </Button>
        <Button
          type="submit"
          form="order-edit-form"
          loading={updateOrderMutation.isPending}
          className="min-h-11 sm:min-h-10"
        >
          Simpan perubahan
        </Button>
      </div>
    )
  } else if (mode === 'delete-request') {
    bodyContent = (
      <form
        id="order-delete-request-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmitDeleteRequest(event)}
      >
        <FormErrorAlert message={deleteError} />

        <div className="rounded-xl border border-expense/30 bg-expense-soft p-3.5 text-sm text-expense">
          <p className="font-semibold">Perlu persetujuan owner atau admin</p>
          <p className="mt-1 opacity-90">
            Jika disetujui, transaksi akan dibatalkan dan stok bahan yang terpotong otomatis
            dikembalikan ke inventori.
          </p>
        </div>

        <FormField
          label="Alasan penghapusan"
          htmlFor="order-delete-reason"
          required
          helperText={`${deleteReason.trim().length}/500 karakter (minimal 3 karakter).`}
        >
          <Textarea
            id="order-delete-reason"
            value={deleteReason}
            maxLength={500}
            disabled={deleteRequestMutation.isPending}
            placeholder="Jelaskan alasan pengajuan hapus transaksi ini…"
            className="text-base md:text-sm"
            onChange={(event) => setDeleteReason(event.target.value)}
          />
        </FormField>
      </form>
    )

    footerContent = (
      <div className="mobile-stack-reverse flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={deleteRequestMutation.isPending}
          className="min-h-11 sm:min-h-10"
          onClick={() => {
            setDeleteError(null)
            setMode('detail')
          }}
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          Batal
        </Button>
        <Button
          type="submit"
          variant="destructive"
          form="order-delete-request-form"
          loading={deleteRequestMutation.isPending}
          className="min-h-11 sm:min-h-10"
        >
          Kirim pengajuan hapus
        </Button>
      </div>
    )
  } else {
    const grandTotal = order.totalAmount ?? order.total
    const discount = order.discountAmount ?? order.discount
    const statusMeta = ORDER_STATUS_META[order.status]

    bodyContent = (
      <div className="flex flex-col gap-5">
        {sheetNotice ? (
          <StatusNotice
            tone={sheetNotice.tone}
            text={sheetNotice.text}
            detail={sheetNotice.detail}
            onDismiss={() => setSheetNotice(null)}
          />
        ) : null}

        {/* Customer & Status Summary */}
        <section className="rounded-xl border border-border bg-muted/30 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[15px] font-semibold text-foreground md:text-sm">
                {order.customerName}
              </p>
              {order.customerWhatsapp ? (
                <p className="text-sm text-muted-foreground tabular-nums">
                  {order.customerWhatsapp}
                </p>
              ) : null}
              {order.customerAddress ? (
                <p className="mt-0.5 text-sm text-muted-foreground">{order.customerAddress}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              <StatusBadge status={order.paymentStatus} />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3 text-sm">
            <div>
              <span className="text-muted-foreground">Masuk: </span>
              <span className="font-medium tabular-nums">
                {formatOrderDateTime(order.orderDate ?? order.createdAt)}
              </span>
            </div>
            {order.estimatedReadyAt ? (
              <div>
                <span className="text-muted-foreground">Estimasi: </span>
                <span className="font-medium tabular-nums">
                  {formatOrderDateTime(order.estimatedReadyAt)}
                </span>
              </div>
            ) : null}
            {order.outletName ? (
              <div>
                <span className="text-muted-foreground">Outlet: </span>
                <span className="font-medium">{order.outletName}</span>
              </div>
            ) : null}
            {order.storageRack ? (
              <div>
                <span className="text-muted-foreground">Rak: </span>
                <span className="font-medium">{order.storageRack}</span>
              </div>
            ) : null}
          </div>

          {order.needsPickup || order.needsDelivery ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {order.needsPickup ? <Badge variant="capital">Perlu jemput</Badge> : null}
              {order.needsDelivery ? <Badge variant="capital">Perlu antar</Badge> : null}
            </div>
          ) : null}
        </section>

        {/* Services & Item Evidence Photos */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold text-foreground">Layanan & bukti item</h3>
          <div className="space-y-2.5">
            {order.lines.map((line, index) => (
              <div
                key={line.id ?? `${line.serviceId}-${index}`}
                className="rounded-xl border border-border bg-card p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-foreground md:text-sm">
                      {line.serviceName ?? 'Layanan'}
                    </p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {line.quantity} {line.serviceUnit ?? 'unit'} ×{' '}
                      {formatCurrency(line.unitPrice)}
                      {line.fragranceName ? ` · Parfum ${line.fragranceName}` : ''}
                    </p>
                  </div>
                  <Money amount={line.subtotal} className="shrink-0 font-semibold" />
                </div>

                {line.items.length > 0 ? (
                  <div className="mt-3 space-y-2 border-t border-border/60 pt-2.5">
                    {line.items.map((item, itemIdx) => (
                      <OrderItemPhotoRow
                        key={item.id ?? `${item.name}-${itemIdx}`}
                        orderId={order.id}
                        item={item}
                        canEdit={!isCancelled}
                        onPhotoUploaded={() => void detailQuery.refetch()}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        {/* Financial Breakdown & Payment History */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold text-foreground">Rincian pembayaran</h3>
          <div className="rounded-xl border border-border bg-card p-3.5 text-sm">
            <div className="space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Skema bayar</span>
                <span className="font-medium">{PAYMENT_TIMING_LABEL[order.paymentTiming]}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Subtotal</span>
                <Money amount={order.subtotal} />
              </div>
              {discount > 0 ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">
                    Diskon{order.voucherCode ? ` (${order.voucherCode})` : ''}
                  </span>
                  <span className="font-medium text-income tabular-nums">
                    -{formatCurrency(discount)}
                  </span>
                </div>
              ) : null}
              {order.taxAmount > 0 ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Pajak</span>
                  <Money amount={order.taxAmount} />
                </div>
              ) : null}
              {order.serviceFee > 0 ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Biaya layanan</span>
                  <Money amount={order.serviceFee} />
                </div>
              ) : null}
              <div className="flex justify-between gap-2 border-t border-border/60 pt-2 text-[15px] font-bold">
                <span>Total</span>
                <Money amount={grandTotal} className="font-bold" />
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Sudah dibayar</span>
                <Money amount={order.paidAmount} tone="income" />
              </div>
              {remainingAmount > 0 && !isCancelled ? (
                <div className="flex justify-between gap-2 font-semibold text-due">
                  <span>Sisa tagihan</span>
                  <Money amount={remainingAmount} className="font-bold text-due" />
                </div>
              ) : null}
            </div>

            {order.payments.length > 0 ? (
              <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Riwayat pembayaran
                </p>
                {order.payments.map((payment, idx) => (
                  <div
                    key={payment.id ?? `${payment.method}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {PAYMENT_METHOD_LABEL[payment.method]}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatOrderDateTime(payment.paidAt)}
                        {payment.referenceCode ? ` · ${payment.referenceCode}` : ''}
                      </p>
                    </div>
                    <Money amount={payment.amount} tone="income" className="font-semibold" />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        {/* Production Steps Summary */}
        {order.productionSteps.length > 0 ? (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">Checklist produksi</h3>
            <div className="rounded-xl border border-border bg-card p-3.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {order.productionSteps.map((step) => (
                  <div key={step.id} className="flex items-start gap-2 text-sm">
                    {step.isDone ? (
                      <CheckCircle2Icon
                        className="mt-0.5 size-4 shrink-0 text-income"
                        aria-hidden="true"
                      />
                    ) : (
                      <CircleIcon
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p
                        className={
                          step.isDone ? 'font-medium text-foreground' : 'text-muted-foreground'
                        }
                      >
                        {PRODUCTION_STEP_LABEL[step.stepKey] ?? step.stepKey}
                      </p>
                      {step.isDone && step.completedByName ? (
                        <p className="text-xs text-muted-foreground">
                          {step.completedByName}
                          {step.completedAt ? ` · ${formatOrderDateTime(step.completedAt)}` : ''}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {order.note ? (
          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-foreground">Catatan</h3>
            <p className="rounded-xl border border-border bg-muted/30 p-3 text-sm text-foreground">
              {order.note}
            </p>
          </section>
        ) : null}

        {/* Actions Section */}
        <section className="space-y-2.5 border-t border-border/60 pt-3">
          {remainingAmount > 0 && !isCancelled ? (
            <Button
              type="button"
              variant="default"
              className="min-h-11 w-full"
              onClick={() => setMode('payment')}
            >
              <WalletIcon className="size-4" aria-hidden="true" />
              Pelunasan ({formatCurrency(remainingAmount)})
            </Button>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              loading={sendWaMutation.isPending}
              disabled={!order.customerWhatsapp}
              className="min-h-11"
              onClick={() => void handleSendWhatsapp()}
            >
              <MessageCircleIcon className="size-4" aria-hidden="true" />
              Kirim WA
            </Button>

            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => handlePrintThermal(order)}
            >
              <PrinterIcon className="size-4" aria-hidden="true" />
              Cetak struk
            </Button>

            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => handlePrintPdf(order)}
            >
              <FileDownIcon className="size-4" aria-hidden="true" />
              Invoice PDF
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isCancelled}
              className="min-h-11"
              onClick={() => setMode('edit')}
            >
              <PencilIcon className="size-4" aria-hidden="true" />
              Ubah
            </Button>
          </div>

          {!isCancelled ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full text-expense hover:border-expense/40 hover:text-expense"
              onClick={() => setMode('delete-request')}
            >
              <Trash2Icon className="size-4" aria-hidden="true" />
              Ajukan hapus transaksi
            </Button>
          ) : null}
        </section>
      </div>
    )
  }

  return (
    <ResponsiveModal
      open={orderId !== null}
      title={sheetTitleMap[mode]}
      description={
        mode === 'detail' && order
          ? `${order.customerName} · ${formatOrderDateTime(order.orderDate ?? order.createdAt)}`
          : undefined
      }
      dismissible={!isMutating}
      className="max-w-2xl"
      footer={footerContent}
      onOpenChange={handleOpenChange}
    >
      {bodyContent}
    </ResponsiveModal>
  )
}
