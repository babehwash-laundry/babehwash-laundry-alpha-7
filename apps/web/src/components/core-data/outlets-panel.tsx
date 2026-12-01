import { ImageIcon, PencilIcon, StoreIcon, Trash2Icon, UploadIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from '@/components/ui/attachment'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { PasswordInput } from '@/components/ui/password-input'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TruncatedText } from '@/components/ui/tooltip'
import { useUploadLaundryOutletLogo } from '@/hooks/api/useLaundryResources'
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from '@/lib/format'
import { getOutletLogoBlob } from '@/services/laundry/outlets'
import {
  getCoreDataErrorInfo,
  useCoreCreateOutlet,
  useCoreOutletList,
  useCoreUpdateOutlet,
  type OutletRecordDTO,
} from './core-data-api'
import { ActiveStatusSwitchRow, CoreDataToolbar, ResponsiveFormFooter } from './core-data-shared'

const LOGO_MAX_BYTES = 2 * 1024 * 1024
const ACCEPTED_LOGO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function formatTaxPercent(bps: number): string {
  const pct = bps / 100
  return Number.isInteger(pct) ? `${pct}%` : `${Number(pct.toFixed(2))}%`
}

function OutletLogoThumb({
  outletId,
  outletName,
  hasLogo,
}: {
  outletId: string
  outletName: string
  hasLogo: boolean
}) {
  const [logoUrl, setLogoUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!hasLogo) return
    let cancelled = false
    let objectUrl: string | null = null
    void getOutletLogoBlob(outletId)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setLogoUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setLogoUrl(null)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [hasLogo, outletId])

  const resolvedLogoUrl = hasLogo ? logoUrl : null
  if (resolvedLogoUrl) {
    return (
      <img
        src={resolvedLogoUrl}
        alt={`Logo ${outletName}`}
        width={40}
        height={40}
        className="size-10 shrink-0 rounded-xl border border-border object-cover"
      />
    )
  }

  return (
    <div
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"
    >
      <StoreIcon className="size-4.5" />
    </div>
  )
}

