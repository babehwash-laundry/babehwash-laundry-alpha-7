import { CameraIcon, ImageIcon, LoaderCircleIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { Button } from '@/components/ui/button'
import { useUploadLaundryOrderItemPhoto } from '@/hooks/api/useLaundryResources'
import { getOrderItemPhotoBlob } from '@/services/laundry/orders'
import type { ExtendedOrderItemDetail } from './orders-types'

export type OrderItemPhotoRowProps = {
  orderId: string
  item: ExtendedOrderItemDetail
  canEdit: boolean
  onPhotoUploaded?: () => void
}

/** Renders an order item with evidence photo preview and upload/replace controls. */
export function OrderItemPhotoRow({
  orderId,
  item,
  canEdit,
  onPhotoUploaded,
}: OrderItemPhotoRowProps) {
  const inputId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const uploadMutation = useUploadLaundryOrderItemPhoto()

  const [photoState, setPhotoState] = useState<{
    key: string
    url: string | null
    loading: boolean
    error: string | null
  }>({
    key: '',
    url: null,
    loading: false,
    error: null,
  })
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)

  const itemId = item.id
  const photoKey = item.hasPhoto && itemId ? `${orderId}:${itemId}` : ''

  useEffect(() => {
    if (!item.hasPhoto || !itemId) {
      return
    }

    let cancelled = false
    let objectUrl: string | null = null

    void (async () => {
      setPhotoState({ key: photoKey, url: null, loading: true, error: null })
      try {
        const blob = await getOrderItemPhotoBlob(orderId, itemId)
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setPhotoState({ key: photoKey, url: objectUrl, loading: false, error: null })
      } catch {
        if (!cancelled) {
          setPhotoState({
            key: photoKey,
            url: null,
            loading: false,
            error: 'Foto gagal dimuat.',
          })
        }
      }
    })()

    return () => {
      cancelled = true
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [item.hasPhoto, itemId, orderId, photoKey])

  const photoUrl = photoKey && photoState.key === photoKey ? photoState.url : null
  const photoLoading = Boolean(photoKey) && photoState.key === photoKey && photoState.loading
  const photoError =
    uploadError ?? (photoKey && photoState.key === photoKey ? photoState.error : null)

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !itemId) return

    setUploadError(null)
    try {
      await uploadMutation.mutateAsync({ orderId, itemId, file })
      onPhotoUploaded?.()
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Gagal mengunggah foto.')
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border/80 bg-muted/30 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug font-medium text-foreground md:text-sm">
            {item.quantity}x {item.name}
          </p>
          {item.note ? (
            <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{item.note}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {itemId && canEdit ? (
            <>
              <input
                ref={fileInputRef}
                id={inputId}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => void handleFileChange(event)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={uploadMutation.isPending}
                className="min-h-11 px-3 md:min-h-9"
                onClick={() => fileInputRef.current?.click()}
              >
                <CameraIcon className="size-4" aria-hidden="true" />
                <span>{item.hasPhoto ? 'Ganti foto' : 'Unggah foto'}</span>
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {photoLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" />
          <span>Memuat foto bukti…</span>
        </div>
      ) : null}

      {photoError ? (
        <p className="text-sm font-medium text-expense" role="alert">
          {photoError}
        </p>
      ) : null}

      {photoUrl ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="group relative flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-card p-1.5 pr-3 text-left transition-colors hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <img
              src={photoUrl}
              alt={`Foto bukti ${item.name}`}
              width={48}
              height={48}
              className="size-12 rounded-md object-cover"
            />
            <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <ImageIcon className="size-4 text-muted-foreground" aria-hidden="true" />
              {expanded ? 'Tutup pratinjau' : 'Lihat bukti foto'}
            </span>
          </button>
        </div>
      ) : null}

      {photoUrl && expanded ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card p-2">
          <img
            src={photoUrl}
            alt={`Pratinjau penuh bukti ${item.name}`}
            width={640}
            height={480}
            className="max-h-72 w-full rounded-lg object-contain"
          />
        </div>
      ) : null}
    </div>
  )
}
