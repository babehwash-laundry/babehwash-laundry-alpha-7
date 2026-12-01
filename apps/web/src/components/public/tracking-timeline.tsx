import { Link } from '@tanstack/react-router'
import { CheckIcon, ClockIcon, MapPinIcon, RefreshCwIcon, SearchXIcon } from 'lucide-react'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import {
  formatTrackingDateTime,
  getOrderStatusMeta,
  getPaymentStatusMeta,
  getProductionStepLabel,
  type PublicTrackingDTO,
} from '@/components/public/order-tracking-api'

/**
 * Zero-CLS skeleton matching the exact proportions of the loaded order tracking screen.
 */
export function TrackingTimelineSkeleton() {
  return (
    <div role="status" aria-label="Memuat status pesanan" aria-busy="true" className="space-y-4">
      <Card className="overflow-hidden border-[#163300] bg-[#163300] p-5 text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-4 w-28 rounded-lg bg-white/20" />
            <Skeleton className="h-7 w-48 rounded-lg bg-white/20" />
          </div>
          <Skeleton className="h-7 w-24 rounded-full bg-white/20" />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Skeleton className="h-7 w-28 rounded-full bg-white/20" />
          <Skeleton className="h-7 w-32 rounded-full bg-white/20" />
        </div>
        <div className="mt-4 border-t border-white/15 pt-3.5">
          <Skeleton className="h-4 w-56 rounded-lg bg-white/20" />
        </div>
      </Card>

      <Card className="p-5">
        <Skeleton className="h-6 w-40 rounded-lg" />
        <div className="mt-4 space-y-4">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex items-start gap-3.5">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                <Skeleton className="h-4 w-36 rounded-lg" />
                <Skeleton className="h-3.5 w-28 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-full rounded-xl" />
        <Skeleton className="h-11 w-full rounded-xl" />
      </div>
    </div>
  )
}

export type TrackingNotFoundProps = {
  orderNumber: string
  onOpenScanner: () => void
}

export function TrackingNotFoundCard({ orderNumber, onOpenScanner }: TrackingNotFoundProps) {
  return (
    <Card className="p-6 text-center">
      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <SearchXIcon className="size-6" aria-hidden="true" />
      </div>
      <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
        Pesanan tidak ditemukan
      </h1>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        Nomor order <span className="font-mono font-semibold text-foreground">{orderNumber}</span>{' '}
        belum terdaftar atau sudah tidak aktif. Periksa kembali kode pada struk Anda.
      </p>
      <div className="mt-5 flex flex-col gap-3">
        <Link to="/" className={cn(buttonVariants({ variant: 'default' }), 'h-11 w-full')}>
          Cari nomor order lain
        </Link>
        <Button type="button" variant="outline" className="h-11 w-full" onClick={onOpenScanner}>
          Pindai QR struk
        </Button>
      </div>
    </Card>
  )
}

export type TrackingResultViewProps = {
  data: PublicTrackingDTO
  isRefetching: boolean
  onRefresh: () => void
  onOpenScanner: () => void
}

/**
 * Displays safe public order metadata (no customer PII) and the vertical production timeline.
 */
