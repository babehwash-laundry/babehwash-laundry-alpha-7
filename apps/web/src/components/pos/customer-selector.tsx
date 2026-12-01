import {
  CreateCustomerBodyDTOSchema,
  type CustomerDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PhoneIcon,
  PlusIcon,
  UserIcon,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { Textarea } from '@/components/ui/textarea'
import { useCreateLaundryCustomer, useLaundryCustomerList } from '@/hooks/api/useLaundryResources'
import { cn } from '@/lib/utils'

const GENDER_OPTIONS: readonly SelectOption<'none' | 'male' | 'female'>[] = [
  { value: 'none', label: 'Belum diisi' },
  { value: 'male', label: 'Laki-laki' },
  { value: 'female', label: 'Perempuan' },
]

const SALUTATION_OPTIONS: readonly SelectOption<string>[] = [
  { value: 'none', label: 'Tanpa sapaan' },
  { value: 'Kak', label: 'Kak' },
  { value: 'Pak', label: 'Pak' },
  { value: 'Bu', label: 'Bu' },
  { value: 'Mas', label: 'Mas' },
  { value: 'Mbak', label: 'Mbak' },
]

function normalizeBirthDayMonth(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return null
  if (digits.length === 4) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 4)}`
  }
  const parts = raw
    .trim()
    .split(/[\s/-]+/)
    .filter(Boolean)
  if (parts.length === 2) {
    return `${parts[0]!.padStart(2, '0')}-${parts[1]!.padStart(2, '0')}`
  }
  return raw.trim()
}

export type CustomerSelectorProps = {
  selectedCustomer: CustomerDTO | null
  onSelectCustomer: (customer: CustomerDTO) => void
  onClearCustomer?: () => void
  onCustomerPickedAdvance?: () => void
}

export function CustomerSelector({
  selectedCustomer,
  onSelectCustomer,
  onClearCustomer,
  onCustomerPickedAdvance,
}: CustomerSelectorProps) {
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [createFormKey, setCreateFormKey] = useState(0)

  const openCreateModal = () => {
    setCreateFormKey((prev) => prev + 1)
    setCreateOpen(true)
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 200)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const customersQuery = useLaundryCustomerList({
    search: debouncedSearch || undefined,
    limit: 24,
  })

  const customers = customersQuery.data?.items ?? []

  return (
    <section aria-labelledby="pos-customer-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="pos-customer-heading"
            className="font-display text-lg font-bold tracking-tight text-foreground"
          >
            Pelanggan
          </h2>
          <p className="text-sm text-muted-foreground">
            Cari nama atau nomor WhatsApp, atau daftarkan pelanggan baru.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          className="min-h-11 shrink-0"
          onClick={openCreateModal}
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          <span>Pelanggan baru</span>
        </Button>
      </div>

      {selectedCustomer ? (
        <Card className="border-primary/60 bg-secondary/50 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#163300] text-[#9fe870]">
                <CheckIcon className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-foreground">
                  {selectedCustomer.salutation ? `${selectedCustomer.salutation} ` : ''}
                  {selectedCustomer.fullName}
                </p>
                <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground tabular-nums">
                  <PhoneIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{selectedCustomer.whatsappNumber}</span>
                </p>
              </div>
            </div>
            {onClearCustomer ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 shrink-0"
                onClick={onClearCustomer}
              >
                Ganti
              </Button>
            ) : null}
          </div>
          {selectedCustomer.address ? (
            <p className="mt-2 truncate text-sm text-muted-foreground">
              {selectedCustomer.address}
            </p>
          ) : null}
        </Card>
      ) : null}

      <SearchInput
        value={searchInput}
        onChange={(event) => setSearchInput(event.target.value)}
        placeholder="Cari nama atau nomor WA…"
        aria-label="Cari pelanggan"
        className="h-11 text-base md:text-sm"
      />

      {customersQuery.isPending ? (
        <div className="space-y-2.5" aria-busy="true" aria-label="Memuat pelanggan">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : customersQuery.error ? (
        <ErrorState
          title="Daftar pelanggan belum bisa dimuat"
          description={
            customersQuery.error instanceof Error
              ? customersQuery.error.message
              : 'Periksa sambungan lalu coba lagi.'
          }
          onRetry={() => void customersQuery.refetch()}
        />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={UserIcon}
          title={debouncedSearch ? 'Pelanggan tidak ditemukan' : 'Belum ada pelanggan'}
          description={
            debouncedSearch
              ? `Tidak ada pelanggan cocok dengan "${debouncedSearch}".`
              : 'Tambahkan pelanggan pertama untuk mulai transaksi.'
          }
          action={
            <Button type="button" onClick={openCreateModal} className="min-h-11">
              <PlusIcon className="size-4" aria-hidden="true" />
              <span>Tambah pelanggan baru</span>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {customers.map((customer) => {
            const isSelected = selectedCustomer?.id === customer.id
            return (
              <button
                key={customer.id}
                type="button"
                onClick={() => {
                  onSelectCustomer(customer)
                  onCustomerPickedAdvance?.()
                }}
                aria-pressed={isSelected}
                className={cn(
                  'flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-[0.98]',
                  isSelected
                    ? 'border-[#163300] bg-secondary/70 shadow-xs dark:border-primary dark:bg-secondary/40'
                    : 'border-border bg-card shadow-[0_1px_2px_rgba(14,15,12,0.05)] hover:border-foreground/30',
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-foreground md:text-sm">
                    {customer.salutation ? `${customer.salutation} ` : ''}
                    {customer.fullName}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground tabular-nums">
                    {customer.whatsappNumber}
                    {customer.institution ? ` · ${customer.institution}` : ''}
                  </p>
                </div>
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full border',
                    isSelected
                      ? 'border-[#163300] bg-[#163300] text-[#9fe870] dark:border-primary dark:bg-primary dark:text-primary-foreground'
                      : 'border-border bg-muted/50 text-muted-foreground',
                  )}
                >
                  {isSelected ? (
                    <CheckIcon className="size-4" aria-hidden="true" />
                  ) : (
                    <UserIcon className="size-4" aria-hidden="true" />
                  )}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <CustomerCreateModal
        key={createFormKey}
        open={createOpen}
        onOpenChange={setCreateOpen}
        initialQuery={searchInput.trim()}
        onCreated={(customer) => {
          onSelectCustomer(customer)
          setCreateOpen(false)
          onCustomerPickedAdvance?.()
        }}
      />
    </section>
  )
}

function deriveInitialCustomerContact(initialQuery: string) {
  const looksLikePhone = /^(\+?62|0)?8?\d{4,}$/.test(initialQuery.replace(/\s+/g, ''))
  return {
    fullName: looksLikePhone ? '' : initialQuery,
    whatsappNumber: looksLikePhone ? initialQuery : '',
  }
}

function CustomerCreateModal({
  open,
  onOpenChange,
  initialQuery,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialQuery: string
  onCreated: (customer: CustomerDTO) => void
}) {
  const createMutation = useCreateLaundryCustomer()
  const [fullName, setFullName] = useState(
    () => deriveInitialCustomerContact(initialQuery).fullName,
  )
  const [whatsappNumber, setWhatsappNumber] = useState(
    () => deriveInitialCustomerContact(initialQuery).whatsappNumber,
  )
  const [showOptional, setShowOptional] = useState(false)
  const [salutation, setSalutation] = useState('none')
  const [gender, setGender] = useState<'none' | 'male' | 'female'>('none')
  const [birthDayMonth, setBirthDayMonth] = useState('')
  const [institution, setInstitution] = useState('')
  const [email, setEmail] = useState('')
  const [religion, setReligion] = useState('')
  const [address, setAddress] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFieldErrors({})
    setSubmitError(null)

    const normalizedBirth = normalizeBirthDayMonth(birthDayMonth)
    const payload = {
      fullName: fullName.trim(),
      whatsappNumber: whatsappNumber.trim().replace(/[\s-]/g, ''),
      salutation: salutation === 'none' ? null : salutation,
      gender: gender === 'none' ? null : gender,
      birthDayMonth: normalizedBirth,
      institution: institution.trim() || null,
      email: email.trim() || null,
      religion: religion.trim() || null,
      address: address.trim() || null,
    }

    const parsed = CreateCustomerBodyDTOSchema.safeParse(payload)
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form')
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message
        }
      }
      setFieldErrors(nextErrors)
      if (
        nextErrors.birthDayMonth ||
        nextErrors.email ||
        nextErrors.address ||
        nextErrors.institution
      ) {
        setShowOptional(true)
      }
      return
    }

    try {
      const created = await createMutation.mutateAsync(parsed.data)
      onCreated(created)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Gagal menyimpan pelanggan baru.')
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title="Pelanggan baru"
      description="Isi nama lengkap dan nomor WhatsApp aktif untuk nota digital."
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={createMutation.isPending}
            onClick={() => onOpenChange(false)}
            className="min-h-11"
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="pos-create-customer-form"
            loading={createMutation.isPending}
            className="min-h-11"
          >
            {createMutation.isPending ? 'Menyimpan…' : 'Simpan pelanggan'}
          </Button>
        </div>
      }
    >
      <form
        id="pos-create-customer-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
      >
        <FormErrorAlert message={submitError} />

        <FormField label="Nama lengkap" required error={fieldErrors.fullName}>
          <Input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Contoh: Budi Santoso"
            autoComplete="name"
            className="h-11 text-base md:text-sm"
          />
        </FormField>

        <FormField
          label="No. WhatsApp"
          required
          helperText="Format 08xxx atau +628xxx untuk kirim nota WA."
          error={fieldErrors.whatsappNumber}
        >
          <Input
            type="tel"
            inputMode="tel"
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            placeholder="081234567890"
            autoComplete="tel"
            className="h-11 text-base tabular-nums md:text-sm"
          />
        </FormField>

        <button
          type="button"
          onClick={() => setShowOptional((prev) => !prev)}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl border border-border bg-muted/40 px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
        >
          <span>Detail tambahan (opsional)</span>
          {showOptional ? (
            <ChevronUpIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          ) : (
            <ChevronDownIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          )}
        </button>

        {showOptional ? (
          <div className="space-y-3.5 pt-1">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormField label="Sapaan">
                <SimpleSelect
                  options={SALUTATION_OPTIONS}
                  value={salutation}
                  onValueChange={setSalutation}
                  triggerClassName="h-11 text-base md:text-sm"
                />
              </FormField>

              <FormField label="Jenis kelamin">
                <SimpleSelect
                  options={GENDER_OPTIONS}
                  value={gender}
                  onValueChange={setGender}
                  triggerClassName="h-11 text-base md:text-sm"
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormField
                label="Tanggal lahir (DD-MM)"
                helperText="Contoh: 17-08"
                error={fieldErrors.birthDayMonth}
              >
                <Input
                  value={birthDayMonth}
                  onChange={(e) => setBirthDayMonth(e.target.value)}
                  placeholder="DD-MM"
                  maxLength={5}
                  className="h-11 text-base tabular-nums md:text-sm"
                />
              </FormField>

              <FormField label="Instansi" error={fieldErrors.institution}>
                <Input
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="Kantor / Hotel / Kos"
                  className="h-11 text-base md:text-sm"
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormField label="Email" error={fieldErrors.email}>
                <Input
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="h-11 text-base md:text-sm"
                />
              </FormField>

              <FormField label="Agama" error={fieldErrors.religion}>
                <Input
                  value={religion}
                  onChange={(e) => setReligion(e.target.value)}
                  placeholder="Opsional"
                  className="h-11 text-base md:text-sm"
                />
              </FormField>
            </div>

            <FormField label="Alamat" error={fieldErrors.address}>
              <Textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Alamat jemput / antar cucian"
                rows={2}
                className="text-base md:text-sm"
              />
            </FormField>
          </div>
        ) : null}
      </form>
    </ResponsiveModal>
  )
}
