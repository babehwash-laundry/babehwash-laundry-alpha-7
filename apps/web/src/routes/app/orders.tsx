import { useSelector } from '@legendapp/state/react'
import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Forbidden } from '@/components/auth/access'
import { PageHeader } from '@/components/layout/page-header'
import { DeletionApprovalTab } from '@/components/orders/deletion-approval-tab'
import { OrderDetailSheet } from '@/components/orders/order-detail-sheet'
import { OrderSummaryStrip } from '@/components/orders/order-summary-strip'
import {
  OrdersList,
  type OrderStatusFilterValue,
  type PaymentFilterValue,
} from '@/components/orders/orders-list'
import { useExtendedOrderList, usePendingDeletionCount } from '@/components/orders/orders-queries'
import type { DateRange } from '@/components/ui/date-range-picker'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { SegmentedControl, type SegmentedOption } from '@/components/ui/segmented-control'
import { ResponsiveListSkeleton, StatusNotice } from '@/components/ui/states'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import { activeStaffRole } from '@/lib/access'
import { useAppProfile } from '@/lib/use-app-profile'
import { outletStore } from '@/stores/outlet'

export const Route = createFileRoute('/app/orders')({
  head: () => ({ meta: [{ title: 'Pesanan · Babehwash Laundry Alpha 7' }] }),
  component: OrdersPage,
})

type OrdersTabValue = 'orders' | 'deletions'

function OrdersPage() {
  const { role } = useAppProfile()
  const laundryMeQuery = useLaundryMe()
  const activeOutletId = useSelector(outletStore.activeOutletId)

  const isOwnerOrAdmin = role === 'owner' || role === 'admin'
  const staffRole = activeStaffRole(laundryMeQuery.data?.staffProfiles, role)
  const canViewOrders = isOwnerOrAdmin || staffRole === 'cashier' || staffRole === 'owner'

  const [activeTab, setActiveTab] = useState<OrdersTabValue>('orders')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilterValue>('all')
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilterValue>('all')
  const [dateRange, setDateRange] = useState<DateRange>({ from: '', to: '' })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const [selectedOrder, setSelectedOrder] = useState<{
    id: string
    initialMode: 'detail' | 'payment'
  } | null>(null)

  const [notice, setNotice] = useState<{
    tone: 'ok' | 'error'
    text: string
    detail?: string
  } | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Prevent non-owner/admin users from ever staying on the restricted tab.
  const resolvedTab: OrdersTabValue = isOwnerOrAdmin ? activeTab : 'orders'

  const ordersQuery = useExtendedOrderList({
    outletId: activeOutletId ?? undefined,
    search: debouncedSearch || undefined,
    paymentStatus: paymentFilter === 'all' ? undefined : paymentFilter,
    status: statusFilter === 'all' ? undefined : statusFilter,
    from: dateRange.from || undefined,
    to: dateRange.to || undefined,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  })

  // Strictly gated to owner/admin so cashiers never trigger 403 requests.
  const pendingDeletionCountQuery = usePendingDeletionCount(
    activeOutletId ?? undefined,
    isOwnerOrAdmin,
  )

  if (!isOwnerOrAdmin && laundryMeQuery.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <PageHeader title="Pesanan" />
        <ResponsiveListSkeleton rows={5} columns={5} ariaLabel="Memuat akses halaman pesanan" />
      </div>
    )
  }

  if (!canViewOrders) {
    return <Forbidden />
  }

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    paymentFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(dateRange.from || dateRange.to)

  const resetFilters = () => {
    setSearchInput('')
    setDebouncedSearch('')
    setPaymentFilter('all')
    setStatusFilter('all')
    setDateRange({ from: '', to: '' })
    setPage(1)
  }

  const tabOptions: ReadonlyArray<SegmentedOption<OrdersTabValue>> = [
    { value: 'orders', label: 'Semua transaksi' },
    {
      value: 'deletions',
      label: 'Persetujuan hapus',
      count: pendingDeletionCountQuery.data ?? 0,
    },
  ]

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6">
      <PageHeader title="Pesanan" />

      {notice ? (
        <StatusNotice
          tone={notice.tone}
          text={notice.text}
          detail={notice.detail}
          onDismiss={() => setNotice(null)}
        />
      ) : null}

      <OrderSummaryStrip
        outletId={activeOutletId}
        isOwnerOrAdmin={isOwnerOrAdmin}
        onSelectUnpaidFilter={() => {
          setActiveTab('orders')
          setPaymentFilter('unpaid')
          setPage(1)
        }}
        onSelectDeletionTab={isOwnerOrAdmin ? () => setActiveTab('deletions') : undefined}
      />

      {isOwnerOrAdmin ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            variant="tabs"
            ariaLabel="Tampilan transaksi"
            options={tabOptions}
            value={resolvedTab}
            fullWidthOnMobile
            onValueChange={setActiveTab}
          />
        </div>
      ) : null}

      {resolvedTab === 'deletions' && isOwnerOrAdmin ? (
        <DeletionApprovalTab outletId={activeOutletId} onNotice={setNotice} />
      ) : (
        <OrdersList
          items={ordersQuery.data?.items ?? []}
          total={ordersQuery.data?.total ?? 0}
          page={page}
          pageSize={pageSize}
          isLoading={ordersQuery.isLoading}
          isError={ordersQuery.isError}
          errorMessage={ordersQuery.error instanceof Error ? ordersQuery.error.message : undefined}
          search={searchInput}
          paymentFilter={paymentFilter}
          statusFilter={statusFilter}
          dateRange={dateRange}
          hasActiveFilters={hasActiveFilters}
          onSearchChange={(value) => {
            setSearchInput(value)
            setPage(1)
          }}
          onPaymentFilterChange={(value) => {
            setPaymentFilter(value)
            setPage(1)
          }}
          onStatusFilterChange={(value) => {
            setStatusFilter(value)
            setPage(1)
          }}
          onDateRangeChange={(value) => {
            setDateRange(value)
            setPage(1)
          }}
          onResetFilters={resetFilters}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize)
            setPage(1)
          }}
          onRetry={() => void ordersQuery.refetch()}
          onOpenOrder={(id, initialMode = 'detail') => setSelectedOrder({ id, initialMode })}
        />
      )}

      <OrderDetailSheet
        key={`${selectedOrder?.id ?? 'closed'}-${selectedOrder?.initialMode ?? 'detail'}`}
        orderId={selectedOrder?.id ?? null}
        initialMode={selectedOrder?.initialMode ?? 'detail'}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null)
        }}
        onNotice={setNotice}
      />
    </div>
  )
}
