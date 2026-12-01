import { CameraIcon, MinusIcon, PlusIcon, ShirtIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useLaundryMasterItemList } from '@/hooks/api/useLaundryResources'
import { compressEvidencePhoto } from './pos-api'
import type { PosCartLine, PosItemEvidence } from './pos-types'
import { formatPosQuantity } from './pos-types'

export type ItemListingStepProps = {
  lines: readonly PosCartLine[]
  onAddItem: (lineLocalId: string, item: { masterItemId: string | null; name: string }) => void
  onUpdateItem: (lineLocalId: string, itemLocalId: string, patch: Partial<PosItemEvidence>) => void
  onRemoveItem: (lineLocalId: string, itemLocalId: string) => void
}

export function ItemListingStep({
  lines,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
}: ItemListingStepProps) {
  const masterItemsQuery = useLaundryMasterItemList({ limit: 100 })
  const activeMasterItems = useMemo(
    () => (masterItemsQuery.data?.items ?? []).filter((item) => item.isActive),
    [masterItemsQuery.data?.items],
  )

  if (lines.length === 0) {
    return (
      <Card className="p-6 text-center">
        <p className="text-sm text-muted-foreground">
          Tambahkan layanan terlebih dahulu untuk mencatat rincian pakaian dan foto bukti.
        </p>
      </Card>
    )
  }

  return (
    <section aria-labelledby="pos-items-heading" className="space-y-4">
      <div>
        <h2
          id="pos-items-heading"
          className="font-display text-lg font-bold tracking-tight text-foreground"
        >
          Rincian item & foto bukti
        </h2>
        <p className="text-sm text-muted-foreground">
          Catat jumlah pakaian dan ambil foto bukti kondisi awal bila perlu.
        </p>
      </div>

      <div className="space-y-4">
        {lines.map((line) => (
          <LineItemEditor
            key={line.localId}
            line={line}
            masterItems={activeMasterItems}
            onAddItem={(item) => onAddItem(line.localId, item)}
            onUpdateItem={(itemLocalId, patch) => onUpdateItem(line.localId, itemLocalId, patch)}
            onRemoveItem={(itemLocalId) => onRemoveItem(line.localId, itemLocalId)}
          />
        ))}
      </div>
    </section>
  )
}

