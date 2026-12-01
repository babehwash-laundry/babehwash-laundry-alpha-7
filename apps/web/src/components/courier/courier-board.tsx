import type { CourierTaskDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import { useSelector } from '@legendapp/state/react'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon, RefreshCwIcon, TruckIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SearchInput } from '@/components/ui/search-input'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { laundryKeys, useLaundryMe, useLaundryScope } from '@/hooks/api/useLaundryMe'
import {
  useLaundryCourierTaskList,
  useLaundryStaffList,
  useUpdateLaundryCourierTaskStatus,
} from '@/hooks/api/useLaundryResources'
import { activeStaffRole } from '@/lib/access'
import { useAppProfile } from '@/lib/use-app-profile'
import { cn } from '@/lib/utils'
import { laundryCall, looseRecordDTOSchema, pageOf } from '@/services/laundry/client'
import { updateCourierTaskStatus } from '@/services/laundry/courier'
import { outletStore } from '@/stores/outlet'
import { CourierProofConfirmSheet } from './courier-proof-confirm-sheet'
import { CourierProofViewerModal } from './courier-proof-viewer-modal'
import { CourierTaskCard } from './courier-task-card'
import { BottomCenterToast, useBottomToast } from './courier-toast'
import {
  parseCourierTasks,
  type CourierFilterKey,
  type CourierOrderMeta,
  type CourierTaskItem,
} from './courier-types'
import { CreateCourierTaskSheet } from './create-courier-task-sheet'

const FILTER_OPTIONS: readonly { key: CourierFilterKey; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'pickup', label: 'Jemput' },
  { key: 'delivery', label: 'Antar' },
  { key: 'done', label: 'Selesai' },
]

function parseOrderMetaList(rawItems: readonly Record<string, unknown>[]): CourierOrderMeta[] {
  const list: CourierOrderMeta[] = []
  for (const raw of rawItems) {
    const id = typeof raw.id === 'string' ? raw.id : null
    const code =
      typeof raw.code === 'string'
        ? raw.code
        : typeof raw.orderNumber === 'string'
          ? raw.orderNumber
          : null
    const customerName = typeof raw.customerName === 'string' ? raw.customerName : null
    if (!id || !code || !customerName) continue
    list.push({
      id,
      code,
      customerName,
      customerWhatsapp: typeof raw.customerWhatsapp === 'string' ? raw.customerWhatsapp : null,
      status: typeof raw.status === 'string' ? raw.status : 'received',
      paymentStatus: typeof raw.paymentStatus === 'string' ? raw.paymentStatus : 'unpaid',
      total: typeof raw.total === 'number' ? raw.total : Number(raw.totalAmount ?? 0),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    })
  }
  return list
}

function CourierTaskListSkeleton() {
  return (
    <div
      role="status"
      aria-label="Memuat daftar tugas kurir"
      aria-busy="true"
      className="grid grid-cols-1 gap-3 lg:grid-cols-2"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index} className="flex flex-col gap-3.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-5 w-24 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
          <Skeleton className="h-6 w-44 rounded-lg" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
          <Skeleton className="h-12 w-full rounded-xl" />
        </Card>
      ))}
    </div>
  )
}

function StaffLookupProvider({ onResolved }: { onResolved: (map: Map<string, string>) => void }) {
  const staffQuery = useLaundryStaffList({ role: 'courier', limit: 100 })
  useEffect(() => {
    const items = staffQuery.data?.items
    if (!items) return
    const map = new Map<string, string>()
    for (const member of items) {
      map.set(member.userId, member.fullName || member.email)
    }
    onResolved(map)
  }, [onResolved, staffQuery.data?.items])
  return null
}

