import { CameraIcon, CheckIcon, RotateCcwIcon, TriangleAlertIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from '@/components/ui/attachment'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import {
  useUpdateLaundryCourierTaskStatus,
  useUploadLaundryCourierProof,
} from '@/hooks/api/useLaundryResources'
import { COURIER_TYPE_META, type CourierOrderMeta, type CourierTaskItem } from './courier-types'
import { prepareCourierProofFile } from './proof-image'

export type CourierProofConfirmSheetProps = {
  task: CourierTaskItem | null
  orderMeta?: CourierOrderMeta
  onOpenChange: (open: boolean) => void
  onCompleted: (message: string) => void
  onError: (message: string) => void
}

export function CourierProofConfirmSheet({
  task,
  orderMeta,
  onOpenChange,
  onCompleted,
  onError,
}: CourierProofConfirmSheetProps) {
  const fileInputId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [syncedTaskId, setSyncedTaskId] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [isPreparingImage, setIsPreparingImage] = useState(false)

  const uploadProof = useUploadLaundryCourierProof()
  const updateStatus = useUpdateLaundryCourierTaskStatus()

  const nextTaskId = task?.id ?? null
  if (nextTaskId !== syncedTaskId) {
    setSyncedTaskId(nextTaskId)
    setSelectedFile(null)
    setNote(task?.note ?? '')
    setFormError(null)
  }

  const previewUrl = useMemo(() => {
    if (!selectedFile) return null
    return URL.createObjectURL(selectedFile)
  }, [selectedFile])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const open = Boolean(task)
  const isBusy = isPreparingImage || uploadProof.isPending || updateStatus.isPending

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSelectedFile(null)
      setFormError(null)
    }
    onOpenChange(nextOpen)
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setFormError(null)
    setIsPreparingImage(true)
    try {
      const prepared = await prepareCourierProofFile(file)
      setSelectedFile(prepared)
    } catch {
      setFormError('Gagal memproses foto. Coba ambil ulang gambar.')
    } finally {
      setIsPreparingImage(false)
    }
  }

  const handleConfirmDone = async () => {
    if (!task) return
    setFormError(null)
    try {
      if (selectedFile) {
        await uploadProof.mutateAsync({ taskId: task.id, file: selectedFile })
      }
      const trimmedNote = note.trim()
      await updateStatus.mutateAsync({
        id: task.id,
        status: 'done',
        note: trimmedNote.length > 0 ? trimmedNote : null,
      })
      handleOpenChange(false)
      onCompleted(
        selectedFile ? 'Tugas selesai dan foto bukti tersimpan.' : 'Tugas kurir ditandai selesai.',
      )
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal menyelesaikan tugas. Silakan coba lagi.'
      setFormError(message)
      onError(message)
    }
  }

  const handleMarkFailed = async () => {
    if (!task) return
    const trimmedNote = note.trim()
    if (trimmedNote.length < 3) {
      setFormError('Isi catatan singkat minimal 3 karakter saat menandai tugas gagal.')
      return
    }
    setFormError(null)
    try {
      await updateStatus.mutateAsync({
        id: task.id,
        status: 'failed',
        note: trimmedNote,
      })
      handleOpenChange(false)
      onCompleted('Status tugas diperbarui menjadi gagal.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memperbarui status tugas.'
      setFormError(message)
      onError(message)
    }
  }

  const typeLabel = task ? COURIER_TYPE_META[task.taskType].label : 'Tugas'
  const orderCode = orderMeta?.code ?? task?.orderId.slice(0, 8).toUpperCase() ?? ''
  const customerName = orderMeta?.customerName ?? 'Pelanggan'

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={handleOpenChange}
      dismissible={!isBusy}
      title={`Konfirmasi ${typeLabel}`}
      description={`${orderCode} - ${customerName}`}
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row-reverse sm:justify-start">
          <Button
            type="button"
            size="lg"
            loading={uploadProof.isPending || updateStatus.isPending}
            disabled={isPreparingImage}
            onClick={() => void handleConfirmDone()}
            className="min-h-12 w-full sm:w-auto"
          >
            <CheckIcon className="size-4" aria-hidden="true" />
            Konfirmasi Selesai
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() => void handleMarkFailed()}
            className="min-h-11 w-full text-expense hover:text-expense sm:w-auto"
          >
            <TriangleAlertIcon className="size-4" aria-hidden="true" />
            Tandai Gagal
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <FormErrorAlert message={formError} />

        {/* 1-tap camera capture */}
        <div className="flex flex-col gap-2.5">
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept="image/*"
            capture="environment"
            disabled={isBusy}
            aria-label="Ambil foto bukti kurir"
            className="sr-only"
            onChange={(event) => void handleFileChange(event)}
          />

          {previewUrl && selectedFile ? (
            <div className="flex flex-col gap-2.5">
              <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-muted">
                <img
                  src={previewUrl}
                  alt={`Pratinjau foto bukti ${typeLabel.toLowerCase()} ${orderCode}`}
                  width={640}
                  height={360}
                  className="size-full object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Attachment
                  state={isPreparingImage ? 'processing' : 'done'}
                  className="w-full sm:w-auto"
                >
                  <AttachmentMedia variant="image">
                    <img src={previewUrl} alt="" width={40} height={40} />
                  </AttachmentMedia>
                  <AttachmentContent>
                    <AttachmentTitle>{selectedFile.name}</AttachmentTitle>
                    <AttachmentDescription>
                      {Math.max(1, Math.round(selectedFile.size / 1024))} KB (WebP)
                    </AttachmentDescription>
                  </AttachmentContent>
                </Attachment>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-11 w-full sm:w-auto"
                >
                  <RotateCcwIcon className="size-4" aria-hidden="true" />
                  Ambil Ulang
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              loading={isPreparingImage}
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-14 w-full border-dashed"
            >
              <CameraIcon className="size-5" aria-hidden="true" />
              Ambil Foto Bukti (Kamera)
            </Button>
          )}
        </div>

        <FormField
          label="Catatan lapangan"
          helperText="Opsional saat selesai; wajib minimal 3 karakter jika menandai gagal."
        >
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Misal: Diterima satpam / pelanggan tidak ada di lokasi"
            rows={3}
            disabled={isBusy}
            className="text-base"
          />
        </FormField>
      </div>
    </ResponsiveModal>
  )
}
