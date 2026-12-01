import type { PaymentMethodDTO, PaymentTimingDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import {
  BanknoteIcon,
  CheckCircle2Icon,
  ClockIcon,
  LandmarkIcon,
  QrCodeIcon,
  WalletIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { useLaundryPaymentMethodList } from '@/hooks/api/useLaundryResources'
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from '@/lib/format'
import { cn } from '@/lib/utils'
import { parsePaymentMethodOptions } from './pos-api'
import type { PosEstimate, PosPaymentDraft } from './pos-types'

const TIMING_OPTIONS: ReadonlyArray<{
  value: PaymentTimingDTO
  label: string
  description: string
  icon: typeof CheckCircle2Icon
}> = [
  {
    value: 'full_now',
    label: 'Lunasi saat ini',
    description: 'Tagihan langsung dibayar penuh di kasir.',
    icon: CheckCircle2Icon,
  },
  {
    value: 'down_payment',
    label: 'Down Payment (DP)',
    description: 'Bayar uang muka sekarang, sisa saat ambil.',
    icon: WalletIcon,
  },
  {
    value: 'pay_on_pickup',
    label: 'Bayar saat ambil',
    description: 'Tagihan dicatat belum dibayar hingga pengambilan.',
    icon: ClockIcon,
  },
]

const CHANNEL_OPTIONS: ReadonlyArray<{
  value: PaymentMethodDTO
  label: string
  icon: typeof BanknoteIcon
}> = [
  { value: 'cash', label: 'Cash', icon: BanknoteIcon },
  { value: 'transfer', label: 'Transfer', icon: LandmarkIcon },
  { value: 'qris', label: 'QRIS', icon: QrCodeIcon },
]

export type PaymentStepProps = {
  payment: PosPaymentDraft
  estimate: PosEstimate
  onChange: (next: PosPaymentDraft) => void
}

export function PaymentStep({ payment, estimate, onChange }: PaymentStepProps) {
  const paymentMethodsQuery = useLaundryPaymentMethodList({ limit: 100 })
  const methodOptions = useMemo(
    () => parsePaymentMethodOptions(paymentMethodsQuery.data?.items),
    [paymentMethodsQuery.data?.items],
  )

  const methodsForChannel = useMemo(
    () => methodOptions.filter((m) => m.channel === payment.channel),
    [methodOptions, payment.channel],
  )

  const selectedAccount = useMemo(
    () =>
      methodsForChannel.find((m) => m.id === payment.paymentMethodId) ??
      methodsForChannel[0] ??
      null,
    [methodsForChannel, payment.paymentMethodId],
  )

  const requiresPaymentNow = payment.timing !== 'pay_on_pickup'
  const payableNow =
    payment.timing === 'full_now' ? estimate.totalAmount : payment.downPaymentAmount
  const dpError =
    payment.timing === 'down_payment' && estimate.totalAmount > 0 && payment.downPaymentAmount <= 0
      ? 'Nominal DP harus lebih dari Rp 0.'
      : payment.timing === 'down_payment' && payment.downPaymentAmount >= estimate.totalAmount
        ? 'Untuk bayar penuh, pilih Lunasi saat ini.'
        : undefined

  const cashChange =
    payment.channel === 'cash' && payment.cashTendered > payableNow
      ? payment.cashTendered - payableNow
      : 0

  const handleSelectChannel = (channel: PaymentMethodDTO) => {
    const firstMatching = methodOptions.find((m) => m.channel === channel)
    onChange({
      ...payment,
      channel,
      paymentMethodId: firstMatching?.id ?? null,
    })
  }

  return (
    <section aria-labelledby="pos-payment-heading" className="space-y-5">
      <div>
        <h2
          id="pos-payment-heading"
          className="font-display text-lg font-bold tracking-tight text-foreground"
        >
          Pembayaran
        </h2>
        <p className="text-sm text-muted-foreground">
          Pilih waktu pembayaran dan metode yang digunakan pelanggan.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {TIMING_OPTIONS.map((option) => {
          const Icon = option.icon
          const selected = payment.timing === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                const defaultDp =
                  option.value === 'down_payment' && payment.downPaymentAmount <= 0
                    ? Math.max(1000, Math.round(estimate.totalAmount * 0.5))
                    : payment.downPaymentAmount
                onChange({
                  ...payment,
                  timing: option.value,
                  downPaymentAmount: defaultDp,
                })
              }}
              className={cn(
                'flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-[0.98]',
                selected
                  ? 'border-[#163300] bg-secondary/70 shadow-xs dark:border-primary dark:bg-secondary/40'
                  : 'border-border bg-card shadow-[0_1px_2px_rgba(14,15,12,0.05)] hover:border-foreground/30',
              )}
            >
              <span
                className={cn(
                  'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full',
                  selected
                    ? 'bg-[#163300] text-[#9fe870] dark:bg-primary dark:text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="size-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-base font-semibold text-foreground md:text-sm">{option.label}</p>
                <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
                  {option.description}
                </p>
              </div>
            </button>
          )
        })}
      </div>

      {requiresPaymentNow ? (
        <Card className="space-y-4 p-4">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-foreground">Metode pembayaran</p>
            <div className="grid grid-cols-3 gap-2.5">
              {CHANNEL_OPTIONS.map((ch) => {
                const Icon = ch.icon
                const selected = payment.channel === ch.value
                return (
                  <button
                    key={ch.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectChannel(ch.value)}
                    className={cn(
                      'flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-center transition-[transform,background-color,border-color] duration-150 active:scale-[0.97]',
                      selected
                        ? 'border-[#163300] bg-[#163300] text-[#9fe870] shadow-xs dark:border-primary dark:bg-primary dark:text-primary-foreground'
                        : 'border-border bg-card text-foreground hover:border-foreground/30',
                    )}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden="true" />
                    <span className="text-sm font-semibold">{ch.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {methodsForChannel.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Akun penerima</p>
              <div className="flex flex-wrap gap-2">
                {methodsForChannel.map((acc) => {
                  const active = selectedAccount?.id === acc.id
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChange({ ...payment, paymentMethodId: acc.id })}
                      className={cn(
                        'min-h-11 cursor-pointer rounded-xl border px-3.5 py-2 text-left text-sm transition-colors active:scale-[0.98]',
                        active
                          ? 'border-[#163300] bg-secondary/70 font-semibold text-foreground dark:border-primary dark:bg-secondary/40'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span>{acc.name}</span>
                      {acc.accountNumber ? (
                        <span className="ml-1.5 text-xs tabular-nums opacity-80">
                          · {acc.accountNumber}
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {payment.timing === 'down_payment' ? (
            <div className="space-y-2.5 border-t border-border/60 pt-3">
              <FormField label="Nominal Down Payment" required error={dpError}>
                <CurrencyInput
                  value={formatCurrencyInput(payment.downPaymentAmount)}
                  onValueChange={(formatted) => {
                    const digits = parseCurrencyInput(formatted)
                    onChange({
                      ...payment,
                      downPaymentAmount: digits ? Number(digits) : 0,
                    })
                  }}
                  placeholder="0"
                  className="h-11 text-base md:text-sm"
                />
              </FormField>

              {estimate.totalAmount > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  {[0.25, 0.5, 0.75].map((ratio) => {
                    const suggested = Math.max(1000, Math.round(estimate.totalAmount * ratio))
                    return (
                      <Button
                        key={ratio}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11"
                        onClick={() => onChange({ ...payment, downPaymentAmount: suggested })}
                      >
                        {Math.round(ratio * 100)}% ({formatCurrency(suggested)})
                      </Button>
                    )
                  })}
                </div>
              ) : null}

              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Sisa dibayar saat ambil</span>
                <Money amount={estimate.remainingAmount} className="font-semibold" />
              </div>
            </div>
          ) : null}

          {payment.channel === 'cash' ? (
            <div className="space-y-2.5 border-t border-border/60 pt-3">
              <FormField
                label="Uang tunai diterima (opsional)"
                helperText="Hitung kembalian otomatis."
              >
                <CurrencyInput
                  value={payment.cashTendered > 0 ? formatCurrencyInput(payment.cashTendered) : ''}
                  onValueChange={(formatted) => {
                    const digits = parseCurrencyInput(formatted)
                    onChange({
                      ...payment,
                      cashTendered: digits ? Number(digits) : 0,
                    })
                  }}
                  placeholder={formatCurrencyInput(payableNow)}
                  className="h-11 text-base md:text-sm"
                />
              </FormField>
              <div className="flex flex-wrap gap-2">
                {[payableNow, 50_000, 100_000]
                  .filter((amt, idx, arr) => amt > 0 && arr.indexOf(amt) === idx)
                  .map((amt) => (
                    <Button
                      key={amt}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 tabular-nums"
                      onClick={() => onChange({ ...payment, cashTendered: amt })}
                    >
                      {amt === payableNow ? 'Uang pas' : formatCurrency(amt)}
                    </Button>
                  ))}
              </div>
              {cashChange > 0 ? (
                <div className="flex items-center justify-between rounded-xl bg-income-soft px-3.5 py-2.5 text-sm font-semibold text-income">
                  <span>Kembalian</span>
                  <Money amount={cashChange} tone="income" className="font-bold" />
                </div>
              ) : null}
            </div>
          ) : (
            <div className="border-t border-border/60 pt-3">
              <FormField label="Kode referensi / catatan transfer (opsional)">
                <Input
                  value={payment.referenceCode}
                  onChange={(e) => onChange({ ...payment, referenceCode: e.target.value })}
                  placeholder="Contoh: REF-99281"
                  className="h-11 text-base md:text-sm"
                />
              </FormField>
            </div>
          )}
        </Card>
      ) : (
        <Card className="p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Tagihan saat pengambilan</span>
            <Money amount={estimate.totalAmount} className="font-display text-base font-bold" />
          </div>
        </Card>
      )}
    </section>
  )
}