export function TrackingResultView({
  data,
  isRefetching,
  onRefresh,
  onOpenScanner,
}: TrackingResultViewProps) {
  const orderMeta = getOrderStatusMeta(data.status)
  const paymentMeta = getPaymentStatusMeta(data.paymentStatus)
  const estimatedText = formatTrackingDateTime(data.estimatedReadyAt)
  const completedCount = data.stepList.filter((step) => step.isDone).length
  const totalSteps = data.stepList.length
  const firstPendingIndex = data.stepList.findIndex((step) => !step.isDone)
  const isCancelled = data.status.trim().toLowerCase() === 'cancelled'

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden border-[#163300] bg-[#163300] p-5 text-white dark:border-[#9fe870]/25">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#d3f2c0]">Nomor order</p>
            <h1 className="mt-0.5 font-mono text-xl font-bold tracking-tight break-all text-white tabular-nums">
              {data.orderNumber}
            </h1>
          </div>
          <Badge variant={orderMeta.tone} className="shrink-0">
            {orderMeta.label}
          </Badge>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <StatusBadge status={paymentMeta.status} label={paymentMeta.label} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-sm font-medium text-white">
            <MapPinIcon className="size-3.5 shrink-0 text-[#9fe870]" aria-hidden="true" />
            <span>{data.outletName}</span>
          </span>
        </div>

        <div className="mt-4 space-y-2 border-t border-white/15 pt-3.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[#d3f2c0]">Estimasi selesai</span>
            <span className="font-semibold text-white tabular-nums">
              {estimatedText ?? 'Menunggu konfirmasi outlet'}
            </span>
          </div>
          {data.serviceNameList.length > 0 ? (
            <div className="flex items-start justify-between gap-3">
              <span className="shrink-0 text-[#d3f2c0]">Layanan</span>
              <span className="text-right font-medium text-white">
                {data.serviceNameList.join(', ')}
              </span>
            </div>
          ) : null}
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
            Tahap produksi
          </h2>
          {totalSteps > 0 ? (
            <span className="text-sm font-semibold text-muted-foreground tabular-nums">
              {completedCount}/{totalSteps} selesai
            </span>
          ) : null}
        </div>

        {totalSteps === 0 ? (
          <div className="mt-4 rounded-xl bg-muted/60 px-4 py-3.5 text-sm leading-relaxed text-muted-foreground">
            Pesanan sudah diterima dan menunggu penjadwalan proses produksi di outlet.
          </div>
        ) : (
          <ol className="mt-4 space-y-0" aria-label="Linimasa tahap produksi">
            {data.stepList.map((step, index) => {
              const isLast = index === data.stepList.length - 1
              const isCurrent = !isCancelled && !step.isDone && index === firstPendingIndex
              const completedLabel = formatTrackingDateTime(step.completedAt)

              return (
                <li
                  key={`${step.stepKey}-${index}`}
                  className="relative flex gap-3.5 pb-5 last:pb-0"
                >
                  {!isLast ? (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute top-8 bottom-0 left-4 w-px -translate-x-1/2',
                        step.isDone ? 'bg-[#163300] dark:bg-primary/60' : 'bg-border',
                      )}
                    />
                  ) : null}

                  <span
                    aria-hidden="true"
                    className={cn(
                      'relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                      step.isDone
                        ? 'bg-[#163300] text-[#9fe870] dark:bg-primary dark:text-primary-foreground'
                        : isCurrent
                          ? 'border-2 border-[#163300] bg-secondary text-secondary-foreground dark:border-primary'
                          : 'border border-border bg-muted text-muted-foreground',
                    )}
                  >
                    {step.isDone ? (
                      <CheckIcon className="size-4" />
                    ) : isCurrent ? (
                      <ClockIcon className="size-4" />
                    ) : (
                      <span className="tabular-nums">{index + 1}</span>
                    )}
                  </span>

                  <div className="min-w-0 flex-1 pt-0.5">
                    <p
                      className={cn(
                        'text-base leading-6 font-semibold',
                        step.isDone || isCurrent ? 'text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {getProductionStepLabel(step.stepKey)}
                    </p>
                    <p className="mt-0.5 text-sm leading-5 text-muted-foreground tabular-nums">
                      {step.isDone
                        ? completedLabel
                          ? `Selesai ${completedLabel}`
                          : 'Selesai'
                        : isCurrent
                          ? 'Tahap berikutnya'
                          : 'Menunggu'}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </Card>

      <div className="flex flex-col gap-3">
        <Button
          type="button"
          variant="outline"
          loading={isRefetching}
          className="h-11 w-full"
          onClick={onRefresh}
        >
          {!isRefetching ? <RefreshCwIcon className="size-4" aria-hidden="true" /> : null}
          {isRefetching ? 'Memuat ulang status…' : 'Muat ulang status'}
        </Button>
        <Button type="button" variant="secondary" className="h-11 w-full" onClick={onOpenScanner}>
          Pindai QR struk lain
        </Button>
        <Link to="/" className={cn(buttonVariants({ variant: 'ghost' }), 'h-11 w-full')}>
          Kembali ke pencarian order
        </Link>
      </div>
    </div>
  )
}
