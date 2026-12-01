import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/ui/states'
import { getCourierProofBlob } from '@/services/laundry/courier'
import type { CourierOrderMeta, CourierTaskItem } from './courier-types'

export type CourierProofViewerModalProps = {
  task: CourierTaskItem | null
  orderMeta?: CourierOrderMeta
  onOpenChange: (open: boolean) => void
}

export function CourierProofViewerModal({
  task,
  orderMeta,
  onOpenChange,
}: CourierProofViewerModalProps) {
  const taskId = task?.id ?? null

  const proofQuery = useQuery({
    queryKey: ['laundry', 'courier-proof', taskId],
    enabled: Boolean(taskId),
    queryFn: () => getCourierProofBlob(taskId!),
  })

  const imageUrl = useMemo(() => {
    if (!proofQuery.data) return null
    return URL.createObjectURL(proofQuery.data)
  }, [proofQuery.data])

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [imageUrl])

  const orderCode = orderMeta?.code ?? task?.orderId.slice(0, 8).toUpperCase() ?? ''

  return (
    <ResponsiveModal
      open={Boolean(task)}
      onOpenChange={onOpenChange}
      title="Foto Bukti Kurir"
      description={orderMeta ? `${orderCode} - ${orderMeta.customerName}` : orderCode}
    >
      {proofQuery.isPending ? (
        <Skeleton className="aspect-video w-full rounded-2xl" />
      ) : proofQuery.isError || !imageUrl ? (
        <ErrorState
          title="Foto bukti tidak bisa dimuat"
          description="Periksa sambungan lalu coba lagi."
          onRetry={() => void proofQuery.refetch()}
        />
      ) : (
        <div className="aspect-video w-full overflow-hidden rounded-2xl border border-border bg-muted">
          <img
            src={imageUrl}
            alt={`Foto bukti tugas kurir ${orderCode}`}
            width={800}
            height={450}
            className="size-full object-contain"
          />
        </div>
      )}
    </ResponsiveModal>
  )
}
