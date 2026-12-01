import { CheckIcon, ShieldCheckIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Money } from '@/components/ui/money'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import { useResolveLaundryDeletionRequest } from '@/hooks/api/useLaundryResources'
import { cn } from '@/lib/utils'
import { useExtendedDeletionRequestList } from './orders-queries'
import {
  DELETION_STATUS_META,
  formatOrderDateTime,
  type DeletionRequestStatus,
  type ExtendedDeletionRequest,
} from './orders-types'

type DeletionFilterValue = 'all' | DeletionRequestStatus

const DELETION_FILTER_OPTIONS: ReadonlyArray<{ value: DeletionFilterValue; label: string }> = [
  { value: 'pending', label: 'Menunggu' },
  { value: 'all', label: 'Semua' },
  { value: 'approved', label: 'Disetujui' },
  { value: 'rejected', label: 'Ditolak' },
]

export type DeletionApprovalTabProps = {
  outletId: string | null
  onNotice: (notice: { tone: 'ok' | 'error'; text: string; detail?: string }) => void
}

/** Owner/Admin-only tab to approve (soft-delete + restore stock) or reject deletion requests. */
export function DeletionApprovalTab({ outletId, onNotice }: DeletionApprovalTabProps) {
  const [statusFilter, setStatusFilter] = useState<DeletionFilterValue>('pending')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [pendingDecision, setPendingDecision] = useState<{
    request: ExtendedDeletionRequest
    decision: 'approved' | 'rejected'
  } | null>(null)

  const listQuery = useExtendedDeletionRequestList(
    {
      outletId: outletId ?? undefined,
      status: statusFilter === 'all' ? undefined : statusFilter,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    },
    true,
  )

  const resolveMutation = useResolveLaundryDeletionRequest()

  const handleFilterChange = (nextStatus: DeletionFilterValue) => {
    setStatusFilter(nextStatus)
    setPage(1)
  }

  const handleConfirmResolve = async () => {
    if (!pendingDecision) return
    const { request, decision } = pendingDecision
    const orderLabel = request.orderNumber ?? request.orderId.slice(0, 8)

    try {
      await resolveMutation.mutateAsync({ id: request.id, status: decision })
      setPendingDecision(null)
      if (decision === 'approved') {
        onNotice({
          tone: 'ok',
          text: `Transaksi ${orderLabel} dihapus`,
          detail: 'Status transaksi dibatalkan dan stok bahan telah dikembalikan.',
        })
      } else {
        onNotice({
          tone: 'ok',
          text: `Pengajuan hapus ${orderLabel} ditolak`,
          detail: 'Transaksi tetap aktif seperti semula.',
        })
      }
    } catch (error) {
      onNotice({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Gagal memproses pengajuan hapus.',
      })
    }
  }

  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  let listView
  if (listQuery.isLoading) {
    listView = (
      <ResponsiveListSkeleton
        rows={5}
        columns={6}
        ariaLabel="Memuat daftar persetujuan hapus transaksi"
      />
    )
  } else if (listQuery.isError) {
    listView = (
      <ErrorState
        title="Daftar pengajuan hapus gagal dimuat"
        description={
          listQuery.error instanceof Error
            ? listQuery.error.message
            : 'Periksa sambungan lalu coba lagi.'
        }
        onRetry={() => void listQuery.refetch()}
      />
    )
  } else if (items.length === 0) {
    listView = (
      <EmptyState
        icon={ShieldCheckIcon}
        title={
          statusFilter === 'pending'
            ? 'Tidak ada pengajuan hapus yang menunggu'
            : 'Belum ada data pengajuan hapus'
        }
        description="Pengajuan penghapusan transaksi dari kasir akan tampil di sini untuk Anda setujui atau tolak."
      />
    )
  } else {
    listView = (
      <ResponsiveDataList
        items={items}
        getKey={(entry) => entry.id}
        pagination={{
          page,
          pageSize,
          total,
          onPageChange: setPage,
          onPageSizeChange: (nextSize) => {
            setPageSize(nextSize)
            setPage(1)
          },
          itemLabel: 'pengajuan',
          ariaLabel: 'Paginasi pengajuan hapus transaksi',
        }}
        desktopTableHeader={
          <TableRow>
            <TableHead>Transaksi</TableHead>
            <TableHead>Pengaju</TableHead>
            <TableHead>Alasan</TableHead>
            <TableHead className="text-right">Nominal</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(entry) => {
          const orderLabel = entry.orderNumber ?? entry.orderId.slice(0, 8)
          const statusMeta = DELETION_STATUS_META[entry.status]
          const isPending = entry.status === 'pending'

          return (
            <TableRow key={entry.id}>
              <TableCell>
                <div className="flex flex-col">
                  <span className="font-mono text-sm font-semibold text-foreground">
                    {orderLabel}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {entry.customerName ?? 'Pelanggan'}
                  </span>
                </div>
              </TableCell>

              <TableCell>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-foreground">
                    {entry.requestedByName ?? 'Staf'}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {formatOrderDateTime(entry.createdAt)}
                  </span>
                </div>
              </TableCell>

              <TableCell className="max-w-72">
                <TruncatedText as="p" text={entry.reason} lines={2} className="text-sm" />
              </TableCell>

              <TableCell className="text-right">
                {entry.orderTotalAmount !== null && entry.orderTotalAmount !== undefined ? (
                  <Money amount={entry.orderTotalAmount} className="font-semibold" />
                ) : (
                  <span className="text-sm text-muted-foreground">-</span>
                )}
              </TableCell>

              <TableCell>
                <div className="flex flex-col items-start gap-1">
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  {entry.resolvedByName ? (
                    <span className="text-xs text-muted-foreground">
                      Oleh {entry.resolvedByName}
                    </span>
                  ) : null}
                </div>
              </TableCell>

              <TableCell className="text-right">
                {isPending ? (
                  <div className="inline-flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPendingDecision({ request: entry, decision: 'rejected' })}
                    >
                      <XIcon className="size-4" aria-hidden="true" />
                      Tolak
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-expense hover:border-expense/40 hover:text-expense"
                      onClick={() => setPendingDecision({ request: entry, decision: 'approved' })}
                    >
                      <CheckIcon className="size-4" aria-hidden="true" />
                      Setujui & Hapus
                    </Button>
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">Selesai</span>
                )}
              </TableCell>
            </TableRow>
          )
        }}
        renderMobileCard={(entry) => {
          const orderLabel = entry.orderNumber ?? entry.orderId.slice(0, 8)
          const statusMeta = DELETION_STATUS_META[entry.status]
          const isPending = entry.status === 'pending'

          return (
            <Card className="min-w-0 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[15px] font-semibold text-foreground">
                    {orderLabel}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {entry.customerName ?? 'Pelanggan'} · {entry.requestedByName ?? 'Staf'}
                  </p>
                </div>
                {entry.orderTotalAmount !== null && entry.orderTotalAmount !== undefined ? (
                  <Money amount={entry.orderTotalAmount} className="shrink-0 text-base font-bold" />
                ) : null}
              </div>

              <p className="mt-2.5 rounded-xl bg-muted/40 p-3 text-[15px] leading-snug text-foreground">
                {entry.reason}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {formatOrderDateTime(entry.createdAt)}
                </span>
              </div>

              {isPending ? (
                <div className="mt-3 flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full text-expense hover:border-expense/40 hover:text-expense sm:flex-1"
                    onClick={() => setPendingDecision({ request: entry, decision: 'approved' })}
                  >
                    <CheckIcon className="size-4" aria-hidden="true" />
                    Setujui & Hapus
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full sm:flex-1"
                    onClick={() => setPendingDecision({ request: entry, decision: 'rejected' })}
                  >
                    <XIcon className="size-4" aria-hidden="true" />
                    Tolak
                  </Button>
                </div>
              ) : null}
            </Card>
          )
        }}
      />
    )
  }

  const isApproveModal = pendingDecision?.decision === 'approved'
  const decisionOrderLabel = pendingDecision
    ? (pendingDecision.request.orderNumber ?? pendingDecision.request.orderId.slice(0, 8))
    : ''

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="-mx-5 px-5 md:mx-0 md:px-0">
        <div
          role="group"
          aria-label="Filter status persetujuan hapus"
          className="flex flex-nowrap items-center gap-2 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-12px),transparent)] px-3 py-0.5 md:flex-wrap md:mask-none md:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {DELETION_FILTER_OPTIONS.map((option) => {
            const isActive = statusFilter === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleFilterChange(option.value)}
                className={cn(
                  'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-9 md:px-3.5 md:py-1.5',
                  isActive
                    ? 'border-[#163300] bg-[#163300] text-[#9fe870] dark:border-[#9fe870] dark:bg-[#9fe870] dark:text-[#163300]'
                    : 'border-border bg-card text-foreground hover:bg-(--wise-hover)',
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {listView}

      <ResponsiveModal
        open={pendingDecision !== null}
        role="alertdialog"
        dismissible={!resolveMutation.isPending}
        title={
          isApproveModal
            ? `Setujui & hapus ${decisionOrderLabel}?`
            : `Tolak pengajuan ${decisionOrderLabel}?`
        }
        className="max-w-md"
        footer={
          <div className="mobile-stack-reverse flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={resolveMutation.isPending}
              className="min-h-11 sm:min-h-10"
              onClick={() => setPendingDecision(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={isApproveModal ? 'destructive' : 'default'}
              loading={resolveMutation.isPending}
              className="min-h-11 sm:min-h-10"
              onClick={() => void handleConfirmResolve()}
            >
              {isApproveModal ? 'Setujui & Hapus' : 'Tolak pengajuan'}
            </Button>
          </div>
        }
        onOpenChange={(open) => {
          if (!open && !resolveMutation.isPending) {
            setPendingDecision(null)
          }
        }}
      >
        {pendingDecision ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-foreground">
                  {decisionOrderLabel}
                </span>
                {pendingDecision.request.orderTotalAmount !== null &&
                pendingDecision.request.orderTotalAmount !== undefined ? (
                  <Money
                    amount={pendingDecision.request.orderTotalAmount}
                    className="font-semibold"
                  />
                ) : null}
              </div>
              <p className="mt-1 text-muted-foreground">
                {pendingDecision.request.customerName ?? 'Pelanggan'} · Diajukan oleh{' '}
                {pendingDecision.request.requestedByName ?? 'Staf'}
              </p>
              <p className="mt-2 rounded-lg bg-card p-2.5 text-foreground">
                “{pendingDecision.request.reason}”
              </p>
            </div>

            <p className="text-sm leading-relaxed text-muted-foreground">
              {isApproveModal
                ? 'Transaksi ini akan dibatalkan (soft-delete) dan seluruh stok bahan yang sebelumnya terpotong otomatis akan dikembalikan.'
                : 'Transaksi akan tetap aktif dan pengajuan penghapusan ini ditandai ditolak.'}
            </p>
          </div>
        ) : null}
      </ResponsiveModal>
    </div>
  )
}