function LineItemEditor({
  line,
  masterItems,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
}: {
  line: PosCartLine
  masterItems: ReadonlyArray<{ id: string; name: string }>
  onAddItem: (item: { masterItemId: string | null; name: string }) => void
  onUpdateItem: (itemLocalId: string, patch: Partial<PosItemEvidence>) => void
  onRemoveItem: (itemLocalId: string) => void
}) {
  const [customName, setCustomName] = useState('')

  const handleAddCustom = () => {
    const trimmed = customName.trim()
    if (!trimmed) return
    onAddItem({ masterItemId: null, name: trimmed })
    setCustomName('')
  }

  return (
    <Card className="space-y-3.5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-foreground">{line.service.name}</p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatPosQuantity(line.quantity)} {line.service.unit}
          </p>
        </div>
        {line.items.length > 0 ? <Badge variant="muted">{line.items.length} item</Badge> : null}
      </div>

      {masterItems.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {masterItems.slice(0, 12).map((master) => (
            <button
              key={master.id}
              type="button"
              onClick={() => onAddItem({ masterItemId: master.id, name: master.name })}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-muted/50 px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-foreground/30 hover:bg-muted active:scale-[0.97]"
            >
              <PlusIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>{master.name}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-2">
        <Input
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAddCustom()
            }
          }}
          placeholder="Tambah item manual (mis. Jaket kulit)"
          aria-label={`Tambah item untuk ${line.service.name}`}
          className="h-11 flex-1 text-base md:text-sm"
        />
        <Button
          type="button"
          variant="secondary"
          disabled={!customName.trim()}
          onClick={handleAddCustom}
          className="min-h-11 shrink-0"
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          <span>Tambah</span>
        </Button>
      </div>

      {line.items.length > 0 ? (
        <div className="space-y-3 border-t border-border/60 pt-3">
          {line.items.map((item) => (
            <ItemEvidenceRow
              key={item.localId}
              item={item}
              onUpdate={(patch) => onUpdateItem(item.localId, patch)}
              onRemove={() => onRemoveItem(item.localId)}
            />
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground">
          <ShirtIcon className="size-4 shrink-0" aria-hidden="true" />
          <span>Opsional: tambahkan daftar pakaian untuk foto kondisi & checklist produksi.</span>
        </div>
      )}
    </Card>
  )
}

function ItemEvidenceRow({
  item,
  onUpdate,
  onRemove,
}: {
  item: PosItemEvidence
  onUpdate: (patch: Partial<PosItemEvidence>) => void
  onRemove: () => void
}) {
  const inputId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [compressing, setCompressing] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return
    setPhotoError(null)
    setCompressing(true)
    try {
      const compressed = await compressEvidencePhoto(file)
      if (item.photoPreviewUrl) {
        URL.revokeObjectURL(item.photoPreviewUrl)
      }
      const previewUrl = URL.createObjectURL(compressed)
      onUpdate({
        photoFile: compressed,
        photoPreviewUrl: previewUrl,
        photoSizeBytes: compressed.size,
      })
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Gagal memproses foto.')
    } finally {
      setCompressing(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleClearPhoto = () => {
    if (item.photoPreviewUrl) {
      URL.revokeObjectURL(item.photoPreviewUrl)
    }
    onUpdate({
      photoFile: null,
      photoPreviewUrl: null,
      photoSizeBytes: null,
    })
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-border bg-muted/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-base font-semibold text-foreground md:text-sm">
          {item.name}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={`Kurangi ${item.name}`}
            className="size-11"
            onClick={() => onUpdate({ quantity: Math.max(1, item.quantity - 1) })}
          >
            <MinusIcon className="size-4" aria-hidden="true" />
          </Button>
          <span className="w-8 text-center text-sm font-bold tabular-nums">{item.quantity}</span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={`Tambah ${item.name}`}
            className="size-11"
            onClick={() => onUpdate({ quantity: item.quantity + 1 })}
          >
            <PlusIcon className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Hapus ${item.name}`}
            className="size-11 text-muted-foreground hover:text-expense"
            onClick={() => {
              if (item.photoPreviewUrl) URL.revokeObjectURL(item.photoPreviewUrl)
              onRemove()
            }}
          >
            <Trash2Icon className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          value={item.note}
          onChange={(e) => onUpdate({ note: e.target.value })}
          placeholder="Catatan kondisi (mis. noda tinta di kerah)"
          aria-label={`Catatan untuk ${item.name}`}
          className="h-11 flex-1 text-base md:text-sm"
        />

        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => void handleFileSelected(e.target.files?.[0])}
        />

        <Button
          type="button"
          variant={item.photoPreviewUrl ? 'outline' : 'secondary'}
          loading={compressing}
          onClick={() => fileInputRef.current?.click()}
          className="min-h-11 shrink-0"
        >
          <CameraIcon className="size-4" aria-hidden="true" />
          <span>{item.photoPreviewUrl ? 'Ganti foto' : 'Foto kamera'}</span>
        </Button>
      </div>

      {item.photoPreviewUrl ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={item.photoPreviewUrl}
              alt={`Bukti ${item.name}`}
              className="size-12 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">Foto siap diunggah</p>
              {item.photoSizeBytes ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {Math.max(1, Math.round(item.photoSizeBytes / 1024))} KB
                </p>
              ) : null}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Hapus foto ${item.name}`}
            className="size-11 shrink-0 text-muted-foreground hover:text-expense"
            onClick={handleClearPhoto}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      {photoError ? (
        <p role="alert" className="text-sm font-medium text-expense">
          {photoError}
        </p>
      ) : null}
    </div>
  )
}
