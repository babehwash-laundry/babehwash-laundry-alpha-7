import { useSelector } from '@legendapp/state/react'
import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { QrCodeIcon, WashingMachineIcon } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { PageHeader } from '@/components/layout/page-header'
import {
  extractProductionCode,
  fetchProductionOrderLookup,
  PRODUCTION_FILTER_OPTIONS,
  useProductionOrderLookupQuery,
  useProductionQueueQuery,
  type ProductionFilterKey,
  type ProductionOrderDTO,
  type ProductionQueueItemDTO,
} from '@/components/production/production-api'
import {
  ProductionChecklistCard,
  ProductionChecklistSkeleton,
} from '@/components/production/production-checklist-card'
import { ProductionQueueList } from '@/components/production/production-queue-list'
import { QrScannerSheet } from '@/components/production/qr-scanner-sheet'
import { StorageRackSheet } from '@/components/production/storage-rack-sheet'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/search-input'
import { EmptyState, ErrorState, StatusNotice } from '@/components/ui/states'
import { laundryKeys, useLaundryMe, useLaundryScope } from '@/hooks/api/useLaundryMe'
import { activeStaffRole, isMobileFirstRole } from '@/lib/access'
import { useOptionalAppProfile } from '@/lib/use-app-profile'
import { cn } from '@/lib/utils'
import { ApiClientRequestError } from '@/services/http'
import { outletStore } from '@/stores/outlet'

export const Route = createFileRoute('/app/production')({
  head: () => ({
    meta: [{ title: 'Produksi · Babehwash Laundry Alpha 7' }],
  }),
  component: ProductionPage,
})

