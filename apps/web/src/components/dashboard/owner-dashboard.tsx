import { Link } from '@tanstack/react-router'
import {
  BanknoteIcon,
  CheckCircle2Icon,
  ClipboardListIcon,
  ClockIcon,
  DatabaseIcon,
  ReceiptTextIcon,
  TruckIcon,
  WashingMachineIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, KpiCard } from '@/components/ui/card'
import { ErrorState, KpiCardSkeleton } from '@/components/ui/states'
import {
  useLaundryCourierTaskList,
  useLaundryOrderList,
  useLaundryOrderSummary,
} from '@/hooks/api/useLaundryResources'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  buildDailyChartSeries,
  parseOrderSummaryMetrics,
  resolvePeriodRange,
  type DashboardPeriodKey,
} from './dashboard-utils'
import { LowStockAlertCard } from './low-stock-alert-card'
import { RevenueOrdersChart } from './revenue-orders-chart'

const PERIOD_OPTIONS: readonly { key: DashboardPeriodKey; label: string }[] = [
  { key: 'today', label: 'Hari ini' },
  { key: '7d', label: '7 Hari' },
  { key: '30d', label: '30 Hari' },
  { key: 'all', label: 'Semua' },
]

export function OwnerDashboard({ outletName }: { outletName: string }) {
  const [period, setPeriod] = useState<DashboardPeriodKey>('30d')
  const range = useMemo(() => resolvePeriodRange(period), [period])

  const summaryQuery = useLaundryOrderSummary(range)
  const ordersQuery = useLaundryOrderList({ limit: 100, ...range })
  const courierQuery = useLaundryCourierTaskList({ limit: 100 })

  const metrics = useMemo(() => parseOrderSummaryMetrics(summaryQuery.data), [summaryQuery.data])

  const chartData = useMemo(
    () => buildDailyChartSeries(ordersQuery.data?.items ?? [], period),
    [ordersQuery.data?.items, period],
  )

  const activeCourierCount = useMemo(() => {
    const items = courierQuery.data?.items ?? []
    return items.filter((item) => {
      const status = typeof item.status === 'string' ? item.status : ''
      return status === 'pending' || status === 'assigned' || status === 'on_the_way'
    }).length
  }, [courierQuery.data?.items])

  const activeProductionCount =
    (metrics.statusCounts.received ?? 0) + (metrics.statusCounts.in_production ?? 0)
  const readyCount =
    (metrics.statusCounts.ready ?? 0) +
    (metrics.statusCounts.ready_for_pickup ?? 0) +
    (metrics.statusCounts.ready_for_delivery ?? 0)
  const unpaidOrderCount =
    (metrics.paymentStatusCounts.unpaid ?? 0) + (metrics.paymentStatusCounts.partial ?? 0)

  return (
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6 pb-6">
      <PageHeader title="Ringkasan Outlet" description={outletName}>
        <div
          role="tablist"
          aria-label="Filter periode ringkasan"
          className="flex w-full scrollbar-none gap-1.5 overflow-x-auto pb-1 sm:w-auto [&::-webkit-scrollbar]:hidden"
        >
          {PERIOD_OPTIONS.map((option) => {
            const active = period === option.key
            return (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPeriod(option.key)}
                className={cn(
                  'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none active:scale-97',
                  active
                    ? 'border-[#163300] bg-[#163300] text-white dark:border-[#9fe870] dark:bg-primary dark:text-primary-foreground'
                    : 'border-border bg-card text-foreground hover:bg-muted/60',
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </PageHeader>

      {/* KPI Summary Cards */}
      {summaryQuery.isPending ? (
        <KpiCardSkeleton
          count={4}
          heroFirst
          showHint
          columnsClassName="grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        />
      ) : summaryQuery.isError ? (
        <ErrorState
          title="Ringkasan pesanan gagal dimuat"
          description="Periksa sambungan lalu coba lagi."
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            tone="hero"
            label="Total Omzet"
            value={formatCurrency(metrics.totalRevenue)}
            hint={`${metrics.totalOrders} pesanan tercatat`}
            icon={BanknoteIcon}
          />
          <KpiCard
            label="Sudah Dibayar"
            value={formatCurrency(metrics.paidRevenue)}
            hint={`${metrics.paymentStatusCounts.paid ?? 0} pesanan lunas`}
            icon={CheckCircle2Icon}
          />
          <KpiCard
            label="Belum Lunas"
            value={formatCurrency(metrics.unpaidAmount)}
            hint={`${unpaidOrderCount} pesanan menunggu pelunasan`}
            icon={ClockIcon}
            valueClassName={metrics.unpaidAmount > 0 ? 'text-due' : undefined}
          />
          <KpiCard
            label="Operasional Aktif"
            value={`${activeProductionCount + readyCount} order`}
            hint={`${activeProductionCount} produksi · ${readyCount} siap · ${activeCourierCount} kurir`}
            icon={WashingMachineIcon}
          />
        </div>
      )}

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Akses Cepat</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <Button asChild size="lg" className="min-h-12 w-full justify-start">
              <Link to={'/app/pos' as '/app'}>
                <ReceiptTextIcon className="size-4 shrink-0" aria-hidden="true" />
                Input Order Baru
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="min-h-12 w-full justify-start">
              <Link to={'/app/orders' as '/app'}>
                <ClipboardListIcon className="size-4 shrink-0" aria-hidden="true" />
                Daftar Pesanan
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="min-h-12 w-full justify-start">
              <Link to={'/app/production' as '/app'}>
                <WashingMachineIcon className="size-4 shrink-0" aria-hidden="true" />
                Antrean Produksi
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="min-h-12 w-full justify-start">
              <Link to={'/app/courier' as '/app'}>
                <TruckIcon className="size-4 shrink-0" aria-hidden="true" />
                Tugas Kurir ({activeCourierCount})
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="min-h-12 w-full justify-start">
              <Link to={'/app/core-data' as '/app'}>
                <DatabaseIcon className="size-4 shrink-0" aria-hidden="true" />
                Data Inti
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Chart + Low Stock Alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <RevenueOrdersChart
            data={chartData}
            isLoading={ordersQuery.isPending}
            isError={ordersQuery.isError}
            onRetry={() => void ordersQuery.refetch()}
          />
        </div>
        <div className="min-w-0 lg:col-span-5">
          <LowStockAlertCard canManageCoreData />
        </div>
      </div>
    </div>
  )
}
