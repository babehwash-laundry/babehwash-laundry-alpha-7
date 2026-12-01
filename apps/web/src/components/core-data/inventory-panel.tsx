import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BoxesIcon,
  ClipboardCheckIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { RadioCardGroup, type RadioCardOption } from '@/components/ui/radio-card-group'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SimpleSelect } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TruncatedText } from '@/components/ui/tooltip'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import {
  useCreateLaundryInventoryItem,
  useDeleteLaundryInventoryItem,
  useUpdateLaundryInventoryItem,
} from '@/hooks/api/useLaundryResources'
import {
  INVENTORY_MOVEMENT_LABELS,
  formatJakartaDateTime,
  formatStockQuantity,
  getCoreDataErrorInfo,
  useCoreAdjustInventory,
  useCoreInventoryList,
  useCoreInventoryMovementList,
  type InventoryItemRecordDTO,
  type InventoryMovementRecordDTO,
  type InventoryMovementTypeAllDTO,
} from './core-data-api'
import {
  ActiveStatusSwitchRow,
  CoreDataToolbar,
  OutletScopeSelect,
  ResponsiveBlockedDeleteModal,
  ResponsiveConfirmDeleteModal,
  ResponsiveFormFooter,
  resolveOutletLabel,
} from './core-data-shared'

type InventorySubView = 'items' | 'movements'
type StockFilter = 'all' | 'low'

const UNIT_PRESETS = ['ml', 'liter', 'gram', 'kg', 'pcs', 'botol', 'sachet'] as const

const ADJUST_MODE_OPTIONS: readonly RadioCardOption<'in' | 'out' | 'adjustment'>[] = [
  {
    value: 'in',
    label: 'Stok masuk',
    description: 'Restock / belanja bahan baru',
    icon: ArrowDownLeftIcon,
    iconClassName: 'bg-income-soft text-income',
    activeClassName: 'has-data-checked:border-[#054d28]/45 has-data-checked:bg-income-soft/45',
  },
  {
    value: 'out',
    label: 'Stok keluar',
    description: 'Pengurangan manual / rusak',
    icon: ArrowUpRightIcon,
    iconClassName: 'bg-expense-soft text-expense',
    activeClassName: 'has-data-checked:border-expense/45 has-data-checked:bg-expense-soft/45',
  },
  {
    value: 'adjustment',
    label: 'Stok opname',
    description: 'Sesuaikan ke jumlah fisik aktual',
    icon: ClipboardCheckIcon,
    iconClassName: 'bg-capital-soft text-capital',
    activeClassName: 'has-data-checked:border-capital/45 has-data-checked:bg-capital-soft/45',
  },
]

const MOVEMENT_TYPE_FILTER_OPTIONS: ReadonlyArray<{
  value: 'all' | InventoryMovementTypeAllDTO
  label: string
}> = [
  { value: 'all', label: 'Semua mutasi' },
  { value: 'in', label: 'Stok masuk' },
  { value: 'out', label: 'Stok keluar' },
  { value: 'auto_deduct', label: 'Pemakaian order' },
  { value: 'restore', label: 'Pengembalian order' },
  { value: 'adjustment', label: 'Stok opname' },
]