export function CourierBoard() {
  const { me } = useAppProfile()
  const { data: laundryMe } = useLaundryMe()
  const staffRole =
    activeStaffRole(laundryMe?.staffProfiles, null) ??
    (me?.memberships.find((m) => m.organizationId === me.activeOrganizationId)?.role === 'owner'
      ? 'owner'
      : null)
  const canDispatch = staffRole === 'owner' || staffRole === 'cashier'

  const organizationId = useLaundryScope()
  const outletId = useSelector(outletStore.activeOutletId)

  const [filter, setFilter] = useState<CourierFilterKey>('all')
  const [search, setSearch] = useState('')
  const [startingTaskId, setStartingTaskId] = useState<string | null>(null)
  const [completingTask, setCompletingTask] = useState<CourierTaskItem | null>(null)
  const [viewingProofTask, setViewingProofTask] = useState<CourierTaskItem | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [staffNameMap, setStaffNameMap] = useState<Map<string, string>>(() => new Map())

  const { toast, showToast, dismissToast } = useBottomToast()

  const taskQuery = useLaundryCourierTaskList({ limit: 100 })
  const ordersMetaQuery = useQuery({
    queryKey: [...laundryKeys.resource('orders-courier-meta', organizationId, outletId)],
    enabled: Boolean(organizationId),
    queryFn: () =>
      laundryCall({
        path: '/orders',
        query: { limit: 100 },
        schema: pageOf(looseRecordDTOSchema),
      }),
  })

  const updateStatus = useUpdateLaundryCourierTaskStatus()

  const orderList = useMemo(
    () => parseOrderMetaList(ordersMetaQuery.data?.items ?? []),
    [ordersMetaQuery.data?.items],
  )
  const orderMap = useMemo(() => {
    const map = new Map<string, CourierOrderMeta>()
    for (const order of orderList) {
      map.set(order.id, order)
    }
    return map
  }, [orderList])

  const allTasks = useMemo(
    () => parseCourierTasks(taskQuery.data?.items ?? []),
    [taskQuery.data?.items],
  )

  const counts = useMemo(() => {
    let pickup = 0
    let delivery = 0
    let done = 0
    for (const task of allTasks) {
      if (task.status === 'done') {
        done += 1
      } else if (task.status !== 'cancelled' && task.status !== 'failed') {
        if (task.taskType === 'pickup') pickup += 1
        else delivery += 1
      }
    }
    return {
      all: allTasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length,
      pickup,
      delivery,
      done,
    }
  }, [allTasks])

  const filteredTasks = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return allTasks.filter((task) => {
      if (filter === 'done') {
        if (task.status !== 'done') return false
      } else if (filter === 'pickup') {
        if (task.taskType !== 'pickup' || task.status === 'done' || task.status === 'cancelled') {
          return false
        }
      } else if (filter === 'delivery') {
        if (task.taskType !== 'delivery' || task.status === 'done' || task.status === 'cancelled') {
          return false
        }
      }

      if (!needle) return true
      const meta = orderMap.get(task.orderId)
      const haystack = [
        meta?.code ?? '',
        meta?.customerName ?? '',
        task.address ?? '',
        task.note ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(needle)
    })
  }, [allTasks, filter, orderMap, search])

  const handleStartTask = async (task: CourierTaskItem) => {
    setStartingTaskId(task.id)
    try {
      // Backend requires `pending -> assigned` before moving to `on_the_way`.
      if (task.status === 'pending') {
        await updateCourierTaskStatus(task.id, {
          status: 'assigned' as unknown as CourierTaskDTO['status'],
        })
      }
      await updateStatus.mutateAsync({
        id: task.id,
        status: 'on_the_way',
      })
      showToast('ok', task.taskType === 'pickup' ? 'Penjemputan dimulai.' : 'Pengantaran dimulai.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memperbarui status tugas kurir.'
      showToast('error', message)
    } finally {
      setStartingTaskId(null)
    }
  }

  let listContent
  if (taskQuery.isPending) {
    listContent = <CourierTaskListSkeleton />
  } else if (taskQuery.isError) {
    listContent = (
      <ErrorState
        title="Daftar tugas kurir gagal dimuat"
        description={
          taskQuery.error instanceof Error
            ? taskQuery.error.message
            : 'Periksa sambungan lalu coba lagi.'
        }
        onRetry={() => void taskQuery.refetch()}
      />
    )
  } else if (filteredTasks.length === 0) {
    listContent = (
      <EmptyState
        icon={TruckIcon}
        title={allTasks.length === 0 ? 'Belum ada tugas kurir' : 'Tidak ada tugas yang cocok'}
        description={
          allTasks.length === 0
            ? 'Tugas jemput dan antar akan tampil di sini setelah dibuat dari kasir atau dispatch.'
            : 'Coba ubah filter atau kata kunci pencarian.'
        }
        action={
          canDispatch && allTasks.length === 0 ? (
            <Button type="button" onClick={() => setCreateOpen(true)} className="min-h-11">
              <PlusIcon className="size-4" aria-hidden="true" />
              Buat Tugas Kurir
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    listContent = (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {filteredTasks.map((task) => (
          <CourierTaskCard
            key={task.id}
            task={task}
            orderMeta={orderMap.get(task.orderId)}
            assigneeName={
              task.courierUserId ? (staffNameMap.get(task.courierUserId) ?? null) : null
            }
            isStarting={startingTaskId === task.id}
            onStartTask={(target) => void handleStartTask(target)}
            onOpenCompleteSheet={(target) => setCompletingTask(target)}
            onViewProof={(target) => setViewingProofTask(target)}
          />
        ))}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-4',
        canDispatch ? 'pb-24 md:pb-6' : 'pb-6',
      )}
    >
      {canDispatch ? <StaffLookupProvider onResolved={setStaffNameMap} /> : null}

      <PageHeader title="Tugas Kurir" description="Daftar jemput dan antar cucian aktif.">
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button
            type="button"
            variant="outline"
            onClick={() => void taskQuery.refetch()}
            disabled={taskQuery.isFetching}
            aria-label="Muat ulang daftar tugas"
            className="min-h-11 shrink-0"
          >
            <RefreshCwIcon
              className={cn('size-4', taskQuery.isFetching && 'animate-spin')}
              aria-hidden="true"
            />
            <span className="sm:hidden">Muat ulang</span>
          </Button>
          {canDispatch ? (
            <Button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="hidden min-h-11 md:inline-flex"
            >
              <PlusIcon className="size-4" aria-hidden="true" />
              Buat Tugas Kurir
            </Button>
          ) : null}
        </div>
      </PageHeader>

      {/* Filter pills & search */}
      <div className="flex min-w-0 flex-col gap-3">
        <div
          role="tablist"
          aria-label="Filter tugas kurir"
          className="flex min-w-0 scrollbar-none gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
        >
          {FILTER_OPTIONS.map((option) => {
            const active = filter === option.key
            const badgeCount = counts[option.key]
            return (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(option.key)}
                className={cn(
                  'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none active:scale-97',
                  active
                    ? 'border-[#163300] bg-[#163300] text-white dark:border-[#9fe870] dark:bg-primary dark:text-primary-foreground'
                    : 'border-border bg-card text-foreground hover:bg-muted/60',
                )}
              >
                <span>{option.label}</span>
                <span
                  className={cn(
                    'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums',
                    active
                      ? 'bg-white/20 text-white dark:bg-[#163300]/20 dark:text-[#163300]'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {badgeCount}
                </span>
              </button>
            )
          })}
        </div>

        <SearchInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Cari kode order, nama pelanggan, atau alamat..."
          aria-label="Cari tugas kurir"
          className="min-h-11 text-base"
        />
      </div>

      {listContent}

      {/* Mobile thumb-zone dispatch bar for owner/cashier */}
      {canDispatch ? (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-card/95 px-4 py-2.5 backdrop-blur-sm md:hidden">
          <Button
            type="button"
            size="lg"
            onClick={() => setCreateOpen(true)}
            className="min-h-12 w-full"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
            Buat Tugas Kurir
          </Button>
        </div>
      ) : null}

      <CourierProofConfirmSheet
        task={completingTask}
        orderMeta={completingTask ? orderMap.get(completingTask.orderId) : undefined}
        onOpenChange={(open) => {
          if (!open) setCompletingTask(null)
        }}
        onCompleted={(message) => showToast('ok', message)}
        onError={(message) => showToast('error', message)}
      />

      <CourierProofViewerModal
        task={viewingProofTask}
        orderMeta={viewingProofTask ? orderMap.get(viewingProofTask.orderId) : undefined}
        onOpenChange={(open) => {
          if (!open) setViewingProofTask(null)
        }}
      />

      {canDispatch ? (
        <CreateCourierTaskSheet
          open={createOpen}
          onOpenChange={setCreateOpen}
          orders={orderList}
          onCreated={(message) => showToast('ok', message)}
          onError={(message) => showToast('error', message)}
        />
      ) : null}

      <BottomCenterToast toast={toast} onDismiss={dismissToast} withBottomNavOffset />
    </div>
  )
}
