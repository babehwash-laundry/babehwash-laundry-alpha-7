import type { CustomerDTO, ServiceDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import { useSelector } from '@legendapp/state/react'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ReceiptTextIcon,
  RotateCcwIcon,
  StoreIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Money } from '@/components/ui/money'
import { EmptyState } from '@/components/ui/states'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import { validateVoucher } from '@/services/laundry/catalog'
import { useIsMobile } from '@/hooks/use-mobile'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'
import { outletStore } from '@/stores/outlet'
import { CartBuilder } from './cart-builder'
import { CustomerSelector } from './customer-selector'
import { ItemListingStep } from './item-listing-step'
import { PaymentStep } from './payment-step'
import { parseVoucherValidationResult, usePosOutletPricingList } from './pos-api'
import {
  POS_STEPS,
  computePosEstimate,
  formatJakartaDateTime,
  formatPosQuantity,
  type PosCartLine,
  type PosCreatedOrder,
  type PosDraftState,
  type PosItemEvidence,
  type PosOutletPricing,
  type PosPaymentDraft,
  type PosStepId,
  type PosVoucherState,
} from './pos-types'
import { ReceiptPreviewSheet } from './receipt-preview-sheet'

function createInitialPayment(): PosPaymentDraft {
  return {
    timing: 'full_now',
    channel: 'cash',
    paymentMethodId: null,
    downPaymentAmount: 0,
    cashTendered: 0,
    referenceCode: '',
  }
}

function createInitialDraft(): PosDraftState {
  return {
    customer: null,
    lines: [],
    voucher: null,
    needsPickup: false,
    needsDelivery: false,
    note: '',
    payment: createInitialPayment(),
  }
}

function makeLocalId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function revokeDraftPhotos(lines: readonly PosCartLine[]) {
  for (const line of lines) {
    for (const item of line.items) {
      if (item.photoPreviewUrl) {
        URL.revokeObjectURL(item.photoPreviewUrl)
      }
    }
  }
}

