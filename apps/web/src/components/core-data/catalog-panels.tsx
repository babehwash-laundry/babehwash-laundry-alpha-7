import type { PaymentMethodDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import {
  CreditCardIcon,
  PackageIcon,
  SparklesIcon,
  TicketPercentIcon,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CurrencyInput } from '@/components/ui/currency-input'
import { DatePicker } from '@/components/ui/date-picker'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SimpleSelect } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import {
  useDeleteLaundryFragrance,
  useDeleteLaundryMasterItem,
  useDeleteLaundryPaymentMethod,
  useDeleteLaundryVoucher,
  useSaveLaundryFragrance,
  useSaveLaundryMasterItem,
  useSaveLaundryPaymentMethod,
  useSaveLaundryVoucher,
} from '@/hooks/api/useLaundryResources'
import {
  formatCurrency,
  formatCurrencyInput,
  formatShortDate,
  parseCurrencyInput,
} from '@/lib/format'
import {
  PAYMENT_CHANNELS,
  getCoreDataErrorInfo,
  isoToJakartaDateInput,
  useCoreFragranceList,
  useCoreMasterItemList,
  useCorePaymentMethodList,
  useCoreVoucherList,
  type PaymentMethodRecordDTO,
  type SimpleCatalogRecordDTO,
  type VoucherRecordDTO,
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

type ToastHandler = (tone: 'ok' | 'error', text: string) => void

export function FragrancesPanel({ onToast }: { onToast: ToastHandler }) {
  const { mutateAsync: saveFragrance } = useSaveLaundryFragrance()
  const { mutateAsync: deleteFragrance } = useDeleteLaundryFragrance()

  return (
    <SimpleCatalogPanel
      onToast={onToast}
      useListHook={useCoreFragranceList}
      saveItem={(input) => saveFragrance(input)}
      deleteItem={(id) => deleteFragrance(id)}
      copy={{
        icon: SparklesIcon,
        singular: 'Parfum',
        pluralLower: 'parfum',
        searchPlaceholder: 'Cari nama parfum...',
        createLabel: 'Tambah parfum',
        emptyTitle: 'Belum ada pilihan parfum',
        emptyDescription: 'Tambahkan varian parfum laundry yang bisa dipilih kasir.',
        namePlaceholder: 'Contoh: Lavender Segar',
        columnLabel: 'Nama Parfum',
        blockedDescription:
          'Parfum ini sudah pernah dipakai pada transaksi sehingga tidak bisa dihapus. Nonaktifkan jika tidak lagi tersedia.',
      }}
    />
  )
}

export function MasterItemsPanel({ onToast }: { onToast: ToastHandler }) {
  const { mutateAsync: saveMasterItem } = useSaveLaundryMasterItem()
  const { mutateAsync: deleteMasterItem } = useDeleteLaundryMasterItem()

  return (
    <SimpleCatalogPanel
      onToast={onToast}
      useListHook={useCoreMasterItemList}
      saveItem={(input) => saveMasterItem(input)}
      deleteItem={(id) => deleteMasterItem(id)}
      copy={{
        icon: PackageIcon,
        singular: 'Item master',
        pluralLower: 'item',
        searchPlaceholder: 'Cari nama item pakaian...',
        createLabel: 'Tambah item',
        emptyTitle: 'Belum ada item master',
        emptyDescription:
          'Tambahkan daftar jenis pakaian atau barang (Kemeja, Jaket, Sprei) untuk pencatatan kasir.',
        namePlaceholder: 'Contoh: Kemeja Lengan Panjang',
        columnLabel: 'Nama Item',
        blockedDescription:
          'Item ini sudah terhubung dengan riwayat pesanan sehingga tidak dapat dihapus. Nonaktifkan jika tidak lagi dipakai.',
      }}
    />
  )
}

function SimpleCatalogPanel({
  onToast,
  useListHook,
  saveItem,
  deleteItem,
  copy,
}: {
  onToast: ToastHandler
  useListHook: typeof useCoreFragranceList
  saveItem: (input: { id?: string; body: unknown }) => Promise<unknown>
  deleteItem: (id: string) => Promise<unknown>
  copy: {
    icon: LucideIcon
    singular: string
    pluralLower: string
    searchPlaceholder: string
    createLabel: string
    emptyTitle: string
    emptyDescription: string
    namePlaceholder: string
    columnLabel: string
    blockedDescription: string
  }
}) {
  const { data: laundryMe } = useLaundryMe()
  const outlets = useMemo(() => laundryMe?.outlets ?? [], [laundryMe?.outlets])
  const outletMap = useMemo(() => new Map(outlets.map((outlet) => [outlet.id, outlet])), [outlets])

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<SimpleCatalogRecordDTO | null>(null)
  const [deletingItem, setDeletingItem] = useState<SimpleCatalogRecordDTO | null>(null)
  const [blockedItem, setBlockedItem] = useState<SimpleCatalogRecordDTO | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isDeactivating, setIsDeactivating] = useState(false)

  const trimmedSearch = search.trim()
  const { data, isPending, isError, error, refetch } = useListHook({
    limit: pageSize,
    offset: (page - 1) * pageSize,
    search: trimmedSearch || undefined,
  })

  const items = data?.items ?? []
  const total = data?.total ?? 0

  const handleConfirmDelete = async () => {
    if (!deletingItem) return
    setIsDeleting(true)
    try {
      await deleteItem(deletingItem.id)
      setDeletingItem(null)
      onToast('ok', `${copy.singular} dihapus`)
    } catch (deleteError) {
      const info = getCoreDataErrorInfo(deleteError, `Gagal menghapus ${copy.pluralLower}.`)
      if (info.isConflict) {
        const target = deletingItem
        setDeletingItem(null)
        setBlockedItem(target)
      } else {
        setDeletingItem(null)
        onToast('error', info.message)
      }
    } finally {
      setIsDeleting(false)
    }
  }

  const handleDeactivateBlocked = async () => {
    if (!blockedItem) return
    setIsDeactivating(true)
    try {
      await saveItem({ id: blockedItem.id, body: { isActive: false } })
      setBlockedItem(null)
      onToast('ok', `${copy.singular} dinonaktifkan`)
    } catch (err) {
      onToast(
        'error',
        getCoreDataErrorInfo(err, `Gagal menonaktifkan ${copy.pluralLower}.`).message,
      )
    } finally {
      setIsDeactivating(false)
    }
  }

  let contentView
  if (isPending) {
    contentView = (
      <ResponsiveListSkeleton
        rows={4}
        columns={4}
        ariaLabel={`Memuat daftar ${copy.pluralLower}`}
      />
    )
  } else if (isError) {
    contentView = (
      <ErrorState
        description={
          getCoreDataErrorInfo(error, `Daftar ${copy.pluralLower} gagal dimuat.`).message
        }
        onRetry={() => void refetch()}
      />
    )
  } else if (items.length === 0) {
    contentView = (
      <EmptyState
        icon={copy.icon}
        title={trimmedSearch ? `${copy.singular} tidak ditemukan` : copy.emptyTitle}
        description={
          trimmedSearch ? 'Ubah kata kunci pencarian atau tambah data baru.' : copy.emptyDescription
        }
        action={
          !trimmedSearch ? (
            <Button
              type="button"
              onClick={() => {
                setEditingItem(null)
                setModalOpen(true)
              }}
            >
              {copy.createLabel}
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    contentView = (
      <ResponsiveDataList
        items={items}
        getKey={(item) => item.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>{copy.columnLabel}</TableHead>
            <TableHead>Outlet</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(item) => (
          <TableRow>
            <TableCell>
              <TruncatedText as="p" text={item.name} className="font-semibold text-foreground" />
            </TableCell>
            <TableCell>{resolveOutletLabel(item.outletId, outletMap)}</TableCell>
            <TableCell>
              <StatusBadge status={item.isActive ? 'active' : 'inactive'} />
            </TableCell>
            <TableCell className="text-right">
              <RowActionButtons
                itemName={item.name}
                onEdit={() => {
                  setEditingItem(item)
                  setModalOpen(true)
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
                  {resolveOutletLabel(item.outletId, outletMap)}
                </p>
              </div>
              <StatusBadge status={item.isActive ? 'active' : 'inactive'} />
            </div>
            <div className="mt-3 flex justify-end border-t border-border/60 pt-3">
              <RowActionButtons
                size="mobile"
                itemName={item.name}
                onEdit={() => {
                  setEditingItem(item)
                  setModalOpen(true)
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
          itemLabel: copy.pluralLower,
          onPageChange: setPage,
          onPageSizeChange: (nextSize) => {
            setPageSize(nextSize)
            setPage(1)
          },
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <CoreDataToolbar
        search={search}
        onSearchChange={(next) => {
          setSearch(next)
          setPage(1)
        }}
        searchPlaceholder={copy.searchPlaceholder}
        createLabel={copy.createLabel}
        onCreate={() => {
          setEditingItem(null)
          setModalOpen(true)
        }}
      />

      {contentView}

      <SimpleCatalogFormModal
        key={editingItem?.id ?? (modalOpen ? 'create-open' : 'closed')}
        open={modalOpen}
        item={editingItem}
        outlets={outlets}
        singular={copy.singular}
        namePlaceholder={copy.namePlaceholder}
        saveItem={saveItem}
        onOpenChange={(nextOpen) => {
          setModalOpen(nextOpen)
          if (!nextOpen) setEditingItem(null)
        }}
        onSaved={(message) => {
          setModalOpen(false)
          setEditingItem(null)
          onToast('ok', message)
        }}
      />

      <ResponsiveConfirmDeleteModal
        open={deletingItem !== null}
        loading={isDeleting}
        title={`Hapus ${copy.pluralLower}`}
        itemName={deletingItem?.name ?? copy.singular}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeletingItem(null)
        }}
        onConfirm={handleConfirmDelete}
      />

      <ResponsiveBlockedDeleteModal
        open={blockedItem !== null}
        loading={isDeactivating}
        title={`${copy.singular} sudah dipakai`}
        description={copy.blockedDescription}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setBlockedItem(null)
        }}
        onDeactivate={() => void handleDeactivateBlocked()}
      />
    </div>
  )
}

function SimpleCatalogFormModal({
  open,
  item,
  outlets,
  singular,
  namePlaceholder,
  saveItem,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  item: SimpleCatalogRecordDTO | null
  outlets: ReadonlyArray<{ id: string; name: string; code: string }>
  singular: string
  namePlaceholder: string
  saveItem: (input: { id?: string; body: unknown }) => Promise<unknown>
  onOpenChange: (open: boolean) => void
  onSaved: (message: string) => void
}) {
  const isEditing = item !== null
  const [name, setName] = useState(item?.name ?? '')
  const [outletScope, setOutletScope] = useState(item?.outletId ?? 'all')
  const [isActive, setIsActive] = useState(item?.isActive ?? true)
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | undefined>()
  const [isPending, setIsPending] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError(`Nama ${singular.toLowerCase()} wajib diisi.`)
      return
    }
    setIsPending(true)
    setError(undefined)
    setFormError(undefined)
    try {
      await saveItem({
        id: item?.id,
        body: {
          name: trimmedName,
          outletId: outletScope === 'all' ? null : outletScope,
          isActive,
        },
      })
      onSaved(isEditing ? `${singular} diperbarui` : `${singular} ditambahkan`)
    } catch (submitError) {
      setFormError(
        getCoreDataErrorInfo(submitError, `Gagal menyimpan ${singular.toLowerCase()}.`).message,
      )
    } finally {
      setIsPending(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      dismissible={!isPending}
      title={isEditing ? `Ubah ${item.name}` : `Tambah ${singular.toLowerCase()}`}
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
      footer={
        <ResponsiveFormFooter
          formId="simple-catalog-form"
          submitLabel={isEditing ? 'Simpan perubahan' : 'Simpan'}
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="simple-catalog-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormErrorAlert message={formError} />

        <FormField label="Nama" htmlFor="simple-catalog-name" required error={error}>
          <Input
            id="simple-catalog-name"
            value={name}
            maxLength={120}
            placeholder={namePlaceholder}
            disabled={isPending}
            onChange={(event) => {
              setName(event.target.value)
              setError(undefined)
              setFormError(undefined)
            }}
          />
        </FormField>

        <FormField label="Cakupan outlet" htmlFor="simple-catalog-outlet">
          <OutletScopeSelect
            id="simple-catalog-outlet"
            outlets={outlets}
            value={outletScope}
            disabled={isPending}
            onValueChange={setOutletScope}
          />
        </FormField>

        <ActiveStatusSwitchRow
          id="simple-catalog-active"
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
      </form>
    </ResponsiveModal>
  )
}

const CHANNEL_LABELS: Record<PaymentMethodDTO, string> = {
  cash: 'Tunai',
  transfer: 'Transfer',
  qris: 'QRIS',
}

export function PaymentMethodsPanel({ onToast }: { onToast: ToastHandler }) {
  const { data: laundryMe } = useLaundryMe()
  const outlets = useMemo(() => laundryMe?.outlets ?? [], [laundryMe?.outlets])
  const outletMap = useMemo(() => new Map(outlets.map((outlet) => [outlet.id, outlet])), [outlets])

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingMethod, setEditingMethod] = useState<PaymentMethodRecordDTO | null>(null)
  const [deletingMethod, setDeletingMethod] = useState<PaymentMethodRecordDTO | null>(null)
  const [blockedMethod, setBlockedMethod] = useState<PaymentMethodRecordDTO | null>(null)

  const trimmedSearch = search.trim()
  const { data, isPending, isError, error, refetch } = useCorePaymentMethodList({
    limit: pageSize,
    offset: (page - 1) * pageSize,
    search: trimmedSearch || undefined,
  })
  const { mutateAsync: deleteMethod, isPending: isDeleting } = useDeleteLaundryPaymentMethod()
  const { mutateAsync: saveMethod, isPending: isDeactivating } = useSaveLaundryPaymentMethod()

  const methods = data?.items ?? []
  const total = data?.total ?? 0

  const handleConfirmDelete = async () => {
    if (!deletingMethod) return
    try {
      await deleteMethod(deletingMethod.id)
      setDeletingMethod(null)
      onToast('ok', 'Metode pembayaran dihapus')
    } catch (deleteError) {
      const info = getCoreDataErrorInfo(deleteError, 'Gagal menghapus metode pembayaran.')
      if (info.isConflict) {
        const target = deletingMethod
        setDeletingMethod(null)
        setBlockedMethod(target)
      } else {
        setDeletingMethod(null)
        onToast('error', info.message)
      }
    }
  }

  const handleDeactivateBlocked = async () => {
    if (!blockedMethod) return
    try {
      await saveMethod({ id: blockedMethod.id, body: { isActive: false } })
      setBlockedMethod(null)
      onToast('ok', 'Metode pembayaran dinonaktifkan')
    } catch (err) {
      onToast('error', getCoreDataErrorInfo(err, 'Gagal menonaktifkan metode pembayaran.').message)
    }
  }

  let contentView
  if (isPending) {
    contentView = (
      <ResponsiveListSkeleton rows={4} columns={5} ariaLabel="Memuat metode pembayaran" />
    )
  } else if (isError) {
    contentView = (
      <ErrorState
        description={getCoreDataErrorInfo(error, 'Daftar metode pembayaran gagal dimuat.').message}
        onRetry={() => void refetch()}
      />
    )
  } else if (methods.length === 0) {
    contentView = (
      <EmptyState
        icon={CreditCardIcon}
        title={trimmedSearch ? 'Metode pembayaran tidak ditemukan' : 'Belum ada metode pembayaran'}
        description="Tambahkan opsi Tunai, Transfer Bank, atau QRIS beserta rekening tujuan."
        action={
          !trimmedSearch ? (
            <Button
              type="button"
              onClick={() => {
                setEditingMethod(null)
                setModalOpen(true)
              }}
            >
              Tambah metode pembayaran
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    contentView = (
      <ResponsiveDataList
        items={methods}
        getKey={(m) => m.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>Nama Metode</TableHead>
            <TableHead>Kanal</TableHead>
            <TableHead>Nomor & Pemilik Rekening</TableHead>
            <TableHead>Outlet</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(method) => (
          <TableRow>
            <TableCell>
              <TruncatedText as="p" text={method.name} className="font-semibold text-foreground" />
            </TableCell>
            <TableCell>
              <Badge variant="capital">{CHANNEL_LABELS[method.channel]}</Badge>
            </TableCell>
            <TableCell>
              {method.accountNumber || method.accountHolder ? (
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground tabular-nums">
                    {method.accountNumber || '-'}
                  </p>
                  <p className="text-sm text-muted-foreground">{method.accountHolder || '-'}</p>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">-</span>
              )}
            </TableCell>
            <TableCell>{resolveOutletLabel(method.outletId, outletMap)}</TableCell>
            <TableCell>
              <StatusBadge status={method.isActive ? 'active' : 'inactive'} />
            </TableCell>
            <TableCell className="text-right">
              <RowActionButtons
                itemName={method.name}
                onEdit={() => {
                  setEditingMethod(method)
                  setModalOpen(true)
                }}
                onDelete={() => setDeletingMethod(method)}
              />
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(method) => (
          <Card className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <TruncatedText as="p" text={method.name} className="text-base font-semibold" />
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {resolveOutletLabel(method.outletId, outletMap)}
                </p>
              </div>
              <StatusBadge status={method.isActive ? 'active' : 'inactive'} />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Badge variant="capital">{CHANNEL_LABELS[method.channel]}</Badge>
              {method.accountNumber ? (
                <span className="text-sm font-medium text-foreground tabular-nums">
                  {method.accountNumber}
                </span>
              ) : null}
              {method.accountHolder ? (
                <span className="text-sm text-muted-foreground">a.n. {method.accountHolder}</span>
              ) : null}
            </div>

            <div className="mt-3 flex justify-end border-t border-border/60 pt-3">
              <RowActionButtons
                size="mobile"
                itemName={method.name}
                onEdit={() => {
                  setEditingMethod(method)
                  setModalOpen(true)
                }}
                onDelete={() => setDeletingMethod(method)}
              />
            </div>
          </Card>
        )}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'metode pembayaran',
          onPageChange: setPage,
          onPageSizeChange: (nextSize) => {
            setPageSize(nextSize)
            setPage(1)
          },
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <CoreDataToolbar
        search={search}
        onSearchChange={(next) => {
          setSearch(next)
          setPage(1)
        }}
        searchPlaceholder="Cari metode pembayaran..."
        createLabel="Tambah metode"
        onCreate={() => {
          setEditingMethod(null)
          setModalOpen(true)
        }}
      />

      {contentView}

      <PaymentMethodFormModal
        key={editingMethod?.id ?? (modalOpen ? 'create-open' : 'closed')}
        open={modalOpen}
        method={editingMethod}
        outlets={outlets}
        onOpenChange={(nextOpen) => {
          setModalOpen(nextOpen)
          if (!nextOpen) setEditingMethod(null)
        }}
        onSaved={(message) => {
          setModalOpen(false)
          setEditingMethod(null)
          onToast('ok', message)
        }}
      />

      <ResponsiveConfirmDeleteModal
        open={deletingMethod !== null}
        loading={isDeleting}
        title="Hapus metode pembayaran"
        itemName={deletingMethod?.name ?? 'Metode pembayaran'}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeletingMethod(null)
        }}
        onConfirm={handleConfirmDelete}
      />

      <ResponsiveBlockedDeleteModal
        open={blockedMethod !== null}
        loading={isDeactivating}
        title="Metode pembayaran sudah dipakai"
        description="Metode ini sudah tercatat di transaksi sehingga tidak dapat dihapus. Nonaktifkan agar tidak muncul lagi di kasir."
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setBlockedMethod(null)
        }}
        onDeactivate={() => void handleDeactivateBlocked()}
      />
    </div>
  )
}

function PaymentMethodFormModal({
  open,
  method,
  outlets,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  method: PaymentMethodRecordDTO | null
  outlets: ReadonlyArray<{ id: string; name: string; code: string }>
  onOpenChange: (open: boolean) => void
  onSaved: (message: string) => void
}) {
  const isEditing = method !== null
  const { mutateAsync: saveMethod } = useSaveLaundryPaymentMethod()

  const [name, setName] = useState(method?.name ?? '')
  const [channel, setChannel] = useState<PaymentMethodDTO>(method?.channel ?? 'transfer')
  const [accountNumber, setAccountNumber] = useState(method?.accountNumber ?? '')
  const [accountHolder, setAccountHolder] = useState(method?.accountHolder ?? '')
  const [outletScope, setOutletScope] = useState(method?.outletId ?? 'all')
  const [isActive, setIsActive] = useState(method?.isActive ?? true)
  const [errors, setErrors] = useState<{ form?: string; name?: string }>({})
  const [isPending, setIsPending] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setErrors({ name: 'Nama metode pembayaran wajib diisi.' })
      return
    }
    setIsPending(true)
    setErrors({})
    try {
      await saveMethod({
        id: method?.id,
        body: {
          name: trimmedName,
          channel,
          accountNumber: accountNumber.trim() || null,
          accountHolder: accountHolder.trim() || null,
          outletId: outletScope === 'all' ? null : outletScope,
          isActive,
        },
      })
      onSaved(isEditing ? 'Metode pembayaran diperbarui' : 'Metode pembayaran ditambahkan')
    } catch (submitError) {
      setErrors({
        form: getCoreDataErrorInfo(submitError, 'Gagal menyimpan metode pembayaran.').message,
      })
    } finally {
      setIsPending(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      dismissible={!isPending}
      title={isEditing ? `Ubah ${method.name}` : 'Tambah metode pembayaran'}
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
      footer={
        <ResponsiveFormFooter
          formId="payment-method-form"
          submitLabel={isEditing ? 'Simpan perubahan' : 'Simpan metode'}
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="payment-method-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormErrorAlert message={errors.form} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Nama metode" htmlFor="pm-name" required error={errors.name}>
            <Input
              id="pm-name"
              value={name}
              maxLength={120}
              placeholder="Contoh: Transfer BCA"
              disabled={isPending}
              onChange={(event) => {
                setName(event.target.value)
                setErrors({})
              }}
            />
          </FormField>

          <FormField label="Kanal pembayaran" htmlFor="pm-channel" required>
            <SimpleSelect
              id="pm-channel"
              ariaLabel="Kanal pembayaran"
              options={PAYMENT_CHANNELS.map((c) => ({ value: c.value, label: c.label }))}
              value={channel}
              disabled={isPending}
              onValueChange={setChannel}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Nomor rekening / ID" htmlFor="pm-account-no">
            <Input
              id="pm-account-no"
              value={accountNumber}
              maxLength={80}
              placeholder="Opsional"
              disabled={isPending}
              onChange={(event) => setAccountNumber(event.target.value)}
            />
          </FormField>

          <FormField label="Atas nama" htmlFor="pm-account-holder">
            <Input
              id="pm-account-holder"
              value={accountHolder}
              maxLength={120}
              placeholder="Opsional"
              disabled={isPending}
              onChange={(event) => setAccountHolder(event.target.value)}
            />
          </FormField>
        </div>

        <FormField label="Cakupan outlet" htmlFor="pm-outlet">
          <OutletScopeSelect
            id="pm-outlet"
            outlets={outlets}
            value={outletScope}
            disabled={isPending}
            onValueChange={setOutletScope}
          />
        </FormField>

        <ActiveStatusSwitchRow
          id="pm-active"
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
      </form>
    </ResponsiveModal>
  )
}

export function VouchersPanel({ onToast }: { onToast: ToastHandler }) {
  const { data: laundryMe } = useLaundryMe()
  const outlets = useMemo(() => laundryMe?.outlets ?? [], [laundryMe?.outlets])
  const outletMap = useMemo(() => new Map(outlets.map((outlet) => [outlet.id, outlet])), [outlets])

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingVoucher, setEditingVoucher] = useState<VoucherRecordDTO | null>(null)
  const [deletingVoucher, setDeletingVoucher] = useState<VoucherRecordDTO | null>(null)
  const [blockedVoucher, setBlockedVoucher] = useState<VoucherRecordDTO | null>(null)

  const trimmedSearch = search.trim()
  const { data, isPending, isError, error, refetch } = useCoreVoucherList({
    limit: pageSize,
    offset: (page - 1) * pageSize,
    search: trimmedSearch || undefined,
  })
  const { mutateAsync: deleteVoucher, isPending: isDeleting } = useDeleteLaundryVoucher()
  const { mutateAsync: saveVoucher, isPending: isDeactivating } = useSaveLaundryVoucher()

  const vouchers = data?.items ?? []
  const total = data?.total ?? 0

  const handleConfirmDelete = async () => {
    if (!deletingVoucher) return
    try {
      await deleteVoucher(deletingVoucher.id)
      setDeletingVoucher(null)
      onToast('ok', 'Voucher dihapus')
    } catch (deleteError) {
      const info = getCoreDataErrorInfo(deleteError, 'Gagal menghapus voucher.')
      if (info.isConflict) {
        const target = deletingVoucher
        setDeletingVoucher(null)
        setBlockedVoucher(target)
      } else {
        setDeletingVoucher(null)
        onToast('error', info.message)
      }
    }
  }

  const handleDeactivateBlocked = async () => {
    if (!blockedVoucher) return
    try {
      await saveVoucher({ id: blockedVoucher.id, body: { isActive: false } })
      setBlockedVoucher(null)
      onToast('ok', 'Voucher dinonaktifkan')
    } catch (err) {
      onToast('error', getCoreDataErrorInfo(err, 'Gagal menonaktifkan voucher.').message)
    }
  }

  const formatVoucherBenefit = (voucher: VoucherRecordDTO) => {
    if (voucher.discountType === 'percent') {
      const cap = voucher.maxDiscount ? ` (maks ${formatCurrency(voucher.maxDiscount)})` : ''
      return `${voucher.value}%${cap}`
    }
    return formatCurrency(voucher.value)
  }

  const formatVoucherPeriod = (voucher: VoucherRecordDTO) => {
    const from = voucher.validFrom
      ? formatShortDate(isoToJakartaDateInput(voucher.validFrom))
      : null
    const until = voucher.validUntil
      ? formatShortDate(isoToJakartaDateInput(voucher.validUntil))
      : null
    if (from && until) return `${from} - ${until}`
    if (from) return `Mulai ${from}`
    if (until) return `Hingga ${until}`
    return 'Tanpa batas waktu'
  }

  let contentView
  if (isPending) {
    contentView = <ResponsiveListSkeleton rows={4} columns={6} ariaLabel="Memuat daftar voucher" />
  } else if (isError) {
    contentView = (
      <ErrorState
        description={getCoreDataErrorInfo(error, 'Daftar voucher gagal dimuat.').message}
        onRetry={() => void refetch()}
      />
    )
  } else if (vouchers.length === 0) {
    contentView = (
      <EmptyState
        icon={TicketPercentIcon}
        title={trimmedSearch ? 'Voucher tidak ditemukan' : 'Belum ada kupon/voucher'}
        description="Buat kode promo nominal atau persentase dengan batas minimal transaksi dan kuota pakai."
        action={
          !trimmedSearch ? (
            <Button
              type="button"
              onClick={() => {
                setEditingVoucher(null)
                setModalOpen(true)
              }}
            >
              Tambah voucher
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    contentView = (
      <ResponsiveDataList
        items={vouchers}
        getKey={(v) => v.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>Kode Voucher</TableHead>
            <TableHead>Potongan</TableHead>
            <TableHead>Min. Transaksi</TableHead>
            <TableHead>Masa Berlaku & Kuota</TableHead>
            <TableHead>Outlet</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(voucher) => (
          <TableRow>
            <TableCell>
              <span className="inline-flex rounded-lg bg-secondary px-2.5 py-1 font-mono text-sm font-bold text-secondary-foreground">
                {voucher.code}
              </span>
            </TableCell>
            <TableCell className="font-semibold text-foreground tabular-nums">
              {formatVoucherBenefit(voucher)}
            </TableCell>
            <TableCell className="tabular-nums">{formatCurrency(voucher.minSubtotal)}</TableCell>
            <TableCell>
              <p className="text-sm text-foreground">{formatVoucherPeriod(voucher)}</p>
              <p className="text-sm text-muted-foreground tabular-nums">
                Terpakai {voucher.usedCount}
                {voucher.usageLimit !== null ? ` / ${voucher.usageLimit}` : ' kali'}
              </p>
            </TableCell>
            <TableCell>{resolveOutletLabel(voucher.outletId, outletMap)}</TableCell>
            <TableCell>
              <StatusBadge status={voucher.isActive ? 'active' : 'inactive'} />
            </TableCell>
            <TableCell className="text-right">
              <RowActionButtons
                itemName={voucher.code}
                onEdit={() => {
                  setEditingVoucher(voucher)
                  setModalOpen(true)
                }}
                onDelete={() => setDeletingVoucher(voucher)}
              />
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(voucher) => (
          <Card className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="inline-flex rounded-lg bg-secondary px-2.5 py-1 font-mono text-sm font-bold text-secondary-foreground">
                  {voucher.code}
                </span>
                <p className="mt-1.5 text-base font-bold text-foreground tabular-nums">
                  {formatVoucherBenefit(voucher)}
                </p>
              </div>
              <StatusBadge status={voucher.isActive ? 'active' : 'inactive'} />
            </div>

            <div className="mt-2.5 space-y-1 text-sm text-muted-foreground tabular-nums">
              <p>
                Min. transaksi {formatCurrency(voucher.minSubtotal)} ·{' '}
                {resolveOutletLabel(voucher.outletId, outletMap)}
              </p>
              <p>
                {formatVoucherPeriod(voucher)} · Terpakai {voucher.usedCount}
                {voucher.usageLimit !== null ? ` / ${voucher.usageLimit}` : ''}
              </p>
            </div>

            <div className="mt-3 flex justify-end border-t border-border/60 pt-3">
              <RowActionButtons
                size="mobile"
                itemName={voucher.code}
                onEdit={() => {
                  setEditingVoucher(voucher)
                  setModalOpen(true)
                }}
                onDelete={() => setDeletingVoucher(voucher)}
              />
            </div>
          </Card>
        )}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'voucher',
          onPageChange: setPage,
          onPageSizeChange: (nextSize) => {
            setPageSize(nextSize)
            setPage(1)
          },
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <CoreDataToolbar
        search={search}
        onSearchChange={(next) => {
          setSearch(next)
          setPage(1)
        }}
        searchPlaceholder="Cari kode voucher..."
        createLabel="Tambah voucher"
        onCreate={() => {
          setEditingVoucher(null)
          setModalOpen(true)
        }}
      />

      {contentView}

      <VoucherFormModal
        key={editingVoucher?.id ?? (modalOpen ? 'create-open' : 'closed')}
        open={modalOpen}
        voucher={editingVoucher}
        outlets={outlets}
        onOpenChange={(nextOpen) => {
          setModalOpen(nextOpen)
          if (!nextOpen) setEditingVoucher(null)
        }}
        onSaved={(message) => {
          setModalOpen(false)
          setEditingVoucher(null)
          onToast('ok', message)
        }}
      />

      <ResponsiveConfirmDeleteModal
        open={deletingVoucher !== null}
        loading={isDeleting}
        title="Hapus voucher"
        itemName={deletingVoucher?.code ?? 'Voucher'}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeletingVoucher(null)
        }}
        onConfirm={handleConfirmDelete}
      />

      <ResponsiveBlockedDeleteModal
        open={blockedVoucher !== null}
        loading={isDeactivating}
        title="Voucher sudah dipakai transaksi"
        description="Voucher ini sudah tercatat pada pesanan sehingga tidak bisa dihapus. Nonaktifkan voucher agar tidak bisa digunakan lagi."
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setBlockedVoucher(null)
        }}
        onDeactivate={() => void handleDeactivateBlocked()}
      />
    </div>
  )
}

function VoucherFormModal({
  open,
  voucher,
  outlets,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  voucher: VoucherRecordDTO | null
  outlets: ReadonlyArray<{ id: string; name: string; code: string }>
  onOpenChange: (open: boolean) => void
  onSaved: (message: string) => void
}) {
  const isEditing = voucher !== null
  const { mutateAsync: saveVoucher } = useSaveLaundryVoucher()

  const [code, setCode] = useState(voucher?.code ?? '')
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>(
    voucher?.discountType ?? 'fixed',
  )
  const [valueInput, setValueInput] = useState(
    voucher
      ? voucher.discountType === 'percent'
        ? String(voucher.value)
        : formatCurrencyInput(voucher.value)
      : '',
  )
  const [minSubtotalInput, setMinSubtotalInput] = useState(
    voucher && voucher.minSubtotal > 0 ? formatCurrencyInput(voucher.minSubtotal) : '0',
  )
  const [maxDiscountInput, setMaxDiscountInput] = useState(
    voucher?.maxDiscount ? formatCurrencyInput(voucher.maxDiscount) : '',
  )
  const [usageLimitText, setUsageLimitText] = useState(
    voucher?.usageLimit ? String(voucher.usageLimit) : '',
  )
  const [validFrom, setValidFrom] = useState(isoToJakartaDateInput(voucher?.validFrom))
  const [validUntil, setValidUntil] = useState(isoToJakartaDateInput(voucher?.validUntil))
  const [outletScope, setOutletScope] = useState(voucher?.outletId ?? 'all')
  const [isActive, setIsActive] = useState(voucher?.isActive ?? true)

  const [errors, setErrors] = useState<{
    form?: string
    code?: string
    value?: string
    validUntil?: string
  }>({})
  const [isPending, setIsPending] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedCode = code.trim().toUpperCase()
    const rawVal =
      discountType === 'percent' ? Number(valueInput) : Number(parseCurrencyInput(valueInput))

    const nextErrors: typeof errors = {}
    if (!normalizedCode) nextErrors.code = 'Kode voucher wajib diisi.'
    if (!Number.isInteger(rawVal) || rawVal < 0) {
      nextErrors.value = 'Nilai diskon wajib diisi dengan bilangan bulat.'
    } else if (discountType === 'percent' && rawVal > 100) {
      nextErrors.value = 'Diskon persentase maksimal 100%.'
    }
    if (validFrom && validUntil && validUntil < validFrom) {
      nextErrors.validUntil = 'Tanggal berakhir harus sama atau setelah tanggal mulai.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const minSubDigits = parseCurrencyInput(minSubtotalInput)
    const minSubtotal = minSubDigits ? Number(minSubDigits) : 0
    const maxDiscDigits = parseCurrencyInput(maxDiscountInput)
    const maxDiscount = discountType === 'percent' && maxDiscDigits ? Number(maxDiscDigits) : null
    const parsedLimit = usageLimitText.trim() ? Number(usageLimitText.trim()) : null

    setIsPending(true)
    setErrors({})
    try {
      await saveVoucher({
        id: voucher?.id,
        body: {
          outletId: outletScope === 'all' ? null : outletScope,
          code: normalizedCode,
          discountType,
          value: rawVal,
          minSubtotal,
          maxDiscount,
          usageLimit: parsedLimit && parsedLimit >= 1 ? parsedLimit : null,
          validFrom: validFrom ? `${validFrom}T00:00:00+07:00` : null,
          validUntil: validUntil ? `${validUntil}T23:59:59+07:00` : null,
          isActive,
        },
      })
      onSaved(isEditing ? 'Voucher diperbarui' : 'Voucher ditambahkan')
    } catch (submitError) {
      setErrors({
        form: getCoreDataErrorInfo(submitError, 'Gagal menyimpan voucher.').message,
      })
    } finally {
      setIsPending(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      dismissible={!isPending}
      title={isEditing ? `Ubah ${voucher.code}` : 'Tambah voucher'}
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
      footer={
        <ResponsiveFormFooter
          formId="voucher-form"
          submitLabel={isEditing ? 'Simpan perubahan' : 'Simpan voucher'}
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="voucher-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormErrorAlert message={errors.form} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Kode voucher" htmlFor="voucher-code" required error={errors.code}>
            <Input
              id="voucher-code"
              value={code}
              maxLength={40}
              placeholder="Contoh: HEMAT10"
              disabled={isPending}
              onChange={(event) => {
                setCode(event.target.value.toUpperCase())
                setErrors((prev) => ({ ...prev, code: undefined, form: undefined }))
              }}
            />
          </FormField>

          <FormField label="Jenis potongan" htmlFor="voucher-type" required>
            <SimpleSelect
              id="voucher-type"
              ariaLabel="Jenis potongan voucher"
              options={[
                { value: 'fixed', label: 'Potongan nominal (Rp)' },
                { value: 'percent', label: 'Persentase (%)' },
              ]}
              value={discountType}
              disabled={isPending}
              onValueChange={(nextType) => {
                setDiscountType(nextType)
                setValueInput('')
                setErrors((prev) => ({ ...prev, value: undefined }))
              }}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label={discountType === 'percent' ? 'Diskon (%)' : 'Nominal potongan'}
            htmlFor="voucher-value"
            required
            error={errors.value}
          >
            {discountType === 'percent' ? (
              <Input
                id="voucher-value"
                inputMode="numeric"
                value={valueInput}
                placeholder="10"
                disabled={isPending}
                onChange={(event) => {
                  setValueInput(event.target.value.replace(/\D/g, ''))
                  setErrors((prev) => ({ ...prev, value: undefined, form: undefined }))
                }}
              />
            ) : (
              <CurrencyInput
                id="voucher-value"
                value={valueInput}
                placeholder="10.000"
                disabled={isPending}
                onValueChange={(next) => {
                  setValueInput(next)
                  setErrors((prev) => ({ ...prev, value: undefined, form: undefined }))
                }}
              />
            )}
          </FormField>

          <FormField label="Minimal transaksi" htmlFor="voucher-min-subtotal">
            <CurrencyInput
              id="voucher-min-subtotal"
              value={minSubtotalInput}
              emptyFallback="0"
              disabled={isPending}
              onValueChange={setMinSubtotalInput}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {discountType === 'percent' ? (
            <FormField
              label="Maksimal potongan"
              htmlFor="voucher-max-discount"
              helperText="Kosongkan jika tanpa batas maksimal."
            >
              <CurrencyInput
                id="voucher-max-discount"
                value={maxDiscountInput}
                placeholder="25.000"
                disabled={isPending}
                onValueChange={setMaxDiscountInput}
              />
            </FormField>
          ) : null}

          <FormField
            label="Batas kuota pemakaian"
            htmlFor="voucher-usage-limit"
            helperText="Kosongkan jika tidak dibatasi."
            className={discountType === 'fixed' ? 'sm:col-span-2' : undefined}
          >
            <Input
              id="voucher-usage-limit"
              inputMode="numeric"
              value={usageLimitText}
              placeholder="Contoh: 100"
              disabled={isPending}
              onChange={(event) => setUsageLimitText(event.target.value.replace(/\D/g, ''))}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Berlaku mulai" htmlFor="voucher-valid-from">
            <DatePicker
              id="voucher-valid-from"
              value={validFrom}
              disabled={isPending}
              placeholder="Opsional"
              onChange={(next) => {
                setValidFrom(next)
                setErrors((prev) => ({ ...prev, validUntil: undefined }))
              }}
            />
          </FormField>

          <FormField label="Berlaku hingga" htmlFor="voucher-valid-until" error={errors.validUntil}>
            <DatePicker
              id="voucher-valid-until"
              value={validUntil}
              min={validFrom || undefined}
              disabled={isPending}
              placeholder="Opsional"
              onChange={(next) => {
                setValidUntil(next)
                setErrors((prev) => ({ ...prev, validUntil: undefined }))
              }}
            />
          </FormField>
        </div>

        <FormField label="Cakupan outlet" htmlFor="voucher-outlet">
          <OutletScopeSelect
            id="voucher-outlet"
            outlets={outlets}
            value={outletScope}
            disabled={isPending}
            onValueChange={setOutletScope}
          />
        </FormField>

        <ActiveStatusSwitchRow
          id="voucher-active"
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
      </form>
    </ResponsiveModal>
  )
}
