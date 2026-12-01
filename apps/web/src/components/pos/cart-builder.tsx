import type { FragranceDTO, ServiceDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import {
  ClockIcon,
  MinusIcon,
  PlusIcon,
  SparklesIcon,
  TagIcon,
  Trash2Icon,
  TruckIcon,
  XIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { Textarea } from '@/components/ui/textarea'
import {
  useLaundryFragranceList,
  useLaundryServiceList,
  useValidateLaundryVoucher,
} from '@/hooks/api/useLaundryResources'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'
import { parseVoucherValidationResult } from './pos-api'
import type { PosCartLine, PosEstimate, PosVoucherState } from './pos-types'
import { formatJakartaDateTime, formatPosQuantity } from './pos-types'

export type CartBuilderProps = {
  outletId: string | null
  orderTimestamp: number
  lines: readonly PosCartLine[]
  voucher: PosVoucherState | null
  needsPickup: boolean
  needsDelivery: boolean
  note: string
  estimate: PosEstimate
  onAddService: (service: ServiceDTO) => void
  onChangeQuantity: (localId: string, nextQty: number) => void
  onChangeFragrance: (localId: string, fragranceId: string | null) => void
  onRemoveLine: (localId: string) => void
  onApplyVoucher: (voucher: PosVoucherState | null) => void
  onTogglePickup: (next: boolean) => void
  onToggleDelivery: (next: boolean) => void
  onChangeNote: (note: string) => void
}

function stepSizeForUnit(unit: string): number {
  return unit.toLowerCase() === 'kg' ? 0.5 : 1
}

function parseQuantityInput(raw: string): number | null {
  const normalized = raw.replace(',', '.').trim()
  if (!normalized) return null
  const num = Number(normalized)
  if (!Number.isFinite(num) || num <= 0) return null
  return Math.round(num * 100) / 100
}

export function CartBuilder({
  outletId,
  orderTimestamp,
  lines,
  voucher,
  needsPickup,
  needsDelivery,
  note,
  estimate,
  onAddService,
  onChangeQuantity,
  onChangeFragrance,
  onRemoveLine,
  onApplyVoucher,
  onTogglePickup,
  onToggleDelivery,
  onChangeNote,
}: CartBuilderProps) {
  const [serviceSearch, setServiceSearch] = useState('')
  const [voucherCodeInput, setVoucherCodeInput] = useState(voucher?.code ?? '')
  const [voucherFeedback, setVoucherFeedback] = useState<{
    tone: 'ok' | 'error'
    text: string
  } | null>(null)

  const servicesQuery = useLaundryServiceList({ limit: 100 })
  const fragrancesQuery = useLaundryFragranceList({ limit: 100 })
  const validateVoucherMutation = useValidateLaundryVoucher()

  const activeServices = useMemo(
    () => (servicesQuery.data?.items ?? []).filter((s) => s.isActive),
    [servicesQuery.data?.items],
  )
  const activeFragrances: readonly FragranceDTO[] = useMemo(
    () => (fragrancesQuery.data?.items ?? []).filter((f) => f.isActive),
    [fragrancesQuery.data?.items],
  )

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase()
    if (!q) return activeServices
    return activeServices.filter(
      (svc) => svc.name.toLowerCase().includes(q) || svc.unit.toLowerCase().includes(q),
    )
  }, [activeServices, serviceSearch])

  const fragranceOptions: readonly SelectOption<string>[] = useMemo(
    () => [
      { value: 'none', label: 'Tanpa parfum' },
      ...activeFragrances.map((f) => ({ value: f.id, label: f.name })),
    ],
    [activeFragrances],
  )

  const lineCountByServiceId = useMemo(() => {
    const map = new Map<string, number>()
    for (const line of lines) {
      map.set(line.service.id, (map.get(line.service.id) ?? 0) + line.quantity)
    }
    return map
  }, [lines])

  const handleValidateVoucher = async () => {
    const code = voucherCodeInput.trim().toUpperCase()
    if (!code) {
      onApplyVoucher(null)
      setVoucherFeedback(null)
      return
    }
    if (estimate.subtotal <= 0) {
      setVoucherFeedback({ tone: 'error', text: 'Pilih layanan terlebih dahulu.' })
      return
    }
    try {
      const raw = await validateVoucherMutation.mutateAsync({
        code,
        subtotal: estimate.subtotal,
        outletId,
      })
      const result = parseVoucherValidationResult(raw)
      if (!result.valid) {
        onApplyVoucher(null)
        setVoucherFeedback({ tone: 'error', text: result.message })
        return
      }
      onApplyVoucher({
        code,
        discountAmount: result.discountAmount,
        message: result.message,
      })
      setVoucherFeedback({
        tone: 'ok',
        text: `Hemat ${formatCurrency(result.discountAmount)}`,
      })
    } catch (error) {
      setVoucherFeedback({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Gagal memeriksa voucher.',
      })
    }
  }

  const estimatedReadyDate = useMemo(() => {
    if (estimate.maxEstimatedHours <= 0) return null
    return new Date(orderTimestamp + estimate.maxEstimatedHours * 3_600_000)
  }, [estimate.maxEstimatedHours, orderTimestamp])

  return (
    <section aria-labelledby="pos-cart-heading" className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="pos-cart-heading"
              className="font-display text-lg font-bold tracking-tight text-foreground"
            >
              Pilih layanan
            </h2>
            <p className="text-sm text-muted-foreground">
              Ketuk layanan untuk menambah ke keranjang.
            </p>
          </div>
          {lines.length > 0 ? <Badge variant="income">{lines.length} baris</Badge> : null}
        </div>

        <SearchInput
          value={serviceSearch}
          onChange={(e) => setServiceSearch(e.target.value)}
          placeholder="Cari layanan (kiloan, satuan, ekspres…)"
          aria-label="Cari layanan"
          className="h-11 text-base md:text-sm"
        />

        {servicesQuery.isPending ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, idx) => (
              <Skeleton key={idx} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : servicesQuery.error ? (
          <ErrorState
            title="Layanan belum bisa dimuat"
            description={
              servicesQuery.error instanceof Error
                ? servicesQuery.error.message
                : 'Coba muat ulang katalog layanan.'
            }
            onRetry={() => void servicesQuery.refetch()}
          />
        ) : filteredServices.length === 0 ? (
          <EmptyState
            icon={SparklesIcon}
            title="Belum ada layanan tersedia"
            description={
              serviceSearch
                ? `Tidak ada layanan cocok dengan "${serviceSearch}".`
                : 'Tambahkan layanan aktif di Data Inti terlebih dahulu.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredServices.map((service) => {
              const addedQty = lineCountByServiceId.get(service.id) ?? 0
              return (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => onAddService(service)}
                  className={cn(
                    'flex min-h-18 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-[0.98]',
                    addedQty > 0
                      ? 'border-[#163300] bg-secondary/50 shadow-xs dark:border-primary dark:bg-secondary/30'
                      : 'border-border bg-card shadow-[0_1px_2px_rgba(14,15,12,0.05)] hover:border-foreground/30',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-base font-semibold text-foreground md:text-sm">
                        {service.name}
                      </p>
                      {addedQty > 0 ? (
                        <span className="shrink-0 rounded-full bg-[#163300] px-2 py-0.5 text-xs font-semibold text-[#9fe870] tabular-nums dark:bg-primary dark:text-primary-foreground">
                          {formatPosQuantity(addedQty)} {service.unit}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground tabular-nums">
                      <span className="font-semibold text-foreground">
                        {formatCurrency(service.price)}
                      </span>
                      <span>/ {service.unit}</span>
                      <span className="inline-flex items-center gap-1 text-xs">
                        <ClockIcon className="size-3" aria-hidden="true" />
                        {service.estimatedHours} jam
                      </span>
                    </p>
                  </div>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
                    <PlusIcon className="size-4.5" aria-hidden="true" />
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {lines.length > 0 ? (
        <div className="space-y-3">
          <h3 className="font-display text-base font-bold text-foreground">Keranjang cucian</h3>
          <div className="space-y-3">
            {lines.map((line) => (
              <CartLineCard
                key={line.localId}
                line={line}
                fragranceOptions={fragranceOptions}
                onChangeQuantity={(qty) => onChangeQuantity(line.localId, qty)}
                onChangeFragrance={(fragranceId) => onChangeFragrance(line.localId, fragranceId)}
                onRemove={() => onRemoveLine(line.localId)}
              />
            ))}
          </div>
        </div>
      ) : null}

      <Card className="space-y-4 p-4">
        <div className="space-y-2">
          <label
            htmlFor="pos-voucher-input"
            className="flex items-center gap-1.5 text-sm font-semibold text-foreground"
          >
            <TagIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Kode voucher</span>
          </label>
          <div className="flex items-center gap-2">
            <Input
              id="pos-voucher-input"
              value={voucherCodeInput}
              onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
              placeholder="Masukkan kode promo"
              className="h-11 flex-1 text-base uppercase md:text-sm"
            />
            {voucher ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 shrink-0"
                onClick={() => {
                  setVoucherCodeInput('')
                  setVoucherFeedback(null)
                  onApplyVoucher(null)
                }}
              >
                <XIcon className="size-4" aria-hidden="true" />
                <span>Hapus</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                loading={validateVoucherMutation.isPending}
                onClick={() => void handleValidateVoucher()}
                className="min-h-11 shrink-0"
              >
                Terapkan
              </Button>
            )}
          </div>
          {voucherFeedback ? (
            <p
              role={voucherFeedback.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'text-sm font-medium',
                voucherFeedback.tone === 'error' ? 'text-expense' : 'text-income',
              )}
            >
              {voucherFeedback.text}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-2.5 border-t border-border/60 pt-3 sm:grid-cols-2">
          <LogisticToggleRow
            label="Jemput kurir"
            description="Kurir menjemput cucian pelanggan"
            checked={needsPickup}
            onToggle={() => onTogglePickup(!needsPickup)}
          />
          <LogisticToggleRow
            label="Antar kurir"
            description="Kurir mengantar cucian selesai"
            checked={needsDelivery}
            onToggle={() => onToggleDelivery(!needsDelivery)}
          />
        </div>

        <div className="space-y-1.5 border-t border-border/60 pt-3">
          <label htmlFor="pos-order-note" className="text-sm font-semibold text-foreground">
            Catatan pesanan (opsional)
          </label>
          <Textarea
            id="pos-order-note"
            value={note}
            onChange={(e) => onChangeNote(e.target.value)}
            placeholder="Pisahkan pakaian putih, jangan pakai pelembut, dll."
            rows={2}
            className="text-base md:text-sm"
          />
        </div>

        <div className="space-y-1.5 border-t border-border/60 pt-3 text-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Tanggal order</span>
            <span className="tabular-nums">{formatJakartaDateTime(new Date(orderTimestamp))}</span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Estimasi selesai</span>
            <span className="tabular-nums">
              {estimatedReadyDate ? formatJakartaDateTime(estimatedReadyDate) : '-'}
            </span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Subtotal</span>
            <Money amount={estimate.subtotal} />
          </div>
          {estimate.discountAmount > 0 ? (
            <div className="flex items-center justify-between text-income">
              <span>Diskon voucher</span>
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
          <div className="flex items-center justify-between pt-1 text-base font-bold text-foreground">
            <span>Estimasi harga</span>
            <Money amount={estimate.totalAmount} className="font-display text-lg font-extrabold" />
          </div>
        </div>
      </Card>
    </section>
  )
}

function CartLineCard({
  line,
  fragranceOptions,
  onChangeQuantity,
  onChangeFragrance,
  onRemove,
}: {
  line: PosCartLine
  fragranceOptions: readonly SelectOption<string>[]
  onChangeQuantity: (nextQty: number) => void
  onChangeFragrance: (fragranceId: string | null) => void
  onRemove: () => void
}) {
  const [draftInput, setDraftInput] = useState(formatPosQuantity(line.quantity))
  const [prevQuantity, setPrevQuantity] = useState(line.quantity)
  if (line.quantity !== prevQuantity) {
    setPrevQuantity(line.quantity)
    setDraftInput(formatPosQuantity(line.quantity))
  }

  const step = stepSizeForUnit(line.service.unit)
  const lineSubtotal = Math.round(line.quantity * line.service.price)

  const handleStep = (delta: number) => {
    const next = Math.max(step, Math.round((line.quantity + delta) * 100) / 100)
    onChangeQuantity(next)
  }

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-foreground">{line.service.name}</p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatCurrency(line.service.price)} / {line.service.unit}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Hapus ${line.service.name}`}
          className="size-11 shrink-0 text-muted-foreground hover:text-expense"
          onClick={onRemove}
        >
          <Trash2Icon className="size-4.5" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={`Kurangi jumlah ${line.service.name}`}
            className="size-11 shrink-0"
            onClick={() => handleStep(-step)}
          >
            <MinusIcon className="size-4" aria-hidden="true" />
          </Button>
          <Input
            type="text"
            inputMode="decimal"
            aria-label={`Jumlah ${line.service.name} (${line.service.unit})`}
            value={draftInput}
            onChange={(e) => {
              const raw = e.target.value
              setDraftInput(raw)
              const parsed = parseQuantityInput(raw)
              if (parsed !== null) {
                onChangeQuantity(parsed)
              }
            }}
            onBlur={() => {
              const parsed = parseQuantityInput(draftInput)
              if (parsed === null) {
                setDraftInput(formatPosQuantity(line.quantity))
              } else {
                setDraftInput(formatPosQuantity(parsed))
              }
            }}
            className="h-11 w-22 text-center text-base font-semibold tabular-nums md:text-sm"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={`Tambah jumlah ${line.service.name}`}
            className="size-11 shrink-0"
            onClick={() => handleStep(step)}
          >
            <PlusIcon className="size-4" aria-hidden="true" />
          </Button>
          <span className="pl-1 text-sm font-medium text-muted-foreground">
            {line.service.unit}
          </span>
        </div>

        <Money amount={lineSubtotal} className="font-display text-base font-bold" />
      </div>

      {fragranceOptions.length > 1 ? (
        <div className="flex items-center gap-2 pt-0.5">
          <span className="shrink-0 text-sm text-muted-foreground">Parfum</span>
          <div className="min-w-0 flex-1">
            <SimpleSelect
              options={fragranceOptions}
              value={line.fragranceId ?? 'none'}
              onValueChange={(value) => onChangeFragrance(value === 'none' ? null : value)}
              ariaLabel={`Pilih parfum untuk ${line.service.name}`}
              triggerClassName="h-11 text-base md:text-sm"
            />
          </div>
        </div>
      ) : null}
    </Card>
  )
}

function LogisticToggleRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string
  description: string
  checked: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={cn(
        'flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors active:scale-[0.99]',
        checked
          ? 'border-[#163300] bg-secondary/60 dark:border-primary dark:bg-secondary/35'
          : 'border-border bg-card hover:border-foreground/30',
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <TruckIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{label}</p>
          <p className="truncate text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors',
          checked ? 'bg-[#163300] dark:bg-primary' : 'bg-muted-foreground/30',
        )}
      >
        <span
          className={cn(
            'size-5 rounded-full bg-white shadow-xs transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </span>
    </button>
  )
}
