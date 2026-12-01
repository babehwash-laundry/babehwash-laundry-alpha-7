import { EraserIcon, PackageCheckIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useSetLaundryStorageRack } from '@/hooks/api/useLaundryResources'
import { cn } from '@/lib/utils'
import { STORAGE_RACK_PRESETS } from './production-api'

export type StorageRackSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderId: string | null
  orderNumber: string | null
  currentRack: string | null
  onSaved?: (nextRack: string | null) => void
}

/**
 * Bottom sheet (mobile) / dialog (desktop) for assigning or clearing `Rak Penyimpanan`.
 */
export function StorageRackSheet({
  open,
  onOpenChange,
  orderId,
  orderNumber,
  currentRack,
  onSaved,
}: StorageRackSheetProps) {
  const setRackMutation = useSetLaundryStorageRack()
  const [rackValue, setRackValue] = useState(currentRack ?? '')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        setRackValue(currentRack ?? '')
        setErrorMessage(null)
      }
    })
    return () => {
      cancelled = true
    }
  }, [open, currentRack])

  const submitRack = async (nextRawValue: string | null) => {
    if (!orderId) return
    const trimmed = nextRawValue?.trim() ?? ''
    const normalized = trimmed.length > 0 ? trimmed : null
    if (normalized && normalized.length > 40) {
      setErrorMessage('Kode rak maksimal 40 karakter.')
      return
    }

    setErrorMessage(null)
    try {
      await setRackMutation.mutateAsync({
        orderId,
        storageRack: normalized,
      })
      onSaved?.(normalized)
      onOpenChange(false)
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyimpan lokasi rak. Coba lagi.',
      )
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void submitRack(rackValue)
  }

  const formId = 'storage-rack-form'

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!setRackMutation.isPending) onOpenChange(nextOpen)
      }}
      dismissible={!setRackMutation.isPending}
      title="Rak Penyimpanan"
      description={
        orderNumber
          ? `Pilih atau ketik kode rak untuk pesanan ${orderNumber}.`
          : 'Pilih atau ketik kode rak penyimpanan cucian.'
      }
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={setRackMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button type="submit" form={formId} className="h-11" loading={setRackMutation.isPending}>
            {setRackMutation.isPending ? 'Menyimpan…' : 'Simpan rak'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
        <FormErrorAlert message={errorMessage} />

        <div>
          <p className="mb-2 text-sm font-medium text-foreground">Pilih cepat rak</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {STORAGE_RACK_PRESETS.map((preset) => {
              const isSelected = rackValue.trim().toLowerCase() === preset.toLowerCase()
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={setRackMutation.isPending}
                  onClick={() => {
                    setRackValue(preset)
                    if (errorMessage) setErrorMessage(null)
                  }}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-[15px] font-semibold transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-97 disabled:cursor-not-allowed disabled:opacity-60',
                    isSelected
                      ? 'border-[#163300] bg-[#163300] text-white dark:border-primary dark:bg-primary dark:text-primary-foreground'
                      : 'border-border bg-card text-foreground shadow-[0_1px_2px_rgba(14,15,12,0.06)] hover:border-foreground/30',
                  )}
                >
                  {preset}
                </button>
              )
            })}
          </div>
        </div>

        <FormField
          label="Kode rak kustom"
          htmlFor="storage-rack-input"
          helperText="Kosongkan jika cucian belum ditempatkan di rak."
        >
          <div className="relative">
            <PackageCheckIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="storage-rack-input"
              name="storageRack"
              value={rackValue}
              maxLength={40}
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="Contoh: Rak D-04 atau Loker 2"
              className="h-11 pl-10 text-base"
              disabled={setRackMutation.isPending}
              onChange={(event) => {
                setRackValue(event.target.value)
                if (errorMessage) setErrorMessage(null)
              }}
            />
          </div>
        </FormField>

        {currentRack || rackValue.trim().length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            className="h-11 w-full justify-start text-muted-foreground"
            disabled={setRackMutation.isPending}
            onClick={() => void submitRack(null)}
          >
            <EraserIcon className="size-4" aria-hidden="true" />
            <span>Kosongkan lokasi rak</span>
          </Button>
        ) : null}
      </form>
    </ResponsiveModal>
  )
}