export function InventoryPanel({
  onToast,
}: {
  onToast: (tone: 'ok' | 'error', text: string) => void
}) {
  const { data: laundryMe } = useLaundryMe()
  const outlets = useMemo(() => laundryMe?.outlets ?? [], [laundryMe?.outlets])
  const outletMap = useMemo(() => new Map(outlets.map((outlet) => [outlet.id, outlet])), [outlets])

  const [subView, setSubView] = useState<InventorySubView>('items')
  const [outletFilter, setOutletFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState<StockFilter>('all')
  const [movementTypeFilter, setMovementTypeFilter] = useState<'all' | InventoryMovementTypeAllDTO>(
    'all',
  )
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<InventoryItemRecordDTO | null>(null)
  const [adjustingItem, setAdjustingItem] = useState<InventoryItemRecordDTO | null>(null)
  const [deletingItem, setDeletingItem] = useState<InventoryItemRecordDTO | null>(null)
  const [blockedItem, setBlockedItem] = useState<InventoryItemRecordDTO | null>(null)

  const trimmedSearch = search.trim()
  const itemsQuery = useCoreInventoryList(
    {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      search: trimmedSearch || undefined,
      outletId: outletFilter === 'all' ? undefined : outletFilter,
      lowStockOnly: stockFilter === 'low' ? true : undefined,
    },
    subView === 'items',
  )

  const movementsQuery = useCoreInventoryMovementList(
    {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      search: trimmedSearch || undefined,
      outletId: outletFilter === 'all' ? undefined : outletFilter,
      type: movementTypeFilter === 'all' ? undefined : movementTypeFilter,
    },
    subView === 'movements',
  )

  const { mutateAsync: deleteItem, isPending: isDeleting } = useDeleteLaundryInventoryItem()
  const { mutateAsync: updateItem, isPending: isDeactivating } = useUpdateLaundryInventoryItem()

  const handleConfirmDelete = async () => {
    if (!deletingItem) return
    try {
      await deleteItem(deletingItem.id)
      setDeletingItem(null)
      onToast('ok', 'Item inventori dihapus')
    } catch (deleteError) {
      const info = getCoreDataErrorInfo(deleteError, 'Gagal menghapus item inventori.')
      if (info.isConflict) {
        const target = deletingItem
        setDeletingItem(null)
        setBlockedItem(target)
      } else {
        setDeletingItem(null)
        onToast('error', info.message)
      }
    }
  }

  const handleDeactivateBlocked = async () => {
    if (!blockedItem) return
    try {
      await updateItem({
        id: blockedItem.id,
        body: { isActive: false } as never,
      })
      setBlockedItem(null)
      onToast('ok', 'Item inventori dinonaktifkan')
    } catch (err) {
      onToast('error', getCoreDataErrorInfo(err, 'Gagal menonaktifkan item inventori.').message)
    }
  }

  let listContent
  if (subView === 'items') {
    const items = itemsQuery.data?.items ?? []
    const total = itemsQuery.data?.total ?? 0
    if (itemsQuery.isPending) {
      listContent = (
        <ResponsiveListSkeleton rows={5} columns={6} ariaLabel="Memuat daftar stok inventori" />
      )
    } else if (itemsQuery.isError) {
      listContent = (
        <ErrorState
          description={
            getCoreDataErrorInfo(itemsQuery.error, 'Daftar inventori gagal dimuat.').message
          }
          onRetry={() => void itemsQuery.refetch()}
        />
      )
    } else if (items.length === 0) {
      listContent = (
        <EmptyState
          icon={BoxesIcon}
          title={
            trimmedSearch || stockFilter === 'low'
              ? 'Item inventori tidak ditemukan'
              : 'Belum ada item inventori'
          }
          description={
            stockFilter === 'low'
              ? 'Semua stok berada di atas batas minimum.'
              : 'Catat deterjen, parfum, dan plastik kemasan untuk memantau pemakaian otomatis.'
          }
          action={
            !trimmedSearch && stockFilter === 'all' && outlets.length > 0 ? (
              <Button
                type="button"
                onClick={() => {
                  setEditingItem(null)
                  setItemModalOpen(true)
                }}
              >
                Tambah item inventori
              </Button>
            ) : undefined
          }
        />
      )
    } else {
      listContent = (
        <ResponsiveDataList
          items={items}
          getKey={(item) => item.id}
          desktopTableHeader={
            <TableRow>
              <TableHead>Item Bahan</TableHead>
              <TableHead>Outlet</TableHead>
              <TableHead>Stok Saat Ini</TableHead>
              <TableHead>Minimum</TableHead>
              <TableHead>Kondisi</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          }
          renderDesktopRow={(item) => (
            <TableRow>
              <TableCell>
                <TruncatedText as="p" text={item.name} className="font-semibold text-foreground" />
              </TableCell>
              <TableCell>{resolveOutletLabel(item.outletId, outletMap, '-')}</TableCell>
              <TableCell className="font-semibold text-foreground tabular-nums">
                {formatStockQuantity(item.stock, item.unit)}
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums">
                {formatStockQuantity(item.minStock, item.unit)}
              </TableCell>
              <TableCell>
                <Badge variant={item.isLowStock ? 'expense' : 'income'}>
                  {item.isLowStock ? 'Stok menipis' : 'Aman'}
                </Badge>
              </TableCell>
              <TableCell>
                <StatusBadge status={item.isActive ? 'active' : 'inactive'} />
              </TableCell>
              <TableCell className="text-right">
                <RowActionButtons
                  itemName={item.name}
                  extraActions={
                    <Tooltip content="Restock / Opname">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Sesuaikan stok ${item.name}`}
                        onClick={() => setAdjustingItem(item)}
                      >
                        <SlidersHorizontalIcon className="size-3.5" aria-hidden="true" />
                        <span>Stok</span>
                      </Button>
                    </Tooltip>
                  }
                  onEdit={() => {
                    setEditingItem(item)
                    setItemModalOpen(true)
                  }}
                  onDelete={() => setDeletingItem(item)}
                />
              </TableCell>
            </TableRow>
          )}
          renderMobileCard={(item) => (
            <Card className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <TruncatedText as="p" text={item.name} className="text-base font-semibold" />
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {resolveOutletLabel(item.outletId, outletMap, '-')}
                  </p>
                </div>
                <Badge variant={item.isLowStock ? 'expense' : 'income'}>
                  {item.isLowStock ? 'Stok menipis' : 'Aman'}
                </Badge>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm tabular-nums">
                <span className="rounded-lg bg-muted px-2.5 py-1 font-semibold text-foreground">
                  Stok: {formatStockQuantity(item.stock, item.unit)}
                </span>
                <span className="text-muted-foreground">
                  Min: {formatStockQuantity(item.minStock, item.unit)}
                </span>
                {!item.isActive ? <StatusBadge status="inactive" /> : null}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setAdjustingItem(item)}
                  className="min-h-11 flex-1"
                >
                  <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
                  <span>Restock / Opname</span>
                </Button>
                <RowActionButtons
                  size="mobile"
                  itemName={item.name}
                  onEdit={() => {
                    setEditingItem(item)
                    setItemModalOpen(true)
                  }}
                  onDelete={() => setDeletingItem(item)}
                />
              </div>
            </Card>
          )}
          pagination={{
            page,
            pageSize,
            total,
            itemLabel: 'item inventori',
            onPageChange: setPage,
            onPageSizeChange: (nextSize) => {
              setPageSize(nextSize)
              setPage(1)
            },
          }}
        />
      )
    }
  } else {
    const movements = movementsQuery.data?.items ?? []
    const total = movementsQuery.data?.total ?? 0
    if (movementsQuery.isPending) {
      listContent = (
        <ResponsiveListSkeleton rows={5} columns={5} ariaLabel="Memuat riwayat mutasi stok" />
      )
    } else if (movementsQuery.isError) {
      listContent = (
        <ErrorState
          description={
            getCoreDataErrorInfo(movementsQuery.error, 'Riwayat mutasi gagal dimuat.').message
          }
          onRetry={() => void movementsQuery.refetch()}
        />
      )
    } else if (movements.length === 0) {
      listContent = (
        <EmptyState
          icon={BoxesIcon}
          title="Belum ada riwayat mutasi"
          description="Mutasi masuk, keluar, opname, dan pemakaian order akan tampil di sini."
        />
      )
    } else {
      listContent = (
        <ResponsiveDataList
          items={movements}
          getKey={(m) => m.id}
          desktopTableHeader={
            <TableRow>
              <TableHead>Waktu</TableHead>
              <TableHead>Item & Outlet</TableHead>
              <TableHead>Jenis</TableHead>
              <TableHead>Perubahan</TableHead>
              <TableHead>Saldo Akhir</TableHead>
              <TableHead>Catatan & Pelaku</TableHead>
            </TableRow>
          }
          renderDesktopRow={(m) => <MovementDesktopRow movement={m} outletMap={outletMap} />}
          renderMobileCard={(m) => <MovementMobileCard movement={m} outletMap={outletMap} />}
          pagination={{
            page,
            pageSize,
            total,
            itemLabel: 'mutasi',
            onPageChange: setPage,
            onPageSizeChange: (nextSize) => {
              setPageSize(nextSize)
              setPage(1)
            },
          }}
        />
      )
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Tampilan inventori"
          variant="tabs"
          fullWidthOnMobile
          value={subView}
          onValueChange={(next) => {
            setSubView(next)
            setPage(1)
          }}
          options={[
            { value: 'items', label: 'Daftar Stok' },
            { value: 'movements', label: 'Riwayat Mutasi' },
          ]}
        />

        {subView === 'items' ? (
          <SegmentedControl
            ariaLabel="Filter kondisi stok"
            fullWidthOnMobile
            value={stockFilter}
            onValueChange={(next) => {
              setStockFilter(next)
              setPage(1)
            }}
            options={[
              { value: 'all', label: 'Semua stok' },
              { value: 'low', label: 'Stok menipis' },
            ]}
          />
        ) : null}
      </div>

      <CoreDataToolbar
        search={search}
        onSearchChange={(next) => {
          setSearch(next)
          setPage(1)
        }}
        searchPlaceholder={
          subView === 'items' ? 'Cari nama bahan...' : 'Cari nama bahan atau catatan...'
        }
        createLabel={subView === 'items' ? 'Tambah bahan' : undefined}
        disabled={outlets.length === 0}
        onCreate={
          subView === 'items'
            ? () => {
                setEditingItem(null)
                setItemModalOpen(true)
              }
            : undefined
        }
        extraControls={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {outlets.length > 1 ? (
              <div className="w-full sm:w-48">
                <OutletScopeSelect
                  outlets={outlets}
                  value={outletFilter}
                  onValueChange={(next) => {
                    setOutletFilter(next)
                    setPage(1)
                  }}
                />
              </div>
            ) : null}
            {subView === 'movements' ? (
              <div className="w-full sm:w-48">
                <SimpleSelect
                  ariaLabel="Filter jenis mutasi"
                  options={MOVEMENT_TYPE_FILTER_OPTIONS.map((o) => ({
                    value: o.value,
                    label: o.label,
                  }))}
                  value={movementTypeFilter}
                  onValueChange={(next) => {
                    setMovementTypeFilter(next)
                    setPage(1)
                  }}
                />
              </div>
            ) : null}
          </div>
        }
      />

      {listContent}

      <InventoryItemFormModal
        key={editingItem?.id ?? (itemModalOpen ? 'create-open' : 'closed')}
        open={itemModalOpen}
        item={editingItem}
        outlets={outlets}
        onOpenChange={(nextOpen) => {
          setItemModalOpen(nextOpen)
          if (!nextOpen) setEditingItem(null)
        }}
        onSaved={(message) => {
          setItemModalOpen(false)
          setEditingItem(null)
          onToast('ok', message)
        }}
      />

      <InventoryAdjustModal
        key={adjustingItem?.id ?? 'adjust-closed'}
        open={adjustingItem !== null}
        item={adjustingItem}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setAdjustingItem(null)
        }}
        onSaved={(message) => {
          setAdjustingItem(null)
          onToast('ok', message)
        }}
      />

      <ResponsiveConfirmDeleteModal
        open={deletingItem !== null}
        loading={isDeleting}
        title="Hapus item inventori"
        itemName={deletingItem?.name ?? 'Item inventori'}
        impactText="Item yang belum tertaut ke layanan atau riwayat mutasi akan dihapus permanen."
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeletingItem(null)
        }}
        onConfirm={handleConfirmDelete}
      />

      <ResponsiveBlockedDeleteModal
        open={blockedItem !== null}
        loading={isDeactivating}
        title="Item masih digunakan"
        description={`${blockedItem?.name ?? 'Item ini'} masih tertaut ke resep layanan atau riwayat mutasi stok. Nonaktifkan item jika tidak lagi dipakai.`}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setBlockedItem(null)
        }}
        onDeactivate={() => void handleDeactivateBlocked()}
      />
    </div>
  )
}

function movementBadgeVariant(type: InventoryMovementTypeAllDTO) {
  if (type === 'in' || type === 'restore') return 'income' as const
  if (type === 'out' || type === 'auto_deduct') return 'expense' as const
  return 'capital' as const
}

function MovementDesktopRow({
  movement,
  outletMap,
}: {
  movement: InventoryMovementRecordDTO
  outletMap: ReadonlyMap<string, { name: string; code: string }>
}) {
  const signedQty =
    movement.quantity > 0
      ? `+${formatStockQuantity(movement.quantity, movement.unit)}`
      : formatStockQuantity(movement.quantity, movement.unit)

  return (
    <TableRow>
      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
        {formatJakartaDateTime(movement.createdAt)}
      </TableCell>
      <TableCell>
        <p className="font-semibold text-foreground">{movement.inventoryItemName ?? '-'}</p>
        <p className="text-sm text-muted-foreground">
          {resolveOutletLabel(movement.outletId, outletMap, '-')}
        </p>
      </TableCell>
      <TableCell>
        <Badge variant={movementBadgeVariant(movement.type)}>
          {INVENTORY_MOVEMENT_LABELS[movement.type]}
        </Badge>
      </TableCell>
      <TableCell
        className={
          movement.quantity >= 0
            ? 'font-semibold whitespace-nowrap text-income tabular-nums'
            : 'font-semibold whitespace-nowrap text-expense tabular-nums'
        }
      >
        {signedQty}
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        {formatStockQuantity(movement.balanceAfter, movement.unit)}
      </TableCell>
      <TableCell className="max-w-56">
        <TruncatedText as="p" text={movement.note || '-'} className="text-sm text-foreground" />
        {movement.actorName ? (
          <p className="text-sm text-muted-foreground">{movement.actorName}</p>
        ) : null}
      </TableCell>
    </TableRow>
  )
}

function MovementMobileCard({
  movement,
  outletMap,
}: {
  movement: InventoryMovementRecordDTO
  outletMap: ReadonlyMap<string, { name: string; code: string }>
}) {
  const signedQty =
    movement.quantity > 0
      ? `+${formatStockQuantity(movement.quantity, movement.unit)}`
      : formatStockQuantity(movement.quantity, movement.unit)

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <TruncatedText
            as="p"
            text={movement.inventoryItemName ?? '-'}
            className="text-base font-semibold"
          />
          <p className="text-sm text-muted-foreground">
            {resolveOutletLabel(movement.outletId, outletMap, '-')} ·{' '}
            {formatJakartaDateTime(movement.createdAt)}
          </p>
        </div>
        <span
          className={
            movement.quantity >= 0
              ? 'shrink-0 text-base font-bold text-income tabular-nums'
              : 'shrink-0 text-base font-bold text-expense tabular-nums'
          }
        >
          {signedQty}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Badge variant={movementBadgeVariant(movement.type)}>
          {INVENTORY_MOVEMENT_LABELS[movement.type]}
        </Badge>
        <span className="text-sm text-muted-foreground tabular-nums">
          Saldo: {formatStockQuantity(movement.balanceAfter, movement.unit)}
        </span>
      </div>

      {movement.note || movement.actorName ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {[movement.note, movement.actorName].filter(Boolean).join(' · ')}
        </p>
      ) : null}
    </Card>
  )
}

function InventoryItemFormModal({
  open,
  item,
  outlets,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  item: InventoryItemRecordDTO | null
  outlets: ReadonlyArray<{ id: string; name: string; code: string }>
  onOpenChange: (open: boolean) => void
  onSaved: (message: string) => void
}) {
  const isEditing = item !== null
  const { mutateAsync: createItem } = useCreateLaundryInventoryItem()
  const { mutateAsync: updateItem } = useUpdateLaundryInventoryItem()

  const [outletId, setOutletId] = useState(item?.outletId ?? outlets[0]?.id ?? '')
  const [name, setName] = useState(item?.name ?? '')
  const [unit, setUnit] = useState(item?.unit ?? 'ml')
  const [stockText, setStockText] = useState(item ? String(item.stock) : '0')
  const [minStockText, setMinStockText] = useState(item ? String(item.minStock) : '0')
  const [isActive, setIsActive] = useState(item?.isActive ?? true)

  const [errors, setErrors] = useState<{
    form?: string
    outletId?: string
    name?: string
    unit?: string
    stock?: string
    minStock?: string
  }>({})
  const [isPending, setIsPending] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = name.trim()
    const trimmedUnit = unit.trim()
    const parsedStock = Number(stockText.replace(',', '.'))
    const parsedMinStock = Number(minStockText.replace(',', '.'))

    const nextErrors: typeof errors = {}
    if (!outletId) nextErrors.outletId = 'Pilih outlet untuk item inventori.'
    if (!trimmedName) nextErrors.name = 'Nama bahan wajib diisi.'
    if (!trimmedUnit) nextErrors.unit = 'Satuan stok wajib diisi.'
    if (!isEditing && (!Number.isFinite(parsedStock) || parsedStock < 0)) {
      nextErrors.stock = 'Stok awal harus angka 0 atau lebih.'
    }
    if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
      nextErrors.minStock = 'Batas minimum harus angka 0 atau lebih.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setIsPending(true)
    setErrors({})
    try {
      if (isEditing && item) {
        await updateItem({
          id: item.id,
          body: {
            outletId,
            name: trimmedName,
            unit: trimmedUnit,
            minStock: parsedMinStock,
            isActive,
          } as never,
        })
      } else {
        await createItem({
          outletId,
          name: trimmedName,
          unit: trimmedUnit,
          stock: parsedStock,
          minStock: parsedMinStock,
          isActive,
        } as never)
      }
      onSaved(isEditing ? 'Item inventori diperbarui' : 'Item inventori ditambahkan')
    } catch (submitError) {
      setErrors({
        form: getCoreDataErrorInfo(submitError, 'Gagal menyimpan item inventori.').message,
      })
    } finally {
      setIsPending(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      dismissible={!isPending}
      title={isEditing ? `Ubah ${item.name}` : 'Tambah bahan inventori'}
      description="Pantau stok bahan habis pakai seperti deterjen, parfum, dan plastik."
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
      footer={
        <ResponsiveFormFooter
          formId="inventory-item-form"
          submitLabel={isEditing ? 'Simpan perubahan' : 'Simpan item'}
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="inventory-item-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormErrorAlert message={errors.form} />

        <FormField label="Outlet" htmlFor="inv-outlet" required error={errors.outletId}>
          <OutletScopeSelect
            id="inv-outlet"
            outlets={outlets}
            allowAllOutlets={false}
            value={outletId}
            disabled={isPending}
            ariaInvalid={Boolean(errors.outletId)}
            onValueChange={(next) => {
              setOutletId(next)
              setErrors((prev) => ({ ...prev, outletId: undefined, form: undefined }))
            }}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Nama bahan" htmlFor="inv-name" required error={errors.name}>
            <Input
              id="inv-name"
              value={name}
              maxLength={120}
              placeholder="Contoh: Deterjen Cair"
              disabled={isPending}
              onChange={(event) => {
                setName(event.target.value)
                setErrors((prev) => ({ ...prev, name: undefined, form: undefined }))
              }}
            />
          </FormField>

          <FormField label="Satuan" htmlFor="inv-unit" required error={errors.unit}>
            <SimpleSelect
              id="inv-unit"
              ariaLabel="Satuan stok"
              options={UNIT_PRESETS.map((u) => ({ value: u, label: u }))}
              value={unit}
              disabled={isPending}
              onValueChange={setUnit}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {!isEditing ? (
            <FormField label={`Stok awal (${unit})`} htmlFor="inv-stock" error={errors.stock}>
              <Input
                id="inv-stock"
                inputMode="decimal"
                value={stockText}
                disabled={isPending}
                onChange={(event) => {
                  setStockText(event.target.value)
                  setErrors((prev) => ({ ...prev, stock: undefined, form: undefined }))
                }}
              />
            </FormField>
          ) : null}

          <FormField
            label={`Batas stok minimum (${unit})`}
            htmlFor="inv-min-stock"
            helperText="Tanda stok menipis muncul jika stok sama atau di bawah batas ini."
            error={errors.minStock}
            className={isEditing ? 'sm:col-span-2' : undefined}
          >
            <Input
              id="inv-min-stock"
              inputMode="decimal"
              value={minStockText}
              disabled={isPending}
              onChange={(event) => {
                setMinStockText(event.target.value)
                setErrors((prev) => ({ ...prev, minStock: undefined, form: undefined }))
              }}
            />
          </FormField>
        </div>

        <ActiveStatusSwitchRow
          id="inv-active"
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
      </form>
    </ResponsiveModal>
  )
}

function InventoryAdjustModal({
  open,
  item,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  item: InventoryItemRecordDTO | null
  onOpenChange: (open: boolean) => void
  onSaved: (message: string) => void
}) {
  const { mutateAsync: adjustInventory } = useCoreAdjustInventory()

  const [mode, setMode] = useState<'in' | 'out' | 'adjustment'>('in')
  const [quantityText, setQuantityText] = useState('')
  const [targetStockText, setTargetStockText] = useState(item ? String(item.stock) : '0')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ form?: string; amount?: string }>({})
  const [isPending, setIsPending] = useState(false)

  const currentStock = item?.stock ?? 0
  const parsedOpname = Number(targetStockText.replace(',', '.'))
  const opnameDelta =
    mode === 'adjustment' && Number.isFinite(parsedOpname)
      ? Math.round((parsedOpname - currentStock) * 1000) / 1000
      : null

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!item) return

    if (mode === 'adjustment') {
      if (!Number.isFinite(parsedOpname) || parsedOpname < 0) {
        setErrors({ amount: 'Stok fisik aktual harus 0 atau lebih.' })
        return
      }
    } else {
      const qty = Number(quantityText.replace(',', '.'))
      if (!Number.isFinite(qty) || qty <= 0) {
        setErrors({ amount: 'Jumlah harus lebih dari 0.' })
        return
      }
      if (mode === 'out' && qty > item.stock) {
        setErrors({ amount: 'Jumlah keluar tidak boleh melebihi stok saat ini.' })
        return
      }
    }

    setIsPending(true)
    setErrors({})
    try {
      await adjustInventory({
        id: item.id,
        body:
          mode === 'adjustment'
            ? {
                type: 'adjustment',
                targetStock: parsedOpname,
                note: note.trim() || null,
              }
            : {
                type: mode,
                quantity: Number(quantityText.replace(',', '.')),
                note: note.trim() || null,
              },
      })
      onSaved('Stok inventori diperbarui')
    } catch (adjustError) {
      setErrors({
        form: getCoreDataErrorInfo(adjustError, 'Gagal menyesuaikan stok.').message,
      })
    } finally {
      setIsPending(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      dismissible={!isPending}
      title={item ? `Sesuaikan stok: ${item.name}` : 'Sesuaikan stok'}
      description={
        item ? `Stok saat ini: ${formatStockQuantity(item.stock, item.unit)}` : undefined
      }
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
      footer={
        <ResponsiveFormFooter
          formId="inventory-adjust-form"
          submitLabel="Simpan penyesuaian"
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="inventory-adjust-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormErrorAlert message={errors.form} />

        <FormField label="Jenis penyesuaian">
          <RadioCardGroup
            options={ADJUST_MODE_OPTIONS}
            value={mode}
            disabled={isPending}
            aria-label="Jenis penyesuaian stok"
            className="sm:grid-cols-1"
            onValueChange={(nextMode) => {
              setMode(nextMode)
              setErrors({})
            }}
          />
        </FormField>

        {mode === 'adjustment' ? (
          <FormField
            label={`Jumlah fisik aktual (${item?.unit ?? 'unit'})`}
            htmlFor="adjust-target-stock"
            required
            helperText={
              opnameDelta !== null
                ? `Selisih opname: ${opnameDelta >= 0 ? `+${opnameDelta}` : opnameDelta} ${item?.unit ?? ''}`
                : undefined
            }
            error={errors.amount}
          >
            <Input
              id="adjust-target-stock"
              inputMode="decimal"
              value={targetStockText}
              disabled={isPending}
              onChange={(event) => {
                setTargetStockText(event.target.value)
                setErrors({})
              }}
            />
          </FormField>
        ) : (
          <FormField
            label={`Jumlah ${mode === 'in' ? 'masuk' : 'keluar'} (${item?.unit ?? 'unit'})`}
            htmlFor="adjust-quantity"
            required
            error={errors.amount}
          >
            <Input
              id="adjust-quantity"
              inputMode="decimal"
              value={quantityText}
              placeholder="Contoh: 1000"
              disabled={isPending}
              onChange={(event) => {
                setQuantityText(event.target.value)
                setErrors({})
              }}
            />
          </FormField>
        )}

        <FormField label="Catatan" htmlFor="adjust-note">
          <Textarea
            id="adjust-note"
            value={note}
            maxLength={500}
            placeholder="Contoh: Restock supplier mingguan atau hasil opname gudang"
            disabled={isPending}
            onChange={(event) => setNote(event.target.value)}
          />
        </FormField>
      </form>
    </ResponsiveModal>
  )
}
