import {
  STAFF_ROLE_LIST,
  type StaffProfileDTO,
  type StaffRoleDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { PencilIcon, UsersIcon } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { PasswordInput } from '@/components/ui/password-input'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import {
  useCreateLaundryStaff,
  useLaundryStaffList,
  useUpdateLaundryStaff,
} from '@/hooks/api/useLaundryResources'
import { staffRoleLabel } from '@/lib/access'
import { getCoreDataErrorInfo } from './core-data-api'
import {
  ActiveStatusSwitchRow,
  CoreDataToolbar,
  OutletScopeSelect,
  ResponsiveFormFooter,
  resolveOutletLabel,
} from './core-data-shared'

const ROLE_OPTIONS: readonly SelectOption<StaffRoleDTO>[] = STAFF_ROLE_LIST.map((role) => ({
  value: role,
  label: staffRoleLabel(role),
}))

const ROLE_FILTER_OPTIONS: readonly SelectOption<'all' | StaffRoleDTO>[] = [
  { value: 'all', label: 'Semua peran' },
  ...ROLE_OPTIONS,
]

export function StaffPanel({ onToast }: { onToast: (tone: 'ok' | 'error', text: string) => void }) {
  const { data: laundryMe } = useLaundryMe()
  const outlets = useMemo(() => laundryMe?.outlets ?? [], [laundryMe?.outlets])
  const outletMap = useMemo(() => new Map(outlets.map((outlet) => [outlet.id, outlet])), [outlets])

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRoleDTO>('all')
  const [outletFilter, setOutletFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingStaff, setEditingStaff] = useState<StaffProfileDTO | null>(null)

  const trimmedSearch = search.trim()
  const { data, isPending, isError, error, refetch } = useLaundryStaffList({
    limit: pageSize,
    offset: (page - 1) * pageSize,
    search: trimmedSearch || undefined,
    role: roleFilter === 'all' ? undefined : roleFilter,
    outletId: outletFilter === 'all' ? undefined : outletFilter,
  })

  const staffList = data?.items ?? []
  const total = data?.total ?? 0

  const openCreate = () => {
    setEditingStaff(null)
    setModalOpen(true)
  }

  const openEdit = (staff: StaffProfileDTO) => {
    setEditingStaff(staff)
    setModalOpen(true)
  }

  let contentView
  if (isPending) {
    contentView = <ResponsiveListSkeleton rows={4} columns={5} ariaLabel="Memuat daftar karyawan" />
  } else if (isError) {
    contentView = (
      <ErrorState
        description={getCoreDataErrorInfo(error, 'Daftar karyawan gagal dimuat.').message}
        onRetry={() => void refetch()}
      />
    )
  } else if (staffList.length === 0) {
    contentView = (
      <EmptyState
        icon={UsersIcon}
        title={
          trimmedSearch || roleFilter !== 'all'
            ? 'Karyawan tidak ditemukan'
            : 'Belum ada akun karyawan'
        }
        description="Tambahkan akun kasir, tim produksi workshop, atau kurir dan tugaskan ke outlet masing-masing."
        action={
          !trimmedSearch && roleFilter === 'all' ? (
            <Button type="button" onClick={openCreate}>
              Tambah karyawan
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    contentView = (
      <ResponsiveDataList
        items={staffList}
        getKey={(staff) => staff.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>Nama Karyawan</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Peran</TableHead>
            <TableHead>Outlet Penugasan</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(staff) => (
          <TableRow>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <UserAvatar size="sm" fullName={staff.fullName} email={staff.email} />
                <TruncatedText
                  as="span"
                  text={staff.fullName || staff.email}
                  className="font-semibold text-foreground"
                />
              </div>
            </TableCell>
            <TableCell>
              <TruncatedText as="span" text={staff.email} />
            </TableCell>
            <TableCell>
              <Badge variant={staff.role === 'owner' ? 'income' : 'capital'}>
                {staffRoleLabel(staff.role)}
              </Badge>
            </TableCell>
            <TableCell>
              {resolveOutletLabel(
                staff.outletId,
                outletMap,
                staff.role === 'owner' ? 'Semua outlet' : 'Belum ditugaskan',
              )}
            </TableCell>
            <TableCell>
              <StatusBadge status={staff.isActive ? 'active' : 'inactive'} />
            </TableCell>
            <TableCell className="text-right">
              <RowActionButtons
                itemName={staff.fullName || staff.email}
                onEdit={() => openEdit(staff)}
              />
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(staff) => (
          <Card className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <UserAvatar size="sm" fullName={staff.fullName} email={staff.email} />
                <div className="min-w-0 flex-1">
                  <TruncatedText
                    as="p"
                    text={staff.fullName || staff.email}
                    className="text-base font-semibold"
                  />
                  <TruncatedText
                    as="p"
                    text={staff.email}
                    className="text-sm text-muted-foreground"
                  />
                </div>
              </div>
              <StatusBadge status={staff.isActive ? 'active' : 'inactive'} />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge variant={staff.role === 'owner' ? 'income' : 'capital'}>
                {staffRoleLabel(staff.role)}
              </Badge>
              <span className="text-sm text-muted-foreground">
                {resolveOutletLabel(
                  staff.outletId,
                  outletMap,
                  staff.role === 'owner' ? 'Semua outlet' : 'Belum ditugaskan',
                )}
              </span>
            </div>

            <div className="mt-3 flex justify-end border-t border-border/60 pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => openEdit(staff)}
                className="min-h-11 w-full"
              >
                <PencilIcon className="size-4" aria-hidden="true" />
                <span>Ubah karyawan</span>
              </Button>
            </div>
          </Card>
        )}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'karyawan',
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
        searchPlaceholder="Cari nama atau email karyawan..."
        createLabel="Tambah karyawan"
        onCreate={openCreate}
        extraControls={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="w-full sm:w-44">
              <SimpleSelect
                ariaLabel="Filter peran karyawan"
                options={ROLE_FILTER_OPTIONS}
                value={roleFilter}
                onValueChange={(next) => {
                  setRoleFilter(next)
                  setPage(1)
                }}
              />
            </div>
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
          </div>
        }
      />

      {contentView}

      <StaffFormModal
        key={editingStaff?.id ?? (modalOpen ? 'create-open' : 'closed')}
        open={modalOpen}
        staff={editingStaff}
        outlets={outlets}
        onOpenChange={(nextOpen) => {
          setModalOpen(nextOpen)
          if (!nextOpen) setEditingStaff(null)
        }}
        onSaved={(message) => {
          setModalOpen(false)
          setEditingStaff(null)
          onToast('ok', message)
        }}
      />
    </div>
  )
}

function StaffFormModal({
  open,
  staff,
  outlets,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  staff: StaffProfileDTO | null
  outlets: ReadonlyArray<{ id: string; name: string; code: string }>
  onOpenChange: (open: boolean) => void
  onSaved: (message: string) => void
}) {
  const isEditing = staff !== null
  const { mutateAsync: createStaff } = useCreateLaundryStaff()
  const { mutateAsync: updateStaff } = useUpdateLaundryStaff()

  const [fullName, setFullName] = useState(staff?.fullName ?? '')
  const [email, setEmail] = useState(staff?.email ?? '')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<StaffRoleDTO>(staff?.role ?? 'cashier')
  const [outletScope, setOutletScope] = useState(
    staff ? (staff.outletId ?? 'all') : (outlets[0]?.id ?? 'all'),
  )
  const [isActive, setIsActive] = useState(staff?.isActive ?? true)

  const [errors, setErrors] = useState<{
    form?: string
    fullName?: string
    email?: string
    password?: string
    outletId?: string
  }>({})
  const [isPending, setIsPending] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim().toLowerCase()

    const nextErrors: typeof errors = {}
    if (!trimmedName) nextErrors.fullName = 'Nama lengkap wajib diisi.'
    if (!isEditing) {
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        nextErrors.email = 'Masukkan alamat email yang valid.'
      }
      if (password.length < 8) {
        nextErrors.password = 'Kata sandi minimal 8 karakter.'
      }
    }
    if (role !== 'owner' && outletScope === 'all') {
      nextErrors.outletId = 'Pilih outlet penugasan untuk peran ini.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const resolvedOutletId = outletScope === 'all' ? null : outletScope

    setIsPending(true)
    setErrors({})
    try {
      if (isEditing && staff) {
        await updateStaff({
          id: staff.id,
          body: {
            fullName: trimmedName,
            role,
            outletId: resolvedOutletId,
            isActive,
          },
        })
      } else {
        await createStaff({
          fullName: trimmedName,
          email: trimmedEmail,
          password,
          role,
          outletId: resolvedOutletId,
        })
      }
      onSaved(isEditing ? 'Data karyawan diperbarui' : 'Akun karyawan ditambahkan')
    } catch (submitError) {
      const info = getCoreDataErrorInfo(submitError, 'Gagal menyimpan akun karyawan.')
      setErrors({ form: info.message })
    } finally {
      setIsPending(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      dismissible={!isPending}
      title={isEditing ? `Ubah ${staff.fullName || staff.email}` : 'Tambah akun karyawan'}
      description="Tetapkan peran operasional (Kasir, Workshop, Kurir, atau Owner) dan outlet penugasan."
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
      footer={
        <ResponsiveFormFooter
          formId="staff-form"
          submitLabel={isEditing ? 'Simpan perubahan' : 'Simpan karyawan'}
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="staff-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormErrorAlert message={errors.form} />

        <FormField label="Nama lengkap" htmlFor="staff-full-name" required error={errors.fullName}>
          <Input
            id="staff-full-name"
            value={fullName}
            maxLength={120}
            autoComplete="name"
            placeholder="Contoh: Budi Santoso"
            disabled={isPending}
            onChange={(event) => {
              setFullName(event.target.value)
              setErrors((prev) => ({ ...prev, fullName: undefined, form: undefined }))
            }}
          />
        </FormField>

        <FormField label="Email" htmlFor="staff-email" required={!isEditing} error={errors.email}>
          <Input
            id="staff-email"
            type="email"
            value={email}
            autoComplete="email"
            placeholder="kasir@babehwash.id"
            disabled={isPending || isEditing}
            onChange={(event) => {
              setEmail(event.target.value)
              setErrors((prev) => ({ ...prev, email: undefined, form: undefined }))
            }}
          />
        </FormField>

        {!isEditing ? (
          <FormField
            label="Kata sandi"
            htmlFor="staff-password"
            required
            helperText="Minimal 8 karakter."
            error={errors.password}
          >
            <PasswordInput
              id="staff-password"
              value={password}
              autoComplete="new-password"
              disabled={isPending}
              onChange={(event) => {
                setPassword(event.target.value)
                setErrors((prev) => ({ ...prev, password: undefined, form: undefined }))
              }}
            />
          </FormField>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Peran operasional" htmlFor="staff-role" required>
            <SimpleSelect
              id="staff-role"
              ariaLabel="Peran operasional"
              options={ROLE_OPTIONS}
              value={role}
              disabled={isPending}
              onValueChange={(nextRole) => {
                setRole(nextRole)
                if (nextRole !== 'owner' && outletScope === 'all' && outlets[0]) {
                  setOutletScope(outlets[0].id)
                }
                setErrors((prev) => ({ ...prev, outletId: undefined, form: undefined }))
              }}
            />
          </FormField>

          <FormField
            label="Outlet penugasan"
            htmlFor="staff-outlet"
            required={role !== 'owner'}
            error={errors.outletId}
          >
            <OutletScopeSelect
              id="staff-outlet"
              outlets={outlets}
              allowAllOutlets={role === 'owner'}
              allOutletsLabel="Semua outlet"
              value={outletScope}
              disabled={isPending}
              ariaInvalid={Boolean(errors.outletId)}
              onValueChange={(next) => {
                setOutletScope(next)
                setErrors((prev) => ({ ...prev, outletId: undefined, form: undefined }))
              }}
            />
          </FormField>
        </div>

        {isEditing ? (
          <ActiveStatusSwitchRow
            id="staff-active"
            checked={isActive}
            disabled={isPending}
            description="Akun nonaktif tidak dapat mengakses operasional outlet."
            onCheckedChange={setIsActive}
          />
        ) : null}
      </form>
    </ResponsiveModal>
  )
}