function ProductionPage() {
  const profile = useOptionalAppProfile()
  const { data: laundryMe } = useLaundryMe()
  const organizationId = useLaundryScope()
  const outletId = useSelector(outletStore.activeOutletId)
  const queryClient = useQueryClient()

  const staffRole = activeStaffRole(laundryMe?.staffProfiles, profile?.role ?? null)
  const mobileFirst = isMobileFirstRole(staffRole)

  const [filterKey, setFilterKey] = useState<ProductionFilterKey>('queued')
  const [searchText, setSearchText] = useState('')
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [isLookupPending, setIsLookupPending] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [rackSheetOpen, setRackSheetOpen] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  const queueQuery = useProductionQueueQuery(filterKey)
  const lookupQuery = useProductionOrderLookupQuery(selectedCode)

  const filteredQueue = useMemo(() => {
    const rawItems = queueQuery.data ?? []
    const needle = searchText.trim().toLowerCase()
    if (!needle) return rawItems
    return rawItems.filter(
      (item) =>
        item.orderNumber.toLowerCase().includes(needle) ||
        item.serviceNameList.some((name) => name.toLowerCase().includes(needle)) ||
        (item.storageRack?.toLowerCase().includes(needle) ?? false),
    )
  }, [queueQuery.data, searchText])

  const writeOrderCache = (order: ProductionOrderDTO) => {
    if (!organizationId) return
    queryClient.setQueryData(
      [...laundryKeys.resource('production-lookup', organizationId, outletId), order.orderNumber],
      order,
    )
  }

  const handleOrderLoaded = (order: ProductionOrderDTO) => {
    setNotice(null)
    writeOrderCache(order)
    setSelectedCode(order.orderNumber)
  }

  const handleSelectQueueItem = (item: ProductionQueueItemDTO) => {
    setNotice(null)
    setSelectedCode(item.orderNumber)
  }

  const handleManualLookup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const code = extractProductionCode(searchText)
    if (!code) {
      setNotice({ tone: 'error', text: 'Masukkan nomor order untuk mencari pesanan.' })
      return
    }

    setNotice(null)
    setIsLookupPending(true)
    try {
      const order = await fetchProductionOrderLookup(code)
      handleOrderLoaded(order)
    } catch (error) {
      if (error instanceof ApiClientRequestError && error.status === 404) {
        setNotice({
          tone: 'error',
          text: `Pesanan "${code}" tidak ditemukan pada outlet aktif.`,
        })
      } else {
        setNotice({
          tone: 'error',
          text: error instanceof Error ? error.message : 'Gagal mencari pesanan.',
        })
      }
    } finally {
      setIsLookupPending(false)
    }
  }

  const activeOrder = lookupQuery.data ?? null

  const detailContent = selectedCode ? (
    lookupQuery.isPending && !activeOrder ? (
      <ProductionChecklistSkeleton />
    ) : lookupQuery.isError && !activeOrder ? (
      <ErrorState
        title="Checklist pesanan tidak bisa dimuat"
        description={
          lookupQuery.error instanceof Error
            ? lookupQuery.error.message
            : 'Periksa sambungan lalu coba lagi.'
        }
        onRetry={() => void lookupQuery.refetch()}
      />
    ) : activeOrder ? (
      <ProductionChecklistCard
        order={activeOrder}
        staffRole={staffRole}
        isRefreshing={lookupQuery.isFetching}
        onRefresh={() => void lookupQuery.refetch()}
        onOpenRackSheet={() => setRackSheetOpen(true)}
        onOrderUpdated={(updated) => writeOrderCache(updated)}
        onBackToQueue={() => setSelectedCode(null)}
      />
    ) : null
  ) : (
    <EmptyState
      icon={WashingMachineIcon}
      title="Pilih pesanan atau scan QR"
      description="Ketuk salah satu pesanan di antrean atau pindai QR label untuk mengisi checklist workshop."
      action={
        <Button type="button" className="h-11" onClick={() => setScannerOpen(true)}>
          <QrCodeIcon className="size-4" aria-hidden="true" />
          <span>Scan QR Label</span>
        </Button>
      }
    />
  )

  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-4',
        mobileFirst ? 'pb-20 lg:pb-4' : 'pb-20 md:pb-4',
      )}
    >
      <div className={cn('hidden', mobileFirst ? 'lg:block' : 'md:block')}>
        <PageHeader
          title="Produksi Workshop"
          description="Pantau antrean cucian, isi checklist proses, dan tentukan rak penyimpanan."
        >
          <Button type="button" className="h-11 shrink-0" onClick={() => setScannerOpen(true)}>
            <QrCodeIcon className="size-4" aria-hidden="true" />
            <span>Scan QR Label</span>
          </Button>
        </PageHeader>
      </div>

      {notice ? (
        <StatusNotice tone={notice.tone} text={notice.text} onDismiss={() => setNotice(null)} />
      ) : null}

      <div className={cn(selectedCode ? 'hidden lg:block' : 'block')}>
        <form
          onSubmit={(event) => void handleManualLookup(event)}
          className="flex items-center gap-2"
        >
          <SearchInput
            aria-label="Cari nomor order atau layanan"
            placeholder="Cari / masukkan nomor order…"
            value={searchText}
            onChange={(event) => {
              setSearchText(event.target.value)
              if (notice?.tone === 'error') setNotice(null)
            }}
            className="h-11 text-base"
          />
          <Button
            type="submit"
            variant="secondary"
            className="h-11 shrink-0 px-4"
            loading={isLookupPending}
          >
            Buka
          </Button>
        </form>

        <div
          role="tablist"
          aria-label="Filter status produksi"
          className="mt-3 flex scrollbar-none flex-nowrap gap-2 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden"
        >
          {PRODUCTION_FILTER_OPTIONS.map((option) => {
            const isSelected = filterKey === option.key
            return (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setFilterKey(option.key)
                  setNotice(null)
                }}
                className={cn(
                  'inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-97',
                  isSelected
                    ? 'border-[#163300] bg-[#163300] text-white dark:border-primary dark:bg-primary dark:text-primary-foreground'
                    : 'border-border bg-card text-foreground shadow-[0_1px_2px_rgba(14,15,12,0.05)] hover:border-foreground/30',
                )}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <section
          aria-label="Daftar antrean produksi"
          className={cn('min-w-0', selectedCode ? 'hidden lg:block' : 'block')}
        >
          <ProductionQueueList
            items={filteredQueue}
            selectedOrderId={activeOrder?.id ?? null}
            loading={queueQuery.isPending}
            isError={queueQuery.isError}
            errorMessage={queueQuery.error instanceof Error ? queueQuery.error.message : undefined}
            hasSearchFilter={searchText.trim().length > 0}
            onRetry={() => void queueQuery.refetch()}
            onSelectOrder={handleSelectQueueItem}
            onOpenScanner={() => setScannerOpen(true)}
          />
        </section>

        <section
          aria-label="Detail checklist produksi"
          className={cn('min-w-0', selectedCode ? 'block' : 'hidden lg:block')}
        >
          {detailContent}
        </section>
      </div>

      <div
        className={cn(
          'fixed inset-x-0 bottom-[calc(3.3125rem+env(safe-area-inset-bottom))] z-30 border-t border-border/70 bg-background/95 px-5 py-2.5 backdrop-blur-sm',
          mobileFirst ? 'lg:hidden' : 'md:hidden',
        )}
      >
        <div className="mx-auto max-w-xl">
          <Button
            type="button"
            size="lg"
            className="h-12 w-full shadow-[0_2px_6px_rgba(22,51,0,0.18)]"
            onClick={() => setScannerOpen(true)}
          >
            <QrCodeIcon className="size-5" aria-hidden="true" />
            <span>Scan QR Label</span>
          </Button>
        </div>
      </div>

      <QrScannerSheet
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onOrderLoaded={handleOrderLoaded}
      />

      <StorageRackSheet
        open={rackSheetOpen}
        onOpenChange={setRackSheetOpen}
        orderId={activeOrder?.id ?? null}
        orderNumber={activeOrder?.orderNumber ?? null}
        currentRack={activeOrder?.storageRack ?? null}
        onSaved={(nextRack) => {
          if (activeOrder) {
            writeOrderCache({ ...activeOrder, storageRack: nextRack })
          }
          setNotice({
            tone: 'ok',
            text: nextRack
              ? `Rak penyimpanan diperbarui ke Rak ${nextRack}.`
              : 'Lokasi rak penyimpanan dikosongkan.',
          })
        }}
      />
    </div>
  )
}