export function PosWorkspace() {
  const isMobile = useIsMobile()
  const activeOutletId = useSelector(outletStore.activeOutletId)
  const { data: laundryMe } = useLaundryMe()
  const outletPricingQuery = usePosOutletPricingList()

  const [step, setStep] = useState<PosStepId>('customer')
  const [draft, setDraft] = useState<PosDraftState>(createInitialDraft)
  const [orderTimestamp, setOrderTimestamp] = useState(() => Date.now())
  const [previewOpen, setPreviewOpen] = useState(false)
  const [createdOrder, setCreatedOrder] = useState<PosCreatedOrder | null>(null)
  const [stepNotice, setStepNotice] = useState<string | null>(null)

  const draftRef = useRef(draft)
  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setOrderTimestamp(Date.now())
    }, 30_000)
    return () => {
      window.clearInterval(timer)
      revokeDraftPhotos(draftRef.current.lines)
    }
  }, [])

  const activeOutlet: PosOutletPricing | null = useMemo(() => {
    const pricingList = outletPricingQuery.data ?? []
    const matchedPricing =
      pricingList.find((o) => o.id === activeOutletId) ?? pricingList[0] ?? null
    if (matchedPricing) return matchedPricing

    const meOutlets = laundryMe?.outlets ?? []
    const matchedMe = meOutlets.find((o) => o.id === activeOutletId) ?? meOutlets[0] ?? null
    if (!matchedMe) return null
    return {
      id: matchedMe.id,
      code: matchedMe.code,
      name: matchedMe.name,
      address: matchedMe.address,
      phone: matchedMe.phone,
      isActive: matchedMe.isActive,
      taxRateBps: 0,
      serviceFee: 0,
    }
  }, [activeOutletId, laundryMe?.outlets, outletPricingQuery.data])

  const estimate = useMemo(
    () =>
      computePosEstimate({
        lines: draft.lines,
        discountAmount: draft.voucher?.discountAmount ?? 0,
        taxRateBps: activeOutlet?.taxRateBps ?? 0,
        serviceFee: activeOutlet?.serviceFee ?? 0,
        payment: draft.payment,
      }),
    [
      activeOutlet?.serviceFee,
      activeOutlet?.taxRateBps,
      draft.lines,
      draft.payment,
      draft.voucher?.discountAmount,
    ],
  )

  // Re-validate applied voucher when cart subtotal changes
  const appliedVoucherCode = draft.voucher?.code ?? null
  useEffect(() => {
    if (!appliedVoucherCode || estimate.subtotal <= 0) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void validateVoucher({
        code: appliedVoucherCode,
        subtotal: estimate.subtotal,
        outletId: activeOutlet?.id ?? null,
      })
        .then((raw) => {
          if (cancelled) return
          const res = parseVoucherValidationResult(raw)
          setDraft((prev) => {
            if (!prev.voucher || prev.voucher.code !== appliedVoucherCode) return prev
            if (!res.valid) return { ...prev, voucher: null }
            if (prev.voucher.discountAmount === res.discountAmount) return prev
            return {
              ...prev,
              voucher: {
                code: appliedVoucherCode,
                discountAmount: res.discountAmount,
                message: res.message,
              },
            }
          })
        })
        .catch(() => undefined)
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [activeOutlet?.id, appliedVoucherCode, estimate.subtotal])

  const handleSelectCustomer = (customer: CustomerDTO) => {
    setStepNotice(null)
    setDraft((prev) => ({ ...prev, customer }))
  }

  const handleAddService = (service: ServiceDTO) => {
    setStepNotice(null)
    setDraft((prev) => {
      const existingIdx = prev.lines.findIndex((line) => line.service.id === service.id)
      if (existingIdx >= 0) {
        const nextLines = prev.lines.map((line, idx) =>
          idx === existingIdx
            ? { ...line, quantity: Math.round((line.quantity + 1) * 100) / 100 }
            : line,
        )
        return { ...prev, lines: nextLines }
      }
      return {
        ...prev,
        lines: [
          ...prev.lines,
          {
            localId: makeLocalId(),
            service,
            quantity: 1,
            fragranceId: null,
            items: [],
          },
        ],
      }
    })
  }

  const handleChangeQuantity = (localId: string, nextQty: number) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line) =>
        line.localId === localId ? { ...line, quantity: nextQty } : line,
      ),
    }))
  }

  const handleChangeFragrance = (localId: string, fragranceId: string | null) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => (line.localId === localId ? { ...line, fragranceId } : line)),
    }))
  }

  const handleRemoveLine = (localId: string) => {
    setDraft((prev) => {
      const target = prev.lines.find((line) => line.localId === localId)
      if (target) revokeDraftPhotos([target])
      const nextLines = prev.lines.filter((line) => line.localId !== localId)
      return {
        ...prev,
        lines: nextLines,
        voucher: nextLines.length === 0 ? null : prev.voucher,
      }
    })
  }

  const handleApplyVoucher = (voucher: PosVoucherState | null) => {
    setDraft((prev) => ({ ...prev, voucher }))
  }

  const handleAddItem = (
    lineLocalId: string,
    item: { masterItemId: string | null; name: string },
  ) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => {
        if (line.localId !== lineLocalId) return line
        const nextItem: PosItemEvidence = {
          localId: makeLocalId(),
          masterItemId: item.masterItemId,
          name: item.name,
          quantity: 1,
          note: '',
          photoFile: null,
          photoPreviewUrl: null,
          photoSizeBytes: null,
        }
        return { ...line, items: [...line.items, nextItem] }
      }),
    }))
  }

  const handleUpdateItem = (
    lineLocalId: string,
    itemLocalId: string,
    patch: Partial<PosItemEvidence>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => {
        if (line.localId !== lineLocalId) return line
        return {
          ...line,
          items: line.items.map((item) =>
            item.localId === itemLocalId ? { ...item, ...patch } : item,
          ),
        }
      }),
    }))
  }

  const handleRemoveItem = (lineLocalId: string, itemLocalId: string) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => {
        if (line.localId !== lineLocalId) return line
        return {
          ...line,
          items: line.items.filter((item) => item.localId !== itemLocalId),
        }
      }),
    }))
  }

  const handleResetOrder = () => {
    revokeDraftPhotos(draft.lines)
    setDraft(createInitialDraft())
    setCreatedOrder(null)
    setPreviewOpen(false)
    setStepNotice(null)
    setStep('customer')
  }

  const canSubmit = useMemo(() => {
    if (!activeOutlet?.id || !draft.customer || draft.lines.length === 0) return false
    if (draft.payment.timing === 'down_payment') {
      return (
        draft.payment.downPaymentAmount > 0 &&
        draft.payment.downPaymentAmount < estimate.totalAmount
      )
    }
    return true
  }, [activeOutlet?.id, draft.customer, draft.lines.length, draft.payment, estimate.totalAmount])

  const openPreview = () => {
    if (!draft.customer) {
      setStep('customer')
      setStepNotice('Pilih atau daftarkan pelanggan terlebih dahulu.')
      return
    }
    if (draft.lines.length === 0) {
      setStep('cart')
      setStepNotice('Tambahkan minimal satu layanan ke keranjang.')
      return
    }
    if (
      draft.payment.timing === 'down_payment' &&
      (draft.payment.downPaymentAmount <= 0 ||
        (estimate.totalAmount > 0 && draft.payment.downPaymentAmount >= estimate.totalAmount))
    ) {
      setStep('payment')
      setStepNotice('Periksa nominal Down Payment sebelum membuat nota.')
      return
    }
    setStepNotice(null)
    setPreviewOpen(true)
  }

  const stepIndex = POS_STEPS.findIndex((s) => s.id === step)

  const handleMobileNext = () => {
    setStepNotice(null)
    if (step === 'customer') {
      if (!draft.customer) {
        setStepNotice('Pilih pelanggan terlebih dahulu untuk lanjut.')
        return
      }
      setStep('cart')
      return
    }
    if (step === 'cart') {
      if (draft.lines.length === 0) {
        setStepNotice('Tambahkan minimal satu layanan sebelum lanjut.')
        return
      }
      setStep('payment')
      return
    }
    if (step === 'payment') {
      if (
        draft.payment.timing === 'down_payment' &&
        (draft.payment.downPaymentAmount <= 0 ||
          (estimate.totalAmount > 0 && draft.payment.downPaymentAmount >= estimate.totalAmount))
      ) {
        setStepNotice('Isi nominal DP lebih dari Rp 0 dan kurang dari total tagihan.')
        return
      }
      setStep('items')
      return
    }
    openPreview()
  }

  const handleMobileBack = () => {
    setStepNotice(null)
    if (stepIndex > 0) {
      const prevStep = POS_STEPS[stepIndex - 1]
      if (prevStep) setStep(prevStep.id)
    }
  }

  if (!activeOutlet && laundryMe && laundryMe.outlets.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={StoreIcon}
          title="Belum ada outlet aktif"
          description="Buat atau aktifkan minimal satu outlet terlebih dahulu untuk membuka kasir POS."
        />
      </div>
    )
  }

  const estimatedReadyDate =
    estimate.maxEstimatedHours > 0
      ? new Date(orderTimestamp + estimate.maxEstimatedHours * 3_600_000)
      : null

  return (
    <div className="mx-auto w-full max-w-6xl">
      {isMobile ? (
        <div className="pb-[calc(160px+env(safe-area-inset-bottom))]">
          <nav
            aria-label="Tahapan kasir"
            className="mb-4 flex scrollbar-none items-center gap-1.5 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
          >
            {POS_STEPS.map((item, idx) => {
              const active = item.id === step
              const completed =
                (item.id === 'customer' && Boolean(draft.customer)) ||
                (item.id === 'cart' && draft.lines.length > 0) ||
                (item.id === 'payment' && idx < stepIndex) ||
                (item.id === 'items' && draft.lines.some((l) => l.items.length > 0))
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => {
                    setStepNotice(null)
                    setStep(item.id)
                  }}
                  className={cn(
                    'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors active:scale-[0.97]',
                    active
                      ? 'border-[#163300] bg-[#163300] text-[#9fe870] dark:border-primary dark:bg-primary dark:text-primary-foreground'
                      : completed
                        ? 'border-border bg-secondary/60 text-foreground'
                        : 'border-border bg-card text-muted-foreground',
                  )}
                >
                  {completed && !active ? (
                    <CheckIcon className="size-3.5 text-income" aria-hidden="true" />
                  ) : null}
                  <span>{item.shortLabel}</span>
                </button>
              )
            })}
          </nav>

          {stepNotice ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-expense/30 bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense"
            >
              {stepNotice}
            </div>
          ) : null}

          {step === 'customer' ? (
            <CustomerSelector
              selectedCustomer={draft.customer}
              onSelectCustomer={handleSelectCustomer}
              onClearCustomer={() => setDraft((prev) => ({ ...prev, customer: null }))}
              onCustomerPickedAdvance={() => setStep('cart')}
            />
          ) : null}

          {step === 'cart' ? (
            <CartBuilder
              outletId={activeOutlet?.id ?? null}
              orderTimestamp={orderTimestamp}
              lines={draft.lines}
              voucher={draft.voucher}
              needsPickup={draft.needsPickup}
              needsDelivery={draft.needsDelivery}
              note={draft.note}
              estimate={estimate}
              onAddService={handleAddService}
              onChangeQuantity={handleChangeQuantity}
              onChangeFragrance={handleChangeFragrance}
              onRemoveLine={handleRemoveLine}
              onApplyVoucher={handleApplyVoucher}
              onTogglePickup={(next) => setDraft((prev) => ({ ...prev, needsPickup: next }))}
              onToggleDelivery={(next) => setDraft((prev) => ({ ...prev, needsDelivery: next }))}
              onChangeNote={(note) => setDraft((prev) => ({ ...prev, note }))}
            />
          ) : null}

          {step === 'payment' ? (
            <PaymentStep
              payment={draft.payment}
              estimate={estimate}
              onChange={(payment) => setDraft((prev) => ({ ...prev, payment }))}
            />
          ) : null}

          {step === 'items' ? (
            <ItemListingStep
              lines={draft.lines}
              onAddItem={handleAddItem}
              onUpdateItem={handleUpdateItem}
              onRemoveItem={handleRemoveItem}
            />
          ) : null}

          <div
            data-slot="pos-sticky-bottom-bar"
            className="fixed inset-x-0 bottom-[calc(3.4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-card/95 px-5 py-3 shadow-[0_-4px_14px_rgba(14,15,12,0.08)] backdrop-blur-sm"
          >
            <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">Estimasi total</p>
                <Money
                  amount={estimate.totalAmount}
                  align="left"
                  className="font-display text-lg font-extrabold"
                />
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {stepIndex > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    aria-label="Langkah sebelumnya"
                    onClick={handleMobileBack}
                    className="size-11 px-0"
                  >
                    <ArrowLeftIcon className="size-4.5" aria-hidden="true" />
                  </Button>
                ) : null}

                <Button type="button" onClick={handleMobileNext} className="min-h-11 px-4">
                  {step === 'items' ? (
                    <>
                      <ReceiptTextIcon className="size-4" aria-hidden="true" />
                      <span>Preview & submit</span>
                    </>
                  ) : (
                    <>
                      <span>Lanjut</span>
                      <ArrowRightIcon className="size-4" aria-hidden="true" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,1fr)_336px] lg:grid-cols-[minmax(0,1fr)_372px]">
          <div className="min-w-0 space-y-8">
            <CustomerSelector
              selectedCustomer={draft.customer}
              onSelectCustomer={handleSelectCustomer}
              onClearCustomer={() => setDraft((prev) => ({ ...prev, customer: null }))}
            />

            <div className="border-t border-border/70 pt-6">
              <CartBuilder
                outletId={activeOutlet?.id ?? null}
                orderTimestamp={orderTimestamp}
                lines={draft.lines}
                voucher={draft.voucher}
                needsPickup={draft.needsPickup}
                needsDelivery={draft.needsDelivery}
                note={draft.note}
                estimate={estimate}
                onAddService={handleAddService}
                onChangeQuantity={handleChangeQuantity}
                onChangeFragrance={handleChangeFragrance}
                onRemoveLine={handleRemoveLine}
                onApplyVoucher={handleApplyVoucher}
                onTogglePickup={(next) => setDraft((prev) => ({ ...prev, needsPickup: next }))}
                onToggleDelivery={(next) => setDraft((prev) => ({ ...prev, needsDelivery: next }))}
                onChangeNote={(note) => setDraft((prev) => ({ ...prev, note }))}
              />
            </div>

            <div className="border-t border-border/70 pt-6">
              <PaymentStep
                payment={draft.payment}
                estimate={estimate}
                onChange={(payment) => setDraft((prev) => ({ ...prev, payment }))}
              />
            </div>

            <div className="border-t border-border/70 pt-6">
              <ItemListingStep
                lines={draft.lines}
                onAddItem={handleAddItem}
                onUpdateItem={handleUpdateItem}
                onRemoveItem={handleRemoveItem}
              />
            </div>
          </div>

          <aside className="sticky top-20 space-y-3">
            <Card className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
                    Ringkasan nota
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {activeOutlet?.name ?? 'Outlet aktif'}
                  </p>
                </div>
                {draft.lines.length > 0 ? (
                  <Badge variant="income">{draft.lines.length} layanan</Badge>
                ) : null}
              </div>

              {stepNotice ? (
                <p
                  role="alert"
                  className="rounded-xl border border-expense/30 bg-expense-soft px-3 py-2 text-sm font-medium text-expense"
                >
                  {stepNotice}
                </p>
              ) : null}

              <div className="space-y-1 rounded-xl border border-border bg-muted/40 p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground">Pelanggan</p>
                {draft.customer ? (
                  <>
                    <p className="font-semibold text-foreground">{draft.customer.fullName}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {draft.customer.whatsappNumber}
                    </p>
                  </>
                ) : (
                  <p className="text-muted-foreground">Belum dipilih</p>
                )}
              </div>

              {draft.lines.length > 0 ? (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {draft.lines.map((line) => (
                    <div
                      key={line.localId}
                      className="flex items-start justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{line.service.name}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatPosQuantity(line.quantity)} {line.service.unit} x{' '}
                          {formatCurrency(line.service.price)}
                        </p>
                      </div>
                      <Money
                        amount={Math.round(line.quantity * line.service.price)}
                        className="shrink-0 text-sm font-semibold"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-2 text-sm text-muted-foreground">
                  Ketuk layanan di sebelah kiri untuk mulai mengisi nota.
                </p>
              )}

              <div className="space-y-1.5 border-t border-border/70 pt-3 text-sm">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Tanggal order</span>
                  <span className="text-xs tabular-nums">
                    {formatJakartaDateTime(new Date(orderTimestamp))}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Estimasi selesai</span>
                  <span className="text-xs tabular-nums">
                    {estimatedReadyDate ? formatJakartaDateTime(estimatedReadyDate) : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <Money amount={estimate.subtotal} />
                </div>
                {estimate.discountAmount > 0 ? (
                  <div className="flex items-center justify-between text-income">
                    <span>Diskon</span>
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
                <div className="flex items-center justify-between border-t border-border/70 pt-2">
                  <span className="text-base font-bold text-foreground">Estimasi total</span>
                  <Money
                    amount={estimate.totalAmount}
                    className="font-display text-xl font-extrabold"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  onClick={openPreview}
                  disabled={!canSubmit && Boolean(draft.customer && draft.lines.length > 0)}
                  className="min-h-12 w-full"
                >
                  <ReceiptTextIcon className="size-4" aria-hidden="true" />
                  <span>Preview & submit nota</span>
                </Button>

                {draft.customer || draft.lines.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetOrder}
                    className="min-h-11 w-full"
                  >
                    <RotateCcwIcon className="size-4" aria-hidden="true" />
                    <span>Reset transaksi</span>
                  </Button>
                ) : null}
              </div>
            </Card>
          </aside>
        </div>
      )}

      <ReceiptPreviewSheet
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        outlet={activeOutlet}
        orderTimestamp={orderTimestamp}
        draft={draft}
        estimate={estimate}
        createdOrder={createdOrder}
        onOrderCreated={(order) => setCreatedOrder(order)}
        onStartNewOrder={handleResetOrder}
      />
    </div>
  )
}
