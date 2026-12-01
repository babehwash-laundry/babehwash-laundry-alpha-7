import { useSelector } from '@legendapp/state/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowRightIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  ClipboardListIcon,
  ClockIcon,
  MapPinIcon,
  QrCodeIcon,
  ReceiptTextIcon,
  TruckIcon,
  WashingMachineIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import {
  COURIER_STATUS_META,
  COURIER_TYPE_META,
  parseCourierTasks,
} from '@/components/courier/courier-types'
import { PageHeader } from '@/components/layout/page-header'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  KpiCard,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState, KpiCardSkeleton } from '@/components/ui/states'
import { laundryKeys, useLaundryScope } from '@/hooks/api/useLaundryMe'
import {
  useLaundryCourierTaskList,
  useLaundryOrderList,
  useLaundryOrderSummary,
} from '@/hooks/api/useLaundryResources'
import { formatCurrency } from '@/lib/format'
import { laundryCall, looseRecordDTOSchema, pageOf } from '@/services/laundry/client'
import { outletStore } from '@/stores/outlet'
import { parseOrderSummaryMetrics, toJakartaIsoDate } from './dashboard-utils'
import { LowStockAlertCard } from './low-stock-alert-card'

const ORDER_STATUS_LABEL: Record<string, string> = {
  received: 'Diterima',
  in_production: 'Proses cuci',
  ready: 'Siap diambil',
  ready_for_pickup: 'Siap diambil',
  ready_for_delivery: 'Siap diantar',
  out_for_delivery: 'Dikirim kurir',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
}

