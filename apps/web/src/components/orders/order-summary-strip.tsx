import { AlertCircleIcon, ClockIcon, ReceiptTextIcon, WalletIcon } from 'lucide-react'
import { KpiCard } from '@/components/ui/card'
import { Money } from '@/components/ui/money'
import { ErrorState, KpiCardSkeleton } from '@/components/ui/states'
import { useLaundryOrderSummary } from '@/hooks/api/useLaundryResources'
import { cn } from '@/lib/utils'
import { usePendingDeletionCount } from './orders-queries'
import { extractOrderSummary } from './orders-types'

export type OrderSummaryStripProps = {
  outletId: string | null
  isOwnerOrAdmin: boolean
  onSelectUnpaidFilter?: () => void
  onSelectDeletionTab?: () => void
}

/** Displays top KPI metrics for `/app/orders` with strict owner/admin gating on deletion count. */
export function OrderSummaryStrip({
  outletId,
  isOwnerOrAdmin,
  onSelectUnpaidFilter,
  onSelectDeletionTab,
}: OrderSummaryStripProps) {
  const summaryQuery = useLaundryOrderSummary({ outletId: outletId ?? undefined })
  const pendingDeletionQuery = usePendingDeletionCount(outletId ?? undefined, isOwnerOrAdmin)

  const gridClass = isOwnerOrAdmin
    ? 'grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'
    : 'grid-cols-1 gap-3 sm:grid-cols-3'

  if (summaryQuery.isLoading) {
    return (
      <KpiCardSkeleton
        count={isOwnerOrAdmin ? 4 : 3}
        columnsClassName={gridClass}
        showHint
        ariaLabel="Memuat ringkasan transaksi"
      />
    )
  }

  if (summaryQuery.isError) {
    return (
      <ErrorState
        title="Ringkasan transaksi gagal dimuat"
        description={
          summaryQuery.error instanceof Error
            ? summaryQuery.error.message
            : 'Periksa sambungan lalu coba lagi.'
        }
        onRetry={() => void summaryQuery.refetch()}
      />
    )
  }

  const metrics = extractOrderSummary(summaryQuery.data)
  const pendingDeletions = pendingDeletionQuery.data ?? 0

  return (
    <section aria-label="Ringkasan transaksi" className={cn('grid', gridClass)}>
      <KpiCard
        label="Total transaksi"
        icon={ReceiptTextIcon}
        value={<span className="tabular-nums">{metrics.totalOrders.toLocaleString('id-ID')}</span>}
        hint={`${metrics.activeOrdersCount.toLocaleString('id-ID')} aktif · ${metrics.completedOrdersCount.toLocaleString('id-ID')} selesai`}
      />

      <KpiCard
        label="Belum lunas"
        icon={AlertCircleIcon}
        iconClassName={
          metrics.unpaidAmount > 0
            ? 'bg-due-soft text-due'
            : 'bg-secondary text-secondary-foreground'
        }
        value={<Money amount={metrics.unpaidAmount} align="left" tone="neutral" />}
        hint={
          onSelectUnpaidFilter && metrics.unpaidOrdersCount > 0 ? (
            <button
              type="button"
              onClick={onSelectUnpaidFilter}
              className="touch-target inline-flex cursor-pointer items-center text-left text-sm font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
            >
              {metrics.unpaidOrdersCount.toLocaleString('id-ID')} transaksi perlu pelunasan
            </button>
          ) : (
            `${metrics.unpaidOrdersCount.toLocaleString('id-ID')} transaksi perlu pelunasan`
          )
        }
      />

      {isOwnerOrAdmin ? (
        <KpiCard
          label="Menunggu persetujuan hapus"
          icon={ClockIcon}
          iconClassName={
            pendingDeletions > 0
              ? 'bg-expense-soft text-expense'
              : 'bg-secondary text-secondary-foreground'
          }
          value={
            <span className="tabular-nums">
              {pendingDeletionQuery.isLoading ? '…' : pendingDeletions.toLocaleString('id-ID')}
            </span>
          }
          hint={
            onSelectDeletionTab ? (
              <button
                type="button"
                onClick={onSelectDeletionTab}
                className="touch-target inline-flex cursor-pointer items-center text-left text-sm font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
              >
                {pendingDeletions > 0 ? 'Buka tab persetujuan hapus' : 'Tidak ada antrean hapus'}
              </button>
            ) : (
              'Khusus owner dan admin'
            )
          }
        />
      ) : null}

      <KpiCard
        tone="hero"
        label="Total omzet"
        icon={WalletIcon}
        value={<Money amount={metrics.totalRevenue} align="left" />}
        hint={
          <span>
            Terbayar{' '}
            <Money
              amount={metrics.paidRevenue}
              align="left"
              className="font-semibold text-[#d3f2c0]"
            />
          </span>
        }
      />
    </section>
  )
}
