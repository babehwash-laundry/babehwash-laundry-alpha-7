import { EyeIcon, ReceiptTextIcon, WalletIcon } from 'lucide-react'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DateRangePicker, type DateRange } from '@/components/ui/date-range-picker'
import { Money } from '@/components/ui/money'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  ALL_ORDER_STATUS_LIST,
  formatOrderDateTime,
  getRemainingAmount,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  type AllOrderStatus,
  type ExtendedOrderListItem,
  type PaymentStatus,
} from './orders-types'

export type PaymentFilterValue = 'all' | PaymentStatus
export type OrderStatusFilterValue = 'all' | AllOrderStatus

const PAYMENT_FILTER_OPTIONS: ReadonlyArray<{ value: PaymentFilterValue; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'unpaid', label: 'Belum bayar' },
  { value: 'partial', label: 'Sebagian' },
  { value: 'paid', label: 'Lunas' },
]

const ORDER_STATUS_FILTER_OPTIONS: ReadonlyArray<SelectOption<OrderStatusFilterValue>> = [
  { value: 'all', label: 'Semua status' },
  ...ALL_ORDER_STATUS_LIST.map((status) => ({
    value: status,
    label: ORDER_STATUS_META[status].label,
  })),
]

export type OrdersListProps = {
  items: readonly ExtendedOrderListItem[]
  total: number
  page: number
  pageSize: number
  isLoading: boolean
  isError: boolean
  errorMessage?: string
  search: string
  paymentFilter: PaymentFilterValue
  statusFilter: OrderStatusFilterValue
  dateRange: DateRange
  hasActiveFilters: boolean
  onSearchChange: (value: string) => void
  onPaymentFilterChange: (value: PaymentFilterValue) => void
  onStatusFilterChange: (value: OrderStatusFilterValue) => void
  onDateRangeChange: (value: DateRange) => void
  onResetFilters: () => void
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  onRetry: () => void
  onOpenOrder: (orderId: string, initialMode?: 'detail' | 'payment') => void
}