export function CashierDashboard({ outletName }: { outletName: string }) {
  const todayRange = useMemo(() => {
    const today = toJakartaIsoDate()
    return { from: today, to: today }
  }, [])
  const summaryQuery = useLaundryOrderSummary(todayRange)
  const ordersQuery = useLaundryOrderList({ limit: 5 })

  const metrics = useMemo(() => parseOrderSummaryMetrics(summaryQuery.data), [summaryQuery.data])
  const recentOrders = ordersQuery.data?.items ?? []

  return (
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5 pb-6">
      <PageHeader title="Beranda Kasir" description={outletName} />

      {/* Primary thumb-friendly shortcuts */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Button asChild size="lg" className="min-h-13 w-full justify-between px-5">
          <Link to={'/app/pos' as '/app'}>
            <span className="inline-flex items-center gap-2.5">
              <ReceiptTextIcon className="size-5 shrink-0" aria-hidden="true" />
              Input Order Baru
            </span>
            <ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          size="lg"
          className="min-h-13 w-full justify-between px-5"
        >
          <Link to={'/app/orders' as '/app'}>
            <span className="inline-flex items-center gap-2.5">
              <ClipboardListIcon className="size-5 shrink-0" aria-hidden="true" />
              Daftar Pesanan
            </span>
            <ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {/* Compact Summary Cards */}
      {summaryQuery.isPending ? (
        <KpiCardSkeleton
          count={3}
          heroFirst
          showHint
          columnsClassName="grid-cols-1 gap-3 sm:grid-cols-3"
        />
      ) : summaryQuery.isError ? (
        <ErrorState
          title="Ringkasan kasir gagal dimuat"
          description="Periksa sambungan lalu coba lagi."
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <KpiCard
            tone="hero"
            label="Omzet Hari Ini"
            value={formatCurrency(metrics.totalRevenue)}
            hint={`${metrics.totalOrders} pesanan hari ini`}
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
            hint={`${(metrics.paymentStatusCounts.unpaid ?? 0) + (metrics.paymentStatusCounts.partial ?? 0)} perlu pelunasan`}
            icon={ClockIcon}
          />
        </div>
      )}

      {/* Recent Orders */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Pesanan Terbaru</CardTitle>
            <CardDescription>5 transaksi terakhir di outlet ini.</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="min-h-10 shrink-0">
            <Link to={'/app/orders' as '/app'}>Semua</Link>
          </Button>
        </CardHeader>
        <CardContent className="pt-4">
          {ordersQuery.isPending ? (
            <div className="space-y-2.5" role="status" aria-label="Memuat pesanan" aria-busy="true">
              {Array.from({ length: 3 }, (_, idx) => (
                <Skeleton key={idx} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : ordersQuery.isError ? (
            <ErrorState
              title="Pesanan terbaru gagal dimuat"
              onRetry={() => void ordersQuery.refetch()}
            />
          ) : recentOrders.length === 0 ? (
            <EmptyState
              icon={ReceiptTextIcon}
              title="Belum ada pesanan"
              description="Buat pesanan pertama lewat tombol Input Order Baru di atas."
            />
          ) : (
            <ul className="divide-y divide-border rounded-2xl border border-border">
              {recentOrders.map((order) => (
                <li
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      <span className="font-mono">{order.code}</span> · {order.customerName}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {ORDER_STATUS_LABEL[order.status] ?? order.status}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-bold text-foreground tabular-nums">
                      {formatCurrency(order.total)}
                    </span>
                    <StatusBadge
                      status={
                        order.paymentStatus === 'paid'
                          ? 'paid'
                          : order.paymentStatus === 'partial'
                            ? 'partial'
                            : 'unpaid'
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

type WorkshopQueueItem = {
  id: string
  orderNumber: string
  status: string
  storageRack: string | null
  serviceSummary: string
  requiredStepCount: number
  doneRequiredStepCount: number
}

function parseWorkshopQueueItems(
  rawItems: readonly Record<string, unknown>[],
): WorkshopQueueItem[] {
  const result: WorkshopQueueItem[] = []
  for (const raw of rawItems) {
    const id =
      typeof raw.id === 'string' ? raw.id : typeof raw.orderId === 'string' ? raw.orderId : null
    const orderNumber =
      typeof raw.orderNumber === 'string'
        ? raw.orderNumber
        : typeof raw.code === 'string'
          ? raw.code
          : null
    const status = typeof raw.status === 'string' ? raw.status : null
    if (!id || !orderNumber || !status) continue
    const serviceNames = Array.isArray(raw.serviceNameList)
      ? raw.serviceNameList.filter((name): name is string => typeof name === 'string')
      : []
    const stepsArray = Array.isArray(raw.steps) ? raw.steps : null
    const requiredStepCount =
      typeof raw.requiredStepCount === 'number'
        ? raw.requiredStepCount
        : stepsArray
          ? stepsArray.length
          : 0
    const doneRequiredStepCount =
      typeof raw.doneRequiredStepCount === 'number'
        ? raw.doneRequiredStepCount
        : stepsArray
          ? stepsArray.filter(
              (s) => s && typeof s === 'object' && (s as { isDone?: unknown }).isDone === true,
            ).length
          : 0

    result.push({
      id,
      orderNumber,
      status,
      storageRack: typeof raw.storageRack === 'string' ? raw.storageRack : null,
      serviceSummary: serviceNames.join(', '),
      requiredStepCount,
      doneRequiredStepCount,
    })
  }
  return result
}

export function WorkshopDashboard({ outletName }: { outletName: string }) {
  const organizationId = useLaundryScope()
  const outletId = useSelector(outletStore.activeOutletId)

  const queueQuery = useQuery({
    queryKey: [...laundryKeys.resource('production-queue-dashboard', organizationId, outletId)],
    enabled: Boolean(organizationId),
    queryFn: () =>
      laundryCall({
        path: '/production/queue',
        query: { limit: 100 },
        schema: pageOf(looseRecordDTOSchema),
      }),
  })
  const queueItems = useMemo(
    () => parseWorkshopQueueItems(queueQuery.data?.items ?? []),
    [queueQuery.data?.items],
  )

  const counts = useMemo(() => {
    let received = 0
    let inProduction = 0
    let ready = 0
    for (const item of queueItems) {
      const status: string = item.status
      if (status === 'received') received += 1
      else if (status === 'in_production') inProduction += 1
      else if (
        status === 'ready' ||
        status === 'ready_for_pickup' ||
        status === 'ready_for_delivery'
      ) {
        ready += 1
      }
    }
    return {
      total: queueItems.length,
      received,
      inProduction,
      ready,
    }
  }, [queueItems])

  return (
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5 pb-6">
      <PageHeader title="Beranda Workshop" description={outletName} />

      <Button asChild size="lg" className="min-h-13 w-full justify-between px-5">
        <Link to={'/app/production' as '/app'}>
          <span className="inline-flex items-center gap-2.5">
            <QrCodeIcon className="size-5 shrink-0" aria-hidden="true" />
            Scan QR Produksi
          </span>
          <ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      </Button>

      {queueQuery.isPending ? (
        <KpiCardSkeleton count={3} heroFirst columnsClassName="grid-cols-1 gap-3 sm:grid-cols-3" />
      ) : queueQuery.isError ? (
        <ErrorState
          title="Antrean produksi gagal dimuat"
          description="Periksa sambungan lalu coba lagi."
          onRetry={() => void queueQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <KpiCard
            tone="hero"
            label="Total Antrean Aktif"
            value={`${counts.total} order`}
            hint="Siap diproses workshop"
            icon={WashingMachineIcon}
          />
          <KpiCard
            label="Dalam Proses"
            value={`${counts.inProduction} order`}
            hint={`${counts.received} baru masuk`}
            icon={ClockIcon}
          />
          <KpiCard
            label="Siap Rak"
            value={`${counts.ready} order`}
            hint="Menunggu diambil / diantar"
            icon={CheckCircle2Icon}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Antrean Produksi</CardTitle>
              <CardDescription>Pesanan yang sedang dikerjakan.</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="min-h-10 shrink-0">
              <Link to={'/app/production' as '/app'}>Buka</Link>
            </Button>
          </CardHeader>
          <CardContent className="pt-4">
            {queueQuery.isPending ? (
              <div
                className="space-y-2.5"
                role="status"
                aria-label="Memuat antrean"
                aria-busy="true"
              >
                {Array.from({ length: 3 }, (_, idx) => (
                  <Skeleton key={idx} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : queueItems.length === 0 ? (
              <EmptyState
                icon={WashingMachineIcon}
                title="Antrean workshop kosong"
                description="Semua cucian sudah selesai dikerjakan."
              />
            ) : (
              <ul className="divide-y divide-border rounded-2xl border border-border">
                {queueItems.slice(0, 5).map((item) => {
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          <span className="font-mono">{item.orderNumber}</span>
                          {item.serviceSummary ? ` · ${item.serviceSummary}` : ''}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {ORDER_STATUS_LABEL[item.status] ?? item.status}
                          {item.storageRack ? ` · Rak ${item.storageRack}` : ''}
                        </p>
                      </div>
                      <Badge variant="capital" className="shrink-0 tabular-nums">
                        {item.doneRequiredStepCount}/{item.requiredStepCount} tahap
                      </Badge>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <LowStockAlertCard canManageCoreData={false} />
      </div>
    </div>
  )
}

export function CourierDashboard({ outletName }: { outletName: string }) {
  const taskQuery = useLaundryCourierTaskList({ limit: 100 })
  const tasks = useMemo(
    () => parseCourierTasks(taskQuery.data?.items ?? []),
    [taskQuery.data?.items],
  )

  const counts = useMemo(() => {
    let active = 0
    let pickup = 0
    let delivery = 0
    let done = 0
    for (const task of tasks) {
      if (task.status === 'done') {
        done += 1
      } else if (task.status !== 'cancelled' && task.status !== 'failed') {
        active += 1
        if (task.taskType === 'pickup') pickup += 1
        else delivery += 1
      }
    }
    return { active, pickup, delivery, done }
  }, [tasks])

  const activeTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'done' && t.status !== 'cancelled' && t.status !== 'failed')
        .slice(0, 5),
    [tasks],
  )

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5 pb-6">
      <PageHeader title="Beranda Kurir" description={outletName} />

      <Button asChild size="lg" className="min-h-13 w-full justify-between px-5">
        <Link to={'/app/courier' as '/app'}>
          <span className="inline-flex items-center gap-2.5">
            <TruckIcon className="size-5 shrink-0" aria-hidden="true" />
            Tugas Kurir Aktif ({counts.active})
          </span>
          <ArrowRightIcon className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      </Button>

      {taskQuery.isPending ? (
        <KpiCardSkeleton count={3} heroFirst columnsClassName="grid-cols-1 gap-3 sm:grid-cols-3" />
      ) : taskQuery.isError ? (
        <ErrorState
          title="Ringkasan tugas kurir gagal dimuat"
          description="Periksa sambungan lalu coba lagi."
          onRetry={() => void taskQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <KpiCard
            tone="hero"
            label="Tugas Aktif"
            value={`${counts.active} tugas`}
            hint={`${counts.pickup} jemput · ${counts.delivery} antar`}
            icon={TruckIcon}
          />
          <KpiCard
            label="Jemput / Antar"
            value={`${counts.pickup} / ${counts.delivery}`}
            hint="Siap dijalankan hari ini"
            icon={MapPinIcon}
          />
          <KpiCard
            label="Selesai"
            value={`${counts.done} tugas`}
            hint="Riwayat selesai"
            icon={CheckCircle2Icon}
          />
        </div>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Daftar Tugas Aktif</CardTitle>
            <CardDescription>Ketuk untuk membuka papan tugas kurir.</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="min-h-10 shrink-0">
            <Link to={'/app/courier' as '/app'}>Lihat semua</Link>
          </Button>
        </CardHeader>
        <CardContent className="pt-4">
          {taskQuery.isPending ? (
            <div
              className="space-y-2.5"
              role="status"
              aria-label="Memuat tugas kurir"
              aria-busy="true"
            >
              {Array.from({ length: 3 }, (_, idx) => (
                <Skeleton key={idx} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : activeTasks.length === 0 ? (
            <EmptyState
              icon={TruckIcon}
              title="Tidak ada tugas kurir aktif"
              description="Tugas jemput dan antar baru akan muncul di sini."
            />
          ) : (
            <ul className="divide-y divide-border rounded-2xl border border-border">
              {activeTasks.map((task) => {
                const typeMeta = COURIER_TYPE_META[task.taskType]
                const statusMeta = COURIER_STATUS_META[task.status]
                return (
                  <li key={task.id}>
                    <Link
                      to={'/app/courier' as '/app'}
                      className="flex min-h-15 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant={typeMeta.variant}>{typeMeta.label}</Badge>
                          <span className="font-mono text-sm font-semibold text-foreground">
                            {task.orderId.slice(0, 8).toUpperCase()}
                          </span>
                        </div>
                        <p className="truncate text-sm text-muted-foreground">
                          {task.address ?? 'Alamat belum dicatat'}
                        </p>
                      </div>
                      <Badge variant={statusMeta.variant} className="shrink-0">
                        {statusMeta.label}
                      </Badge>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