export function OutletsPanel({
  onToast,
}: {
  onToast: (tone: 'ok' | 'error', text: string) => void
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingOutlet, setEditingOutlet] = useState<OutletRecordDTO | null>(null)

  const trimmedSearch = search.trim()
  const { data, isPending, isError, error, refetch } = useCoreOutletList({
    limit: pageSize,
    offset: (page - 1) * pageSize,
    search: trimmedSearch || undefined,
  })

  const outlets = data?.items ?? []
  const total = data?.total ?? 0
  const errorMessage = isError
    ? getCoreDataErrorInfo(error, 'Daftar outlet gagal dimuat.').message
    : ''

  const openCreate = () => {
    setEditingOutlet(null)
    setModalOpen(true)
  }

  const openEdit = (outlet: OutletRecordDTO) => {
    setEditingOutlet(outlet)
    setModalOpen(true)
  }

  let contentView
  if (isPending) {
    contentView = <ResponsiveListSkeleton rows={4} columns={6} ariaLabel="Memuat daftar outlet" />
  } else if (isError) {
    contentView = <ErrorState description={errorMessage} onRetry={() => void refetch()} />
  } else if (outlets.length === 0) {
    contentView = (
      <EmptyState
        icon={StoreIcon}
        title={trimmedSearch ? 'Outlet tidak ditemukan' : 'Belum ada outlet'}
        description={
          trimmedSearch
            ? 'Ubah kata kunci pencarian atau tambah outlet baru.'
            : 'Tambahkan cabang outlet beserta pajak, biaya layanan, dan token WhatsApp Fonnte.'
        }
        action={
          !trimmedSearch ? (
            <Button type="button" onClick={openCreate}>
              Tambah outlet
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    contentView = (
      <ResponsiveDataList
        items={outlets}
        getKey={(outlet) => outlet.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>Outlet</TableHead>
            <TableHead>Telepon & Alamat</TableHead>
            <TableHead>Pajak</TableHead>
            <TableHead>Biaya Layanan</TableHead>
            <TableHead>Integrasi WA</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(outlet) => (
          <TableRow>
            <TableCell>
              <div className="flex items-center gap-3">
                <OutletLogoThumb
                  outletId={outlet.id}
                  outletName={outlet.name}
                  hasLogo={outlet.hasLogo}
                />
                <div className="min-w-0">
                  <TruncatedText
                    as="p"
                    text={outlet.name}
                    className="font-semibold text-foreground"
                  />
                  <p className="text-sm text-muted-foreground tabular-nums">{outlet.code}</p>
                </div>
              </div>
            </TableCell>
            <TableCell className="max-w-64">
              <p className="text-sm text-foreground tabular-nums">{outlet.phone || '-'}</p>
              <TruncatedText
                as="p"
                text={outlet.address || 'Alamat belum diisi'}
                className="text-sm text-muted-foreground"
              />
            </TableCell>
            <TableCell className="tabular-nums">{formatTaxPercent(outlet.taxRateBps)}</TableCell>
            <TableCell className="tabular-nums">{formatCurrency(outlet.serviceFee)}</TableCell>
            <TableCell>
              <Badge variant={outlet.hasFonnteToken ? 'income' : 'muted'}>
                {outlet.hasFonnteToken ? 'Token khusus' : 'Bawaan sistem'}
              </Badge>
            </TableCell>
            <TableCell>
              <StatusBadge status={outlet.isActive ? 'active' : 'inactive'} />
            </TableCell>
            <TableCell className="text-right">
              <RowActionButtons itemName={outlet.name} onEdit={() => openEdit(outlet)} />
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(outlet) => (
          <Card className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <OutletLogoThumb
                  outletId={outlet.id}
                  outletName={outlet.name}
                  hasLogo={outlet.hasLogo}
                />
                <div className="min-w-0 flex-1">
                  <TruncatedText as="p" text={outlet.name} className="text-base font-semibold" />
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {outlet.code} {outlet.phone ? `· ${outlet.phone}` : ''}
                  </p>
                </div>
              </div>
              <StatusBadge status={outlet.isActive ? 'active' : 'inactive'} />
            </div>

            {outlet.address ? (
              <TruncatedText
                as="p"
                text={outlet.address}
                className="mt-2.5 text-sm text-muted-foreground"
              />
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="rounded-lg bg-muted px-2.5 py-1 font-medium text-foreground tabular-nums">
                Pajak {formatTaxPercent(outlet.taxRateBps)}
              </span>
              <span className="rounded-lg bg-muted px-2.5 py-1 font-medium text-foreground tabular-nums">
                Layanan {formatCurrency(outlet.serviceFee)}
              </span>
              <Badge variant={outlet.hasFonnteToken ? 'income' : 'muted'}>
                {outlet.hasFonnteToken ? 'WA khusus' : 'WA bawaan'}
              </Badge>
            </div>

            <div className="mt-3 flex items-center justify-end border-t border-border/60 pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => openEdit(outlet)}
                className="min-h-11 w-full"
              >
                <PencilIcon className="size-4" aria-hidden="true" />
                <span>Ubah outlet</span>
              </Button>
            </div>
          </Card>
        )}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'outlet',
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
        searchPlaceholder="Cari nama atau kode outlet..."
        createLabel="Tambah outlet"
        onCreate={openCreate}
      />

      {contentView}

      <OutletFormModal
        key={editingOutlet?.id ?? (modalOpen ? 'create-open' : 'closed')}
        open={modalOpen}
        outlet={editingOutlet}
        onOpenChange={(nextOpen) => {
          setModalOpen(nextOpen)
          if (!nextOpen) setEditingOutlet(null)
        }}
        onSaved={(message) => {
          setModalOpen(false)
          setEditingOutlet(null)
          onToast('ok', message)
        }}
      />
    </div>
  )
}

function OutletFormModal({
  open,
  outlet,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  outlet: OutletRecordDTO | null
  onOpenChange: (open: boolean) => void
  onSaved: (message: string) => void
}) {
  const isEditing = outlet !== null
  const { mutateAsync: createOutlet } = useCoreCreateOutlet()
  const { mutateAsync: updateOutlet } = useCoreUpdateOutlet()
  const { mutateAsync: uploadLogo } = useUploadLaundryOutletLogo()

  const [name, setName] = useState(outlet?.name ?? '')
  const [code, setCode] = useState(outlet?.code ?? '')
  const [phone, setPhone] = useState(outlet?.phone ?? '')
  const [address, setAddress] = useState(outlet?.address ?? '')
  const [taxPercent, setTaxPercent] = useState(
    outlet ? String(Number((outlet.taxRateBps / 100).toFixed(2))) : '0',
  )
  const [serviceFeeInput, setServiceFeeInput] = useState(
    outlet && outlet.serviceFee > 0 ? formatCurrencyInput(outlet.serviceFee) : '0',
  )
  const [fonnteToken, setFonnteToken] = useState('')
  const [clearFonnteToken, setClearFonnteToken] = useState(false)
  const [isActive, setIsActive] = useState(outlet?.isActive ?? true)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [selectedLogoFile, setSelectedLogoFile] = useState<File | null>(null)
  const [selectedFilePreviewUrl, setSelectedFilePreviewUrl] = useState<string | null>(null)
  const [remoteLogoPreviewUrl, setRemoteLogoPreviewUrl] = useState<string | null>(null)
  const [logoError, setLogoError] = useState<string | undefined>()

  const [errors, setErrors] = useState<{
    form?: string
    name?: string
    code?: string
    taxPercent?: string
  }>({})
  const [isPending, setIsPending] = useState(false)

  useEffect(() => {
    if (!selectedFilePreviewUrl) return
    return () => {
      URL.revokeObjectURL(selectedFilePreviewUrl)
    }
  }, [selectedFilePreviewUrl])

  useEffect(() => {
    if (!open || selectedLogoFile || !outlet?.hasLogo) return
    let cancelled = false
    let objectUrl: string | null = null
    void getOutletLogoBlob(outlet.id)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setRemoteLogoPreviewUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setRemoteLogoPreviewUrl(null)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [open, outlet?.hasLogo, outlet?.id, selectedLogoFile])

  const logoPreviewUrl = selectedLogoFile
    ? selectedFilePreviewUrl
    : outlet?.hasLogo
      ? remoteLogoPreviewUrl
      : null

  const handleSelectLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) return
    if (!ACCEPTED_LOGO_TYPES.has(file.type)) {
      setLogoError('Format logo harus JPG, PNG, atau WEBP.')
      return
    }
    if (file.size > LOGO_MAX_BYTES) {
      setLogoError('Ukuran logo maksimal 2 MB.')
      return
    }
    setLogoError(undefined)
    setSelectedLogoFile(file)
    setSelectedFilePreviewUrl(URL.createObjectURL(file))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = name.trim()
    const trimmedCode = code.trim().toUpperCase()
    const parsedTax = Number(taxPercent.replace(',', '.'))

    const nextErrors: typeof errors = {}
    if (!trimmedName) nextErrors.name = 'Nama outlet wajib diisi.'
    if (trimmedCode && (trimmedCode.length < 2 || trimmedCode.length > 12)) {
      nextErrors.code = 'Kode outlet harus 2 hingga 12 karakter.'
    }
    if (!Number.isFinite(parsedTax) || parsedTax < 0 || parsedTax > 100) {
      nextErrors.taxPercent = 'Pajak harus antara 0% hingga 100%.'
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const taxRateBps = Math.round(parsedTax * 100)
    const parsedFee = parseCurrencyInput(serviceFeeInput)
    const serviceFee = parsedFee ? Number(parsedFee) : 0

    setIsPending(true)
    setErrors({})
    try {
      let targetOutletId = outlet?.id
      if (isEditing && outlet) {
        await updateOutlet({
          id: outlet.id,
          body: {
            name: trimmedName,
            ...(trimmedCode ? { code: trimmedCode } : {}),
            phone: phone.trim() || null,
            address: address.trim() || null,
            taxRateBps,
            serviceFee,
            isActive,
            ...(clearFonnteToken
              ? { fonnteToken: null }
              : fonnteToken.trim()
                ? { fonnteToken: fonnteToken.trim() }
                : {}),
          },
        })
      } else {
        const created = await createOutlet({
          name: trimmedName,
          ...(trimmedCode ? { code: trimmedCode } : {}),
          phone: phone.trim() || null,
          address: address.trim() || null,
          taxRateBps,
          serviceFee,
          isActive,
          ...(fonnteToken.trim() ? { fonnteToken: fonnteToken.trim() } : {}),
        })
        targetOutletId = created.id
      }

      if (selectedLogoFile && targetOutletId) {
        try {
          await uploadLogo({ id: targetOutletId, file: selectedLogoFile })
        } catch (logoUploadError) {
          const info = getCoreDataErrorInfo(
            logoUploadError,
            'Data outlet tersimpan, tetapi unggah logo gagal.',
          )
          setErrors({ form: info.message })
          setIsPending(false)
          return
        }
      }

      onSaved(isEditing ? 'Outlet diperbarui' : 'Outlet ditambahkan')
    } catch (submitError) {
      const info = getCoreDataErrorInfo(submitError, 'Gagal menyimpan data outlet.')
      setErrors({ form: info.message })
    } finally {
      setIsPending(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      dismissible={!isPending}
      title={isEditing ? `Ubah ${outlet.name}` : 'Tambah outlet'}
      description="Atur identitas outlet, pajak, biaya layanan, logo struk, dan token Fonnte."
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
      footer={
        <ResponsiveFormFooter
          formId="outlet-form"
          submitLabel={isEditing ? 'Simpan perubahan' : 'Simpan outlet'}
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="outlet-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <FormErrorAlert message={errors.form} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField
            label="Nama outlet"
            htmlFor="outlet-name"
            required
            error={errors.name}
            className="sm:col-span-2"
          >
            <Input
              id="outlet-name"
              value={name}
              maxLength={120}
              placeholder="Contoh: BabehWash Tebet"
              disabled={isPending}
              onChange={(event) => {
                setName(event.target.value)
                setErrors((prev) => ({ ...prev, name: undefined, form: undefined }))
              }}
            />
          </FormField>

          <FormField
            label="Kode outlet"
            htmlFor="outlet-code"
            helperText="Opsional, 2-12 huruf/angka."
            error={errors.code}
          >
            <Input
              id="outlet-code"
              value={code}
              maxLength={12}
              placeholder="Otomatis"
              disabled={isPending}
              onChange={(event) => {
                setCode(event.target.value.toUpperCase())
                setErrors((prev) => ({ ...prev, code: undefined, form: undefined }))
              }}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Nomor telepon" htmlFor="outlet-phone">
            <Input
              id="outlet-phone"
              type="tel"
              value={phone}
              maxLength={30}
              placeholder="0812..."
              disabled={isPending}
              onChange={(event) => setPhone(event.target.value)}
            />
          </FormField>

          <FormField
            label="Pajak (%)"
            htmlFor="outlet-tax"
            helperText="Contoh: 11 untuk PPN 11%."
            error={errors.taxPercent}
          >
            <Input
              id="outlet-tax"
              inputMode="decimal"
              value={taxPercent}
              disabled={isPending}
              onChange={(event) => {
                setTaxPercent(event.target.value)
                setErrors((prev) => ({ ...prev, taxPercent: undefined, form: undefined }))
              }}
            />
          </FormField>
        </div>

        <FormField
          label="Biaya layanan tambahan"
          htmlFor="outlet-service-fee"
          helperText="Biaya tetap per pesanan (isi 0 jika tidak ada)."
        >
          <CurrencyInput
            id="outlet-service-fee"
            value={serviceFeeInput}
            emptyFallback="0"
            disabled={isPending}
            onValueChange={setServiceFeeInput}
          />
        </FormField>

        <FormField label="Alamat outlet" htmlFor="outlet-address">
          <Textarea
            id="outlet-address"
            value={address}
            maxLength={500}
            placeholder="Alamat lengkap outlet untuk struk dan kurir"
            disabled={isPending}
            onChange={(event) => setAddress(event.target.value)}
          />
        </FormField>

        <FormField
          label="Token Fonnte WhatsApp (write-only)"
          htmlFor="outlet-fonnte-token"
          helperText={
            isEditing && outlet.hasFonnteToken
              ? clearFonnteToken
                ? 'Token khusus akan dihapus saat disimpan.'
                : 'Token sudah tersimpan. Biarkan kosong jika tidak ingin mengganti.'
              : 'Opsional. Mengganti token bawaan untuk notifikasi WhatsApp outlet ini.'
          }
        >
          <div className="space-y-2">
            <PasswordInput
              id="outlet-fonnte-token"
              value={fonnteToken}
              autoComplete="new-password"
              placeholder={
                isEditing && outlet.hasFonnteToken
                  ? 'Isi token baru untuk mengganti'
                  : 'Tempel token API Fonnte'
              }
              disabled={isPending || clearFonnteToken}
              onChange={(event) => setFonnteToken(event.target.value)}
            />
            {isEditing && outlet.hasFonnteToken ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={() => {
                  setClearFonnteToken((prev) => !prev)
                  setFonnteToken('')
                }}
                className="min-h-10"
              >
                {clearFonnteToken ? 'Batalkan hapus token' : 'Hapus token khusus'}
              </Button>
            ) : null}
          </div>
        </FormField>

        <FormField
          label="Logo outlet"
          helperText="Format JPG, PNG, atau WEBP maksimal 2 MB."
          error={logoError}
        >
          <div className="flex flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleSelectLogo}
            />
            <Attachment
              state={selectedLogoFile || logoPreviewUrl ? 'done' : 'idle'}
              className="w-full justify-between"
            >
              <AttachmentMedia variant={logoPreviewUrl ? 'image' : 'icon'}>
                {logoPreviewUrl ? (
                  <img src={logoPreviewUrl} alt="Pratinjau logo outlet" width={40} height={40} />
                ) : (
                  <ImageIcon className="size-4" aria-hidden="true" />
                )}
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>
                  {selectedLogoFile
                    ? selectedLogoFile.name
                    : outlet?.hasLogo
                      ? 'Logo outlet tersimpan'
                      : 'Pilih file logo outlet'}
                </AttachmentTitle>
                <AttachmentDescription>
                  {selectedLogoFile
                    ? `${Math.max(1, Math.round(selectedLogoFile.size / 1024))} KB`
                    : 'Ketuk untuk memilih gambar logo'}
                </AttachmentDescription>
              </AttachmentContent>
              <AttachmentTrigger
                aria-label="Pilih file logo outlet"
                disabled={isPending}
                onClick={() => fileInputRef.current?.click()}
              />
              <AttachmentActions>
                {selectedLogoFile ? (
                  <Tooltip content="Batal pilih file">
                    <AttachmentAction
                      aria-label="Hapus pilihan file logo"
                      disabled={isPending}
                      onClick={() => {
                        setSelectedLogoFile(null)
                        setSelectedFilePreviewUrl(null)
                      }}
                    >
                      <Trash2Icon className="size-4" aria-hidden="true" />
                    </AttachmentAction>
                  </Tooltip>
                ) : (
                  <Tooltip content="Unggah logo">
                    <AttachmentAction
                      aria-label="Unggah logo outlet"
                      disabled={isPending}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <UploadIcon className="size-4" aria-hidden="true" />
                    </AttachmentAction>
                  </Tooltip>
                )}
              </AttachmentActions>
            </Attachment>
          </div>
        </FormField>

        <ActiveStatusSwitchRow
          id="outlet-active"
          checked={isActive}
          disabled={isPending}
          description="Outlet nonaktif tidak muncul di pilihan kasir."
          onCheckedChange={setIsActive}
        />
      </form>
    </ResponsiveModal>
  )
}