/** Renders searchable, filterable orders with compact mobile cards and desktop data table. */
export function OrdersList({
  items,
  total,
  page,
  pageSize,
  isLoading,
  isError,
  errorMessage,
  search,
  paymentFilter,
  statusFilter,
  dateRange,
  hasActiveFilters,
  onSearchChange,
  onPaymentFilterChange,
  onStatusFilterChange,
  onDateRangeChange,
  onResetFilters,
  onPageChange,
  onPageSizeChange,
  onRetry,
  onOpenOrder,
}: OrdersListProps) {
  const toolbar = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchInput
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Cari nomor transaksi, pelanggan, WA, atau rak…"
          aria-label="Cari transaksi"
          containerClassName="md:flex-1"
          className="h-11 shadow-xs md:shadow-none"
        />

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:flex md:shrink-0 md:items-center">
          <SimpleSelect
            options={ORDER_STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onValueChange={onStatusFilterChange}
            ariaLabel="Filter status pesanan"
            triggerClassName="md:w-44"
          />

          <DateRangePicker
            value={dateRange}
            onChange={onDateRangeChange}
            allowClear
            placeholder="Rentang tanggal"
            aria-label="Filter tanggal transaksi"
            className="md:w-56"
          />
        </div>
      </div>

      {/* Horizontal scrolling payment filter pills with edge fades on mobile */}
      <div className="-mx-5 px-5 md:mx-0 md:px-0">
        <div
          role="group"
          aria-label="Filter status pembayaran"
          className="flex flex-nowrap items-center gap-2 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-12px),transparent)] px-3 py-0.5 md:flex-wrap md:mask-none md:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {PAYMENT_FILTER_OPTIONS.map((option) => {
            const isActive = paymentFilter === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => onPaymentFilterChange(option.value)}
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

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-full px-3 text-sm font-medium whitespace-nowrap text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-9"
            >
              Reset filter
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )

  let listContent
  if (isLoading) {
    listContent = (
      <ResponsiveListSkeleton rows={6} columns={6} ariaLabel="Memuat daftar transaksi" />
    )
  } else if (isError) {
    listContent = (
      <ErrorState
        title="Daftar transaksi gagal dimuat"
        description={errorMessage ?? 'Periksa sambungan lalu coba lagi.'}
        onRetry={onRetry}
      />
    )
  } else if (items.length === 0) {
    listContent = (
      <EmptyState
        icon={ReceiptTextIcon}
        title={hasActiveFilters ? 'Tidak ada transaksi yang cocok' : 'Belum ada transaksi'}
        description={
          hasActiveFilters
            ? 'Ubah kata kunci pencarian atau pilih filter status lain.'
            : 'Transaksi baru dari kasir akan tampil di sini.'
        }
        action={
          hasActiveFilters ? (
            <Button type="button" variant="outline" onClick={onResetFilters}>
              Tampilkan semua transaksi
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    listContent = (
      <ResponsiveDataList
        items={items}
        getKey={(order) => order.id}
        pagination={{
          page,
          pageSize,
          total,
          onPageChange,
          onPageSizeChange,
          itemLabel: 'transaksi',
          ariaLabel: 'Paginasi daftar transaksi',
        }}
        desktopTableHeader={
          <TableRow>
            <TableHead>Transaksi</TableHead>
            <TableHead>Pelanggan</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Pembayaran</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(order) => {
          const orderCode = order.orderNumber ?? order.code
          const grandTotal = order.totalAmount ?? order.total
          const remaining = getRemainingAmount(order)
          const statusMeta = ORDER_STATUS_META[order.status]
          const canSettle = remaining > 0 && order.status !== 'cancelled'

          return (
            <TableRow key={order.id}>
              <TableCell>
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => onOpenOrder(order.id, 'detail')}
                    className="w-fit cursor-pointer text-left font-mono text-sm font-semibold text-foreground hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {orderCode}
                  </button>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {formatOrderDateTime(order.orderDate ?? order.createdAt)}
                  </span>
                </div>
              </TableCell>

              <TableCell>
                <div className="flex max-w-56 flex-col">
                  <TruncatedText
                    as="span"
                    text={order.customerName}
                    className="font-medium text-foreground"
                  />
                  {order.customerWhatsapp ? (
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {order.customerWhatsapp}
                    </span>
                  ) : null}
                </div>
              </TableCell>

              <TableCell>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  {order.storageRack ? (
                    <span className="text-sm text-muted-foreground">Rak {order.storageRack}</span>
                  ) : null}
                </div>
              </TableCell>

              <TableCell>
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge status={order.paymentStatus} />
                  {canSettle ? (
                    <span className="text-sm text-muted-foreground tabular-nums">
                      Sisa {formatCurrency(remaining)}
                    </span>
                  ) : null}
                </div>
              </TableCell>

              <TableCell className="text-right">
                <Money amount={grandTotal} className="font-semibold" />
              </TableCell>

              <TableCell className="text-right">
                <div className="inline-flex items-center justify-end gap-2">
                  {canSettle ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenOrder(order.id, 'payment')}
                    >
                      <WalletIcon className="size-4" aria-hidden="true" />
                      Pelunasan
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenOrder(order.id, 'detail')}
                  >
                    <EyeIcon className="size-4" aria-hidden="true" />
                    Detail
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          )
        }}
        renderMobileCard={(order) => {
          const orderCode = order.orderNumber ?? order.code
          const grandTotal = order.totalAmount ?? order.total
          const remaining = getRemainingAmount(order)
          const statusMeta = ORDER_STATUS_META[order.status]
          const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus]
          const canSettle = remaining > 0 && order.status !== 'cancelled'

          return (
            <Card className="min-w-0 p-4">
              <button
                type="button"
                onClick={() => onOpenOrder(order.id, 'detail')}
                className="flex w-full min-w-0 cursor-pointer flex-col gap-2 text-left focus-visible:rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[15px] font-semibold text-foreground">
                      {orderCode}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                      {formatOrderDateTime(order.orderDate ?? order.createdAt)}
                    </p>
                  </div>
                  <Money amount={grandTotal} className="shrink-0 text-base font-bold" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[15px] font-medium text-foreground">
                    {order.customerName}
                  </p>
                  {order.storageRack ? (
                    <span className="text-sm text-muted-foreground">Rak {order.storageRack}</span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
                  {canSettle ? (
                    <span className="text-sm font-medium text-due tabular-nums">
                      Sisa {formatCurrency(remaining)}
                    </span>
                  ) : null}
                </div>
              </button>

              <div className="mt-3 flex items-center gap-2 border-t border-border/60 pt-3">
                {canSettle ? (
                  <Button
                    type="button"
                    variant="default"
                    className="min-h-11 flex-1"
                    onClick={() => onOpenOrder(order.id, 'payment')}
                  >
                    <WalletIcon className="size-4" aria-hidden="true" />
                    Pelunasan
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  className={cn('min-h-11', canSettle ? 'flex-1' : 'w-full')}
                  onClick={() => onOpenOrder(order.id, 'detail')}
                >
                  <EyeIcon className="size-4" aria-hidden="true" />
                  Detail transaksi
                </Button>
              </div>
            </Card>
          )
        }}
      />
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {toolbar}
      {listContent}
    </div>
  )
}
