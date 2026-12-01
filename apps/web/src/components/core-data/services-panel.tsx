import type {
  ProductionStepKeyDTO,
  ServiceInventoryUsageDTO,
  ServiceWorkflowStepDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  LayersIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SimpleSelect } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { TruncatedText } from '@/components/ui/tooltip'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import { useDeleteLaundryService, useSaveLaundryService } from '@/hooks/api/useLaundryResources'
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  PRODUCTION_STEP_KEY_LIST,
  PRODUCTION_STEP_LABELS,
  SERVICE_UNITS,
  defaultWorkflowSteps,
  formatStockQuantity,
  getCoreDataErrorInfo,
  useCoreInventoryList,
  useCoreServiceList,
  type ServiceRecordDTO,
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

export function ServicesPanel({
  onToast,
}: {
  onToast: (tone: 'ok' | 'error', text: string) => void
}) {
  const { data: laundryMe } = useLaundryMe()
  const outlets = useMemo(() => laundryMe?.outlets ?? [], [laundryMe?.outlets])
  const outletMap = useMemo(() => new Map(outlets.map((outlet) => [outlet.id, outlet])), [outlets])

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingService, setEditingService] = useState<ServiceRecordDTO | null>(null)
  const [deletingService, setDeletingService] = useState<ServiceRecordDTO | null>(null)
  const [blockedService, setBlockedService] = useState<ServiceRecordDTO | null>(null)

  const trimmedSearch = search.trim()
  const { data, isPending, isError, error, refetch } = useCoreServiceList({
    limit: pageSize,
    offset: (page - 1) * pageSize,
    search: trimmedSearch || undefined,
  })
  const { mutateAsync: deleteService, isPending: isDeleting } = useDeleteLaundryService()
  const { mutateAsync: saveService, isPending: isDeactivating } = useSaveLaundryService()

  const services = data?.items ?? []
  const total = data?.total ?? 0
  const errorMessage = isError
    ? getCoreDataErrorInfo(error, 'Daftar layanan gagal dimuat.').message
    : ''

  const openCreate = () => {
    setEditingService(null)
    setModalOpen(true)
  }

  const openEdit = (service: ServiceRecordDTO) => {
    setEditingService(service)
    setModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!deletingService) return
    try {
      await deleteService(deletingService.id)
      setDeletingService(null)
      onToast('ok', 'Layanan dihapus')
    } catch (deleteError) {
      const info = getCoreDataErrorInfo(deleteError, 'Gagal menghapus layanan.')
      if (info.isConflict) {
        const target = deletingService
        setDeletingService(null)
        setBlockedService(target)
      } else {
        setDeletingService(null)
        onToast('error', info.message)
      }
    }
  }

  const handleDeactivateBlocked = async () => {
    if (!blockedService) return
    try {
      await saveService({
        id: blockedService.id,
        body: { isActive: false },
      })
      setBlockedService(null)
      onToast('ok', 'Layanan dinonaktifkan')
    } catch (deactivateError) {
      onToast(
        'error',
        getCoreDataErrorInfo(deactivateError, 'Gagal menonaktifkan layanan.').message,
      )
    }
  }

  let contentView
  if (isPending) {
    contentView = <ResponsiveListSkeleton rows={4} columns={6} ariaLabel="Memuat daftar layanan" />
  } else if (isError) {
    contentView = <ErrorState description={errorMessage} onRetry={() => void refetch()} />
  } else if (services.length === 0) {
    contentView = (
      <EmptyState
        icon={LayersIcon}
        title={trimmedSearch ? 'Layanan tidak ditemukan' : 'Belum ada layanan'}
        description={
          trimmedSearch
            ? 'Ubah kata kunci pencarian atau buat layanan baru.'
            : 'Tambahkan layanan laundry beserta langkah produksi dan resep pemakaian inventori.'
        }
        action={
          !trimmedSearch ? (
            <Button type="button" onClick={openCreate}>
              Tambah layanan
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    contentView = (
      <ResponsiveDataList
        items={services}
        getKey={(service) => service.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>Layanan</TableHead>
            <TableHead>Tarif & Estimasi</TableHead>
            <TableHead>Alur Produksi</TableHead>
            <TableHead>Resep Bahan</TableHead>
            <TableHead>Outlet</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(service) => (
          <TableRow>
            <TableCell className="max-w-60">
              <TruncatedText as="p" text={service.name} className="font-semibold text-foreground" />
              {service.description ? (
                <TruncatedText
                  as="p"
                  text={service.description}
                  className="text-sm text-muted-foreground"
                />
              ) : null}
            </TableCell>
            <TableCell className="whitespace-nowrap tabular-nums">
              <p className="font-semibold text-foreground">
                {formatCurrency(service.price)} / {service.unit}
              </p>
              <p className="text-sm text-muted-foreground">{service.estimatedHours} jam</p>
            </TableCell>
            <TableCell>
              <p className="text-sm font-medium text-foreground tabular-nums">
                {service.steps.length} langkah
              </p>
              <TruncatedText
                as="p"
                text={service.steps.map((s) => PRODUCTION_STEP_LABELS[s.stepKey]).join(', ')}
                className="max-w-52 text-sm text-muted-foreground"
              />
            </TableCell>
            <TableCell className="tabular-nums">
              {service.inventoryUsage.length > 0 ? (
                <Badge variant="capital">{service.inventoryUsage.length} bahan</Badge>
              ) : (
                <span className="text-sm text-muted-foreground">Tidak ada</span>
              )}
            </TableCell>
            <TableCell>{resolveOutletLabel(service.outletId, outletMap)}</TableCell>
            <TableCell>
              <StatusBadge status={service.isActive ? 'active' : 'inactive'} />
            </TableCell>
            <TableCell className="text-right">
              <RowActionButtons
                itemName={service.name}
                onEdit={() => openEdit(service)}
                onDelete={() => setDeletingService(service)}
              />
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(service) => (
          <Card className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <TruncatedText as="p" text={service.name} className="text-base font-semibold" />
                <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                  {formatCurrency(service.price)} / {service.unit} · {service.estimatedHours} jam
                </p>
              </div>
              <StatusBadge status={service.isActive ? 'active' : 'inactive'} />
            </div>

            {service.description ? (
              <TruncatedText
                as="p"
                text={service.description}
                className="mt-2 text-sm text-muted-foreground"
              />
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <Badge variant="muted">{resolveOutletLabel(service.outletId, outletMap)}</Badge>
              <Badge variant="income">{service.steps.length} langkah</Badge>
              {service.inventoryUsage.length > 0 ? (
                <Badge variant="capital">{service.inventoryUsage.length} bahan</Badge>
              ) : null}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
              <TruncatedText
                as="p"
                lines={1}
                text={service.steps.map((s) => PRODUCTION_STEP_LABELS[s.stepKey]).join(', ')}
                className="min-w-0 flex-1 text-sm text-muted-foreground"
              />
              <RowActionButtons
                size="mobile"
                itemName={service.name}
                onEdit={() => openEdit(service)}
                onDelete={() => setDeletingService(service)}
              />
            </div>
          </Card>
        )}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'layanan',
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
        searchPlaceholder="Cari nama layanan..."
        createLabel="Tambah layanan"
        onCreate={openCreate}
      />

      {contentView}

      <ServiceFormModal
        key={editingService?.id ?? (modalOpen ? 'create-open' : 'closed')}
        open={modalOpen}
        service={editingService}
        outlets={outlets}
        onOpenChange={(nextOpen) => {
          setModalOpen(nextOpen)
          if (!nextOpen) setEditingService(null)
        }}
        onSaved={(message) => {
          setModalOpen(false)
          setEditingService(null)
          onToast('ok', message)
        }}
      />

      <ResponsiveConfirmDeleteModal
        open={deletingService !== null}
        loading={isDeleting}
        title="Hapus layanan"
        itemName={deletingService?.name ?? 'Layanan'}
        impactText="Layanan yang belum dipakai transaksi akan dihapus permanen."
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeletingService(null)
        }}
        onConfirm={handleConfirmDelete}
      />

      <ResponsiveBlockedDeleteModal
        open={blockedService !== null}
        loading={isDeactivating}
        title="Layanan sedang dipakai transaksi"
        description={`${blockedService?.name ?? 'Layanan ini'} sudah terhubung ke riwayat pesanan sehingga tidak dapat dihapus. Anda dapat menonaktifkannya agar tidak muncul lagi di kasir.`}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setBlockedService(null)
        }}
        onDeactivate={() => void handleDeactivateBlocked()}
      />
    </div>
  )
}

type RecipeDraftRow = {
  inventoryItemId: string
  quantityText: string
}

function ServiceFormModal({
  open,
  service,
  outlets,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  service: ServiceRecordDTO | null
  outlets: ReadonlyArray<{ id: string; name: string; code: string }>
  onOpenChange: (open: boolean) => void
  onSaved: (message: string) => void
}) {
  const isEditing = service !== null
  const { mutateAsync: saveService } = useSaveLaundryService()
  const { data: inventoryPage } = useCoreInventoryList({ limit: 100 }, open)
  const inventoryItems = useMemo(() => inventoryPage?.items ?? [], [inventoryPage?.items])

  const [name, setName] = useState(service?.name ?? '')
  const [outletScope, setOutletScope] = useState(service?.outletId ?? 'all')
  const [unit, setUnit] = useState(service?.unit ?? 'kg')
  const [priceInput, setPriceInput] = useState(service ? formatCurrencyInput(service.price) : '')
  const [estimatedHours, setEstimatedHours] = useState(
    service ? String(service.estimatedHours) : '24',
  )
  const [description, setDescription] = useState(service?.description ?? '')
  const [isActive, setIsActive] = useState(service?.isActive ?? true)
  const [steps, setSteps] = useState<ServiceWorkflowStepDTO[]>(() =>
    service && service.steps.length > 0 ? [...service.steps] : defaultWorkflowSteps(),
  )
  const [recipes, setRecipes] = useState<RecipeDraftRow[]>(() =>
    (service?.inventoryUsage ?? []).map((usage) => ({
      inventoryItemId: usage.inventoryItemId,
      quantityText: String(usage.quantityPerUnit),
    })),
  )

  const [errors, setErrors] = useState<{
    form?: string
    name?: string
    price?: string
    estimatedHours?: string
    steps?: string
    recipes?: string
  }>({})
  const [isPending, setIsPending] = useState(false)

  const activeStepKeys = useMemo(() => new Set(steps.map((s) => s.stepKey)), [steps])
  const inactiveStepKeys = useMemo(
    () => PRODUCTION_STEP_KEY_LIST.filter((key) => !activeStepKeys.has(key)),
    [activeStepKeys],
  )
  const inventoryMap = useMemo(
    () => new Map(inventoryItems.map((item) => [item.id, item])),
    [inventoryItems],
  )

  const addStep = (stepKey: ProductionStepKeyDTO) => {
    setSteps((prev) => [...prev, { stepKey, sortOrder: prev.length, isRequired: true }])
    setErrors((prev) => ({ ...prev, steps: undefined }))
  }

  const removeStep = (stepKey: ProductionStepKeyDTO) => {
    if (steps.length <= 1) {
      setErrors((prev) => ({ ...prev, steps: 'Minimal harus ada satu langkah produksi.' }))
      return
    }
    setSteps((prev) =>
      prev.filter((s) => s.stepKey !== stepKey).map((s, idx) => ({ ...s, sortOrder: idx })),
    )
    setErrors((prev) => ({ ...prev, steps: undefined }))
  }

  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= steps.length) return
    setSteps((prev) => {
      const next = [...prev]
      const currentItem = next[index]
      const targetItem = next[target]
      if (!currentItem || !targetItem) return prev
      next[index] = targetItem
      next[target] = currentItem
      return next.map((item, idx) => ({ ...item, sortOrder: idx }))
    })
  }

  const toggleStepRequired = (stepKey: ProductionStepKeyDTO) => {
    setSteps((prev) =>
      prev.map((step) =>
        step.stepKey === stepKey ? { ...step, isRequired: !step.isRequired } : step,
      ),
    )
  }

  const addRecipeRow = () => {
    const usedIds = new Set(recipes.map((r) => r.inventoryItemId))
    const nextItem = inventoryItems.find((item) => !usedIds.has(item.id))
    if (!nextItem) return
    setRecipes((prev) => [...prev, { inventoryItemId: nextItem.id, quantityText: '1' }])
    setErrors((prev) => ({ ...prev, recipes: undefined }))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = name.trim()
    const priceDigits = parseCurrencyInput(priceInput)
    const parsedPrice = priceDigits ? Number(priceDigits) : Number.NaN
    const parsedHours = Number(estimatedHours)

    const nextErrors: typeof errors = {}
    if (!trimmedName) nextErrors.name = 'Nama layanan wajib diisi.'
    if (!Number.isInteger(parsedPrice) || parsedPrice < 0) {
      nextErrors.price = 'Harga layanan wajib diisi dengan angka valid.'
    }
    if (!Number.isInteger(parsedHours) || parsedHours < 0) {
      nextErrors.estimatedHours = 'Estimasi jam harus bilangan bulat 0 atau lebih.'
    }
    if (steps.length === 0) {
      nextErrors.steps = 'Minimal satu langkah produksi wajib dipilih.'
    }

    const parsedRecipes: ServiceInventoryUsageDTO[] = []
    const seenInventoryIds = new Set<string>()
    for (const row of recipes) {
      const qty = Number(row.quantityText.replace(',', '.'))
      if (!row.inventoryItemId) {
        nextErrors.recipes = 'Pilih item inventori untuk setiap baris resep.'
        break
      }
      if (seenInventoryIds.has(row.inventoryItemId)) {
        nextErrors.recipes = 'Item inventori tidak boleh duplikat dalam satu layanan.'
        break
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        nextErrors.recipes = 'Takaran pemakaian bahan harus lebih dari 0.'
        break
      }
      seenInventoryIds.add(row.inventoryItemId)
      parsedRecipes.push({
        inventoryItemId: row.inventoryItemId,
        quantityPerUnit: qty,
      })
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setIsPending(true)
    setErrors({})
    try {
      await saveService({
        id: service?.id,
        body: {
          outletId: outletScope === 'all' ? null : outletScope,
          name: trimmedName,
          description: description.trim() || null,
          unit,
          price: parsedPrice,
          estimatedHours: parsedHours,
          isActive,
          steps: steps.map((step, index) => ({
            stepKey: step.stepKey,
            sortOrder: index,
            isRequired: step.isRequired,
          })),
          inventoryUsage: parsedRecipes,
        },
      })
      onSaved(isEditing ? 'Layanan diperbarui' : 'Layanan ditambahkan')
    } catch (submitError) {
      setErrors({
        form: getCoreDataErrorInfo(submitError, 'Gagal menyimpan layanan.').message,
      })
    } finally {
      setIsPending(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      dismissible={!isPending}
      title={isEditing ? `Ubah ${service.name}` : 'Tambah layanan'}
      description="Atur tarif, langkah checklist produksi, dan resep pemakaian stok otomatis."
      className="sm:max-w-2xl"
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
      footer={
        <ResponsiveFormFooter
          formId="service-form"
          submitLabel={isEditing ? 'Simpan perubahan' : 'Simpan layanan'}
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="service-form"
        className="flex flex-col gap-5"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormErrorAlert message={errors.form} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Nama layanan" htmlFor="service-name" required error={errors.name}>
            <Input
              id="service-name"
              value={name}
              maxLength={120}
              placeholder="Contoh: Cuci Komplit Setrika"
              disabled={isPending}
              onChange={(event) => {
                setName(event.target.value)
                setErrors((prev) => ({ ...prev, name: undefined, form: undefined }))
              }}
            />
          </FormField>

          <FormField label="Cakupan outlet" htmlFor="service-outlet">
            <OutletScopeSelect
              id="service-outlet"
              outlets={outlets}
              value={outletScope}
              disabled={isPending}
              onValueChange={setOutletScope}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="Satuan" htmlFor="service-unit" required>
            <SimpleSelect
              id="service-unit"
              ariaLabel="Satuan layanan"
              options={SERVICE_UNITS.map((u) => ({ value: u, label: u }))}
              value={unit}
              disabled={isPending}
              onValueChange={setUnit}
            />
          </FormField>

          <FormField label="Harga per satuan" htmlFor="service-price" required error={errors.price}>
            <CurrencyInput
              id="service-price"
              value={priceInput}
              disabled={isPending}
              placeholder="8.000"
              onValueChange={(next) => {
                setPriceInput(next)
                setErrors((prev) => ({ ...prev, price: undefined, form: undefined }))
              }}
            />
          </FormField>

          <FormField
            label="Estimasi selesai (jam)"
            htmlFor="service-hours"
            required
            error={errors.estimatedHours}
          >
            <Input
              id="service-hours"
              inputMode="numeric"
              value={estimatedHours}
              disabled={isPending}
              onChange={(event) => {
                setEstimatedHours(event.target.value.replace(/\D/g, ''))
                setErrors((prev) => ({ ...prev, estimatedHours: undefined, form: undefined }))
              }}
            />
          </FormField>
        </div>

        <FormField
          label="Deskripsi / S&K layanan"
          htmlFor="service-description"
          helperText="Opsional. Catatan khusus pengerjaan atau ketentuan garansi."
        >
          <Textarea
            id="service-description"
            value={description}
            maxLength={500}
            placeholder="Contoh: Minimal 3 kg, tidak termasuk noda tinta permanen."
            disabled={isPending}
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormField>

        <div className="space-y-2.5">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Langkah Produksi ({steps.length} aktif)
            </p>
            <p className="text-sm text-muted-foreground">
              Urutkan langkah yang harus dikerjakan tim workshop untuk layanan ini.
            </p>
          </div>
          {errors.steps ? (
            <p className="text-sm font-medium text-expense" role="alert">
              {errors.steps}
            </p>
          ) : null}

          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {steps.map((step, index) => (
              <div
                key={step.stepKey}
                className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {PRODUCTION_STEP_LABELS[step.stepKey]}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => toggleStepRequired(step.stepKey)}
                    className={cn(
                      'inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      step.isRequired
                        ? 'border-[#054d28]/30 bg-income-soft text-income'
                        : 'border-border bg-muted text-muted-foreground',
                    )}
                  >
                    {step.isRequired ? <CheckIcon className="size-3.5" aria-hidden="true" /> : null}
                    <span>{step.isRequired ? 'Wajib' : 'Opsional'}</span>
                  </button>

                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Naikkan langkah ${PRODUCTION_STEP_LABELS[step.stepKey]}`}
                    disabled={isPending || index === 0}
                    onClick={() => moveStep(index, -1)}
                    className="size-11 rounded-lg"
                  >
                    <ArrowUpIcon className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Turunkan langkah ${PRODUCTION_STEP_LABELS[step.stepKey]}`}
                    disabled={isPending || index === steps.length - 1}
                    onClick={() => moveStep(index, 1)}
                    className="size-11 rounded-lg"
                  >
                    <ArrowDownIcon className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Hapus langkah ${PRODUCTION_STEP_LABELS[step.stepKey]}`}
                    disabled={isPending || steps.length <= 1}
                    onClick={() => removeStep(step.stepKey)}
                    className="size-11 rounded-lg text-expense hover:border-expense/40 hover:text-expense"
                  >
                    <Trash2Icon className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {inactiveStepKeys.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              <p className="text-sm font-medium text-muted-foreground">Tambah langkah lainnya:</p>
              <div className="flex flex-wrap gap-2">
                {inactiveStepKeys.map((stepKey) => (
                  <button
                    key={stepKey}
                    type="button"
                    disabled={isPending}
                    onClick={() => addStep(stepKey)}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-foreground/40 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <PlusIcon className="size-3.5" aria-hidden="true" />
                    <span>{PRODUCTION_STEP_LABELS[stepKey]}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Resep Pemakaian Inventori ({recipes.length})
              </p>
              <p className="text-sm text-muted-foreground">
                Stok otomatis berkurang per 1 {unit} saat pesanan dibuat.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending || recipes.length >= inventoryItems.length}
              onClick={addRecipeRow}
              className="min-h-11"
            >
              <PlusIcon className="size-4" aria-hidden="true" />
              <span>Tambah bahan</span>
            </Button>
          </div>

          {errors.recipes ? (
            <p className="text-sm font-medium text-expense" role="alert">
              {errors.recipes}
            </p>
          ) : null}

          {inventoryItems.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-3.5 py-3 text-sm text-muted-foreground">
              Belum ada item inventori. Tambahkan stok di tab Inventori untuk mengaitkan resep.
            </p>
          ) : recipes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-3.5 py-3 text-sm text-muted-foreground">
              Belum ada bahan tertaut ke layanan ini.
            </p>
          ) : (
            <div className="space-y-2">
              {recipes.map((row, idx) => {
                const selectedItem = inventoryMap.get(row.inventoryItemId)
                const usedInOtherRows = new Set(
                  recipes
                    .filter((_, rowIndex) => rowIndex !== idx)
                    .map((other) => other.inventoryItemId),
                )
                const availableOptions = inventoryItems
                  .filter((item) => !usedInOtherRows.has(item.id))
                  .map((item) => ({
                    value: item.id,
                    label: `${item.name} (${formatStockQuantity(item.stock, item.unit)})`,
                  }))

                return (
                  <div
                    key={`${row.inventoryItemId}-${idx}`}
                    className="flex flex-col gap-2 rounded-xl border border-border bg-muted/25 p-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <SimpleSelect
                        ariaLabel={`Bahan inventori ${idx + 1}`}
                        options={availableOptions}
                        value={row.inventoryItemId}
                        disabled={isPending}
                        onValueChange={(nextId) => {
                          setRecipes((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, inventoryItemId: nextId } : item,
                            ),
                          )
                          setErrors((prev) => ({ ...prev, recipes: undefined }))
                        }}
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2 sm:w-36 sm:flex-initial">
                        <Input
                          inputMode="decimal"
                          aria-label={`Takaran per ${unit}`}
                          value={row.quantityText}
                          disabled={isPending}
                          onChange={(event) => {
                            setRecipes((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, quantityText: event.target.value } : item,
                              ),
                            )
                            setErrors((prev) => ({ ...prev, recipes: undefined }))
                          }}
                        />
                        <span className="shrink-0 text-sm font-medium text-muted-foreground">
                          {selectedItem?.unit ?? 'unit'}
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={`Hapus bahan ${selectedItem?.name ?? idx + 1}`}
                        disabled={isPending}
                        onClick={() =>
                          setRecipes((prev) => prev.filter((_, rowIndex) => rowIndex !== idx))
                        }
                        className="size-11 shrink-0 rounded-lg text-expense hover:border-expense/40 hover:text-expense"
                      >
                        <Trash2Icon className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <ActiveStatusSwitchRow
          id="service-active"
          checked={isActive}
          disabled={isPending}
          description="Layanan nonaktif tidak dapat dipilih pada transaksi baru."
          onCheckedChange={setIsActive}
        />
      </form>
    </ResponsiveModal>
  )
}
