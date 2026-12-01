import { ClockIcon, PackageCheckIcon, WashingMachineIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { cn } from '@/lib/utils'
import {
  formatWorkshopTime,
  getProductionStatusMeta,
  type ProductionQueueItemDTO,
} from './production-api'

export function ProductionQueueSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="Memuat antrean produksi" aria-busy="true" className="space-y-3">
      {Array.from({ length: count }, (_, index) => (
        <Card key={index} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-5 w-44 rounded-lg" />
              <Skeleton className="h-4 w-56 max-w-full rounded-lg" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-28 rounded-lg" />
            <Skeleton className="h-4 w-20 rounded-lg" />
          </div>
          <Skeleton className="mt-2.5 h-2 w-full rounded-full" />
        </Card>
      ))}
    </div>
  )
}

export type ProductionQueueListProps = {
  items: readonly ProductionQueueItemDTO[]
  selectedOrderId: string | null
  loading: boolean
  isError: boolean
  errorMessage?: string
  hasSearchFilter: boolean
  onRetry: () => void
  onSelectOrder: (item: ProductionQueueItemDTO) => void
  onOpenScanner: () => void
}

/**
 * Compact mobile-first queue card list with zero horizontal overflow and large tap targets.
 */
export function ProductionQueueList({
  items,
  selectedOrderId,
  loading,
  isError,
  errorMessage,
  hasSearchFilter,
  onRetry,
  onSelectOrder,
  onOpenScanner,
}: ProductionQueueListProps) {
  if (loading) {
    return <ProductionQueueSkeleton />
  }

  if (isError) {
    return (
      <ErrorState
        title="Antrean produksi tidak bisa dimuat"
        description={errorMessage ?? 'Periksa sambungan lalu coba muat ulang.'}
        onRetry={onRetry}
      />
    )
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={WashingMachineIcon}
        title={hasSearchFilter ? 'Pesanan tidak ditemukan' : 'Belum ada cucian di kategori ini'}
        description={
          hasSearchFilter
            ? 'Tidak ada pesanan yang cocok di daftar ini. Coba tekan Buka atau pindai QR label.'
            : 'Cucian baru yang masuk dari kasir atau pindah tahap akan tampil di sini.'
        }
        action={
          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border border-input bg-card px-4 text-sm font-semibold text-foreground shadow-[0_1px_2px_rgba(14,15,12,0.06)] transition-transform duration-150 ease-out active:scale-97"
          >
            Scan QR Label
          </button>
        }
      />
    )
  }

  return (
    <div className="space-y-2.5" role="list" aria-label="Antrean produksi workshop">
      {items.map((item) => {
        const isSelected = item.id === selectedOrderId
        const statusMeta = getProductionStatusMeta(item.status)
        const deadline = formatWorkshopTime(item.estimatedReadyAt)
        const totalRequired = item.requiredStepCount
        const doneRequired = item.doneRequiredStepCount
        const progressPercent =
          totalRequired > 0 ? Math.min(100, Math.round((doneRequired / totalRequired) * 100)) : 0

        return (
          <button
            key={item.id}
            type="button"
            role="listitem"
            aria-current={isSelected ? 'true' : undefined}
            onClick={() => onSelectOrder(item)}
            className={cn(
              'block w-full cursor-pointer rounded-2xl border p-4 text-left transition-[transform,border-color,background-color] duration-150 ease-out active:scale-99',
              isSelected
                ? 'border-[#163300] bg-secondary/45 shadow-[0_1px_2px_rgba(22,51,0,0.08)] dark:border-primary dark:bg-secondary/35'
                : 'border-border bg-card shadow-[0_1px_2px_rgba(14,15,12,0.04)] hover:border-foreground/25',
            )}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[15px] font-bold tracking-tight text-foreground tabular-nums">
                  {item.orderNumber}
                </p>
                <p className="mt-1 line-clamp-2 text-sm leading-snug text-muted-foreground">
                  {item.serviceNameList.length > 0
                    ? item.serviceNameList.join(', ')
                    : 'Layanan laundry'}
                </p>
              </div>
              <Badge variant={statusMeta.tone} className="shrink-0">
                {statusMeta.label}
              </Badge>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <div className="flex flex-wrap items-center gap-2">
                {item.storageRack ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium text-foreground">
                    <PackageCheckIcon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Rak {item.storageRack}</span>
                  </span>
                ) : null}
                {deadline ? (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <ClockIcon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{deadline}</span>
                  </span>
                ) : null}
              </div>

              <span className="font-semibold text-foreground tabular-nums">
                {totalRequired > 0 ? `${doneRequired}/${totalRequired} tahap` : 'Siap proses'}
              </span>
            </div>

            {totalRequired > 0 ? (
              <div
                aria-hidden="true"
                className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-[#163300] transition-[width] duration-200 ease-out dark:bg-primary"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
