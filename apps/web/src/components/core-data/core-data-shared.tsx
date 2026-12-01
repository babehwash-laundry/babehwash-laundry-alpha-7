import { CheckIcon, CircleAlertIcon, PlusIcon, XIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type CoreDataTabId =
  | 'outlets'
  | 'services'
  | 'fragrances'
  | 'master-items'
  | 'inventory'
  | 'payment-methods'
  | 'vouchers'
  | 'staff'

export type CoreDataTabEntry = {
  id: CoreDataTabId
  label: string
}

export const CORE_DATA_TABS: readonly CoreDataTabEntry[] = [
  { id: 'outlets', label: 'Outlet' },
  { id: 'services', label: 'Layanan' },
  { id: 'fragrances', label: 'Parfum' },
  { id: 'master-items', label: 'Item' },
  { id: 'inventory', label: 'Inventori' },
  { id: 'payment-methods', label: 'Pembayaran' },
  { id: 'vouchers', label: 'Voucher' },
  { id: 'staff', label: 'Karyawan' },
]

export type CoreDataToastState = {
  id: number
  tone: 'ok' | 'error'
  text: string
}

export function CoreDataTabBar({
  activeTab,
  onSelectTab,
}: {
  activeTab: CoreDataTabId
  onSelectTab: (tab: CoreDataTabId) => void
}) {
  return (
    <div className="relative -mx-5 md:mx-0">
      <div
        role="tablist"
        aria-label="Kategori data inti"
        className="flex scrollbar-none items-center gap-1.5 overflow-x-auto px-5 py-1 md:flex-wrap md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden"
        style={{
          maskImage:
            'linear-gradient(to right, transparent 0, black 20px, black calc(100% - 20px), transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0, black 20px, black calc(100% - 20px), transparent 100%)',
        }}
      >
        {CORE_DATA_TABS.map((tab) => {
          const isActive = tab.id === activeTab
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectTab(tab.id)}
              className={cn(
                'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-[background-color,color,box-shadow,transform] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-97',
                isActive
                  ? 'bg-[#163300] text-[#9fe870] shadow-[0_1px_2px_rgba(14,15,12,0.16)] dark:bg-[#9fe870] dark:text-[#163300]'
                  : 'border border-border bg-card text-muted-foreground shadow-[0_1px_2px_rgba(14,15,12,0.06)] hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function CoreDataToast({
  toast,
  onDismiss,
}: {
  toast: CoreDataToastState | null
  onDismiss: () => void
}) {
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(onDismiss, 3600)
    return () => window.clearTimeout(timer)
  }, [toast, onDismiss])

  if (!toast) return null

  const isError = toast.tone === 'error'
  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live="polite"
      className={cn(
        'fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 z-50 flex max-w-[calc(100vw-2.5rem)] -translate-x-1/2 animate-in items-center gap-2.5 rounded-full border px-4 py-2 text-sm font-semibold shadow-[0_8px_24px_rgba(14,15,12,0.18)] duration-200 fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none md:bottom-6',
        isError
          ? 'border-expense/35 bg-expense-soft text-expense'
          : 'border-[#054d28]/30 bg-[#163300] text-[#9fe870] dark:border-income/40 dark:bg-[#1f3611] dark:text-[#e2f6d5]',
      )}
    >
      {isError ? (
        <CircleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
      ) : (
        <CheckIcon className="size-4 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">{toast.text}</span>
      <button
        type="button"
        aria-label="Tutup notifikasi"
        onClick={onDismiss}
        className="touch-target -mr-1.5 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-80 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <XIcon className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}

export function CoreDataToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  createLabel,
  onCreate,
  extraControls,
  disabled = false,
}: {
  search: string
  onSearchChange: (value: string) => void
  searchPlaceholder: string
  createLabel?: string
  onCreate?: () => void
  extraControls?: ReactNode
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
        <SearchInput
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          containerClassName="w-full sm:max-w-xs"
        />
        {extraControls}
      </div>

      {createLabel && onCreate ? (
        <Button
          type="button"
          onClick={onCreate}
          disabled={disabled}
          className="w-full shrink-0 md:w-auto"
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          <span>{createLabel}</span>
        </Button>
      ) : null}
    </div>
  )
}

export function ResponsiveFormFooter({
  formId,
  submitLabel,
  cancelLabel = 'Batal',
  loading = false,
  disabled = false,
  onCancel,
}: {
  formId: string
  submitLabel: string
  cancelLabel?: string
  loading?: boolean
  disabled?: boolean
  onCancel: () => void
}) {
  return (
    <div className="flex w-full flex-col gap-2 md:flex-row md:justify-end">
      <Button
        type="submit"
        form={formId}
        loading={loading}
        disabled={disabled}
        className="w-full md:order-2 md:w-auto"
      >
        {submitLabel}
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={Boolean(loading || disabled)}
        onClick={onCancel}
        className="w-full md:order-1 md:w-auto"
      >
        {cancelLabel}
      </Button>
    </div>
  )
}

export function ResponsiveConfirmDeleteModal({
  open,
  onOpenChange,
  title,
  itemName,
  impactText = 'Item ini akan dihapus permanen.',
  confirmLabel = 'Hapus',
  loading = false,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  itemName: string
  impactText?: string
  confirmLabel?: string
  loading?: boolean
  onConfirm: () => void | Promise<void>
}) {
  return (
    <ResponsiveModal
      open={open}
      role="alertdialog"
      dismissible={!loading}
      title={title}
      onOpenChange={(nextOpen) => {
        if (!loading) onOpenChange(nextOpen)
      }}
      footer={
        <div className="flex w-full flex-col gap-2 md:grid md:grid-cols-2">
          <Button
            type="button"
            variant="destructive"
            loading={loading}
            onClick={() => void onConfirm()}
            className="w-full md:order-2"
          >
            {loading ? 'Menghapus...' : confirmLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            className="w-full md:order-1"
          >
            Batal
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
          <p className="text-sm font-semibold break-words text-foreground">{itemName}</p>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{impactText}</p>
      </div>
    </ResponsiveModal>
  )
}

export function ResponsiveBlockedDeleteModal({
  open,
  onOpenChange,
  title,
  description,
  loading = false,
  onDeactivate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  loading?: boolean
  onDeactivate: () => void
}) {
  return (
    <ResponsiveModal
      open={open}
      role="alertdialog"
      dismissible={!loading}
      title={title}
      onOpenChange={(nextOpen) => {
        if (!loading) onOpenChange(nextOpen)
      }}
      footer={
        <div className="flex w-full flex-col gap-2 md:flex-row md:justify-end">
          <Button
            type="button"
            loading={loading}
            onClick={onDeactivate}
            className="w-full md:order-2 md:w-auto"
          >
            Nonaktifkan saja
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            className="w-full md:order-1 md:w-auto"
          >
            Tutup
          </Button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
    </ResponsiveModal>
  )
}

export function ActiveStatusSwitchRow({
  id,
  label = 'Status aktif',
  description,
  checked,
  disabled = false,
  onCheckedChange,
}: {
  id: string
  label?: string
  description?: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-sm font-semibold text-foreground">
          {label}
        </label>
        {description ? (
          <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'touch-target relative inline-flex h-7.75 w-12.75 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          checked ? 'bg-[#163300] dark:bg-[#9fe870]' : 'bg-muted-foreground/30',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'size-5.75 rounded-full bg-white shadow-[0_1px_2px_rgba(14,15,12,0.22)] transition-transform duration-200',
            checked ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  )
}

export function OutletScopeSelect({
  id,
  outlets,
  value,
  onValueChange,
  disabled = false,
  allowAllOutlets = true,
  allOutletsLabel = 'Semua outlet',
  ariaInvalid,
}: {
  id?: string
  outlets: ReadonlyArray<{ id: string; name: string; code: string }>
  value: string
  onValueChange: (value: string) => void
  disabled?: boolean
  allowAllOutlets?: boolean
  allOutletsLabel?: string
  ariaInvalid?: boolean
}) {
  const options: SelectOption<string>[] = [
    ...(allowAllOutlets ? [{ value: 'all', label: allOutletsLabel }] : []),
    ...outlets.map((outlet) => ({
      value: outlet.id,
      label: `${outlet.name} (${outlet.code})`,
    })),
  ]

  return (
    <SimpleSelect
      id={id}
      options={options}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      placeholder="Pilih outlet"
      ariaLabel="Pilih outlet"
      ariaInvalid={ariaInvalid}
    />
  )
}

export function resolveOutletLabel(
  outletId: string | null | undefined,
  outletMap: ReadonlyMap<string, { name: string; code: string }>,
  fallbackAll = 'Semua outlet',
): string {
  if (!outletId) return fallbackAll
  const outlet = outletMap.get(outletId)
  return outlet ? outlet.name : 'Outlet tidak ditemukan'
}
