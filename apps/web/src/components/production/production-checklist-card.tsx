import type { StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import {
  ArrowLeftIcon,
  CheckIcon,
  ClockIcon,
  ImageIcon,
  LoaderCircleIcon,
  PackageCheckIcon,
  RefreshCwIcon,
  StickyNoteIcon,
  UserCheckIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusNotice } from '@/components/ui/states'
import { useToggleLaundryProductionStep } from '@/hooks/api/useLaundryResources'
import { cn } from '@/lib/utils'
import { getOrderItemPhotoBlob } from '@/services/laundry/orders'
import {
  formatWorkshopTime,
  getProductionStatusMeta,
  getProductionStepLabel,
  ProductionStepDTOSchema,
  useProductionOrderEvidenceQuery,
  type OrderEvidenceItemDTO,
  type ProductionOrderDTO,
  type ProductionStepDTO,
} from './production-api'

export function ProductionChecklistSkeleton() {
  return (
    <div
      role="status"
      aria-label="Memuat checklist produksi"
      aria-busy="true"
      className="space-y-4"
    >
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-4 w-24 rounded-lg" />
            <Skeleton className="h-6 w-48 rounded-lg" />
          </div>
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Skeleton className="h-6 w-32 rounded-full" />
          <Skeleton className="h-6 w-28 rounded-full" />
        </div>
        <Skeleton className="mt-4 h-12 w-full rounded-xl" />
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-36 rounded-lg" />
          <Skeleton className="h-4 w-20 rounded-lg" />
        </div>
        <div className="mt-4 space-y-2.5">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      </Card>
    </div>
  )
}

function ItemEvidencePhotoButton({
  orderId,
  item,
  onPreview,
}: {
  orderId: string
  item: OrderEvidenceItemDTO
  onPreview: (url: string, item: OrderEvidenceItemDTO) => void
}) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!item.hasPhoto) return
    let cancelled = false
    let createdUrl: string | null = null

    void getOrderItemPhotoBlob(orderId, item.id)
      .then((blob) => {
        if (cancelled) return
        createdUrl = URL.createObjectURL(blob)
        setThumbUrl(createdUrl)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [orderId, item.id, item.hasPhoto])

  if (!item.hasPhoto) return null

  if (failed) {
    return (
      <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground">
        <ImageIcon className="size-5" aria-hidden="true" />
      </span>
    )
  }

  if (!thumbUrl) {
    return <Skeleton className="size-14 shrink-0 rounded-xl" />
  }

  return (
    <button
      type="button"
      aria-label={`Lihat foto kondisi ${item.name}`}
      onClick={() => onPreview(thumbUrl, item)}
      className="touch-target relative size-14 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-border bg-muted transition-transform duration-150 ease-out active:scale-95"
    >
      <img
        src={thumbUrl}
        alt={`Bukti kondisi ${item.name}`}
        width={56}
        height={56}
        className="size-full object-cover"
      />
    </button>
  )
}

export type ProductionChecklistCardProps = {
  order: ProductionOrderDTO
  staffRole: StaffRoleDTO | null
  isRefreshing: boolean
  onRefresh: () => void
  onOpenRackSheet: () => void
  onOrderUpdated: (updated: ProductionOrderDTO) => void
  onBackToQueue?: () => void
}

/**
 * Workshop production checklist card with >= 48px one-handed tap rows,
 * immediate employee name + timestamp display, item evidence notes/photos, and rack picker trigger.
 */
export function ProductionChecklistCard({
  order,
  staffRole,
  isRefreshing,
  onRefresh,
  onOpenRackSheet,
  onOrderUpdated,
  onBackToQueue,
}: ProductionChecklistCardProps) {
  const toggleStepMutation = useToggleLaundryProductionStep()
  const [pendingStepId, setPendingStepId] = useState<string | null>(null)
  const [stepError, setStepError] = useState<string | null>(null)
  const [previewEvidence, setPreviewEvidence] = useState<{
    url: string
    item: OrderEvidenceItemDTO
  } | null>(null)

  const canReadEvidence = staffRole === 'owner'
  const evidenceQuery = useProductionOrderEvidenceQuery(order.id, canReadEvidence)

  const statusMeta = getProductionStatusMeta(order.status)
  const estimatedText = formatWorkshopTime(order.estimatedReadyAt)
  const requiredSteps = order.stepList.filter((step) => step.isRequired)
  const doneRequiredCount = requiredSteps.filter((step) => step.isDone).length
  const totalRequiredCount = requiredSteps.length
  const evidenceItems = evidenceQuery.data?.items ?? []

  const handleToggleStep = async (step: ProductionStepDTO) => {
    if (pendingStepId) return
    setPendingStepId(step.id)
    setStepError(null)

    try {
      const raw = await toggleStepMutation.mutateAsync({
        orderId: order.id,
        stepId: step.id,
        isDone: !step.isDone,
      })

      const parsedStep = ProductionStepDTOSchema.safeParse(raw.step)
      const nextStatus = typeof raw.orderStatus === 'string' ? raw.orderStatus : order.status
      const nextStep: ProductionStepDTO = parsedStep.success
        ? parsedStep.data
        : {
            ...step,
            isDone: !step.isDone,
            completedAt: !step.isDone ? new Date().toISOString() : null,
            completedByName: !step.isDone ? (step.completedByName ?? 'Staf') : null,
          }

      onOrderUpdated({
        ...order,
        status: nextStatus,
        stepList: order.stepList.map((item) => (item.id === step.id ? nextStep : item)),
      })
    } catch (error) {
      setStepError(
        error instanceof Error ? error.message : 'Gagal memperbarui langkah produksi. Coba lagi.',
      )
    } finally {
      setPendingStepId(null)
    }
  }

  return (
    <div className="space-y-4">
      {onBackToQueue ? (
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <Button type="button" variant="outline" className="h-11 px-3.5" onClick={onBackToQueue}>
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            <span>Kembali ke antrean</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-11 px-3.5"
            loading={isRefreshing}
            onClick={onRefresh}
          >
            {!isRefreshing ? <RefreshCwIcon className="size-4" aria-hidden="true" /> : null}
            <span>Muat ulang</span>
          </Button>
        </div>
      ) : null}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">Order produksi</p>
            <h2 className="mt-0.5 font-mono text-lg font-bold tracking-tight break-all text-foreground tabular-nums sm:text-xl">
              {order.orderNumber}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Badge variant={statusMeta.tone}>{statusMeta.label}</Badge>
            {!onBackToQueue ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Muat ulang detail produksi"
                className="hidden size-10 lg:inline-flex"
                loading={isRefreshing}
                onClick={onRefresh}
              >
                {!isRefreshing ? <RefreshCwIcon className="size-4" aria-hidden="true" /> : null}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {order.serviceNameList.map((serviceName) => (
            <span
              key={serviceName}
              className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-sm font-medium text-foreground"
            >
              {serviceName}
            </span>
          ))}
          {estimatedText ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-due-soft px-3 py-1 text-sm font-medium text-due tabular-nums">
              <ClockIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Target {estimatedText}</span>
            </span>
          ) : null}
        </div>

        {order.note ? (
          <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-border/80 bg-muted/50 px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
            <StickyNoteIcon
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="min-w-0 break-words">{order.note}</p>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onOpenRackSheet}
          className="mt-4 flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-2.5 text-left shadow-[0_1px_2px_rgba(14,15,12,0.05)] transition-[transform,border-color,background-color] duration-150 ease-out hover:border-foreground/30 active:scale-98"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
              <PackageCheckIcon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">Rak Penyimpanan</p>
              <p className="truncate text-[15px] font-semibold text-foreground">
                {order.storageRack ? `Rak ${order.storageRack}` : 'Belum ditempatkan'}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-card px-3 py-1 text-sm font-semibold text-foreground">
            {order.storageRack ? 'Ubah rak' : 'Pilih rak'}
          </span>
        </button>
      </Card>

      {evidenceItems.length > 0 ? (
        <Card className="p-4 sm:p-5">
          <h3 className="font-display text-base font-bold text-foreground">
            Catatan & bukti kondisi item
          </h3>
          <div className="mt-3 space-y-2.5">
            {evidenceItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-muted/35 p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-foreground">
                    {item.name} ({item.quantity}x)
                  </p>
                  {item.serviceName ? (
                    <p className="text-sm text-muted-foreground">{item.serviceName}</p>
                  ) : null}
                  {item.note ? (
                    <p className="mt-1 text-sm leading-snug break-words text-foreground">
                      {item.note}
                    </p>
                  ) : null}
                </div>
                <ItemEvidencePhotoButton
                  orderId={order.id}
                  item={item}
                  onPreview={(url, target) => setPreviewEvidence({ url, item: target })}
                />
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-foreground sm:text-lg">
            Checklist proses
          </h3>
          {totalRequiredCount > 0 ? (
            <span className="text-sm font-semibold text-muted-foreground tabular-nums">
              {doneRequiredCount}/{totalRequiredCount} wajib selesai
            </span>
          ) : null}
        </div>

        {stepError ? (
          <StatusNotice
            tone="error"
            text={stepError}
            onDismiss={() => setStepError(null)}
            className="mt-3"
          />
        ) : null}

        {order.stepList.length === 0 ? (
          <div className="mt-3 rounded-xl bg-muted/50 px-4 py-3.5 text-sm text-muted-foreground">
            Layanan pada pesanan ini tidak memiliki langkah checklist produksi.
          </div>
        ) : (
          <div className="mt-3 space-y-2" role="group" aria-label="Checklist langkah produksi">
            {order.stepList.map((step) => {
              const isMutating = pendingStepId === step.id
              const completedLabel = formatWorkshopTime(step.completedAt)
              const workerLabel = step.completedByName?.trim() || 'Staf workshop'

              return (
                <button
                  key={step.id}
                  type="button"
                  aria-pressed={step.isDone}
                  disabled={Boolean(pendingStepId)}
                  onClick={() => void handleToggleStep(step)}
                  className={cn(
                    'flex min-h-13 w-full cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-[transform,background-color,border-color] duration-150 ease-out active:scale-98 disabled:cursor-not-allowed',
                    step.isDone
                      ? 'border-[#163300]/25 bg-secondary/55 text-foreground dark:border-primary/35 dark:bg-secondary/45'
                      : 'border-border bg-card text-foreground shadow-[0_1px_2px_rgba(14,15,12,0.04)] hover:border-foreground/25',
                    isMutating && 'opacity-75',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors duration-150',
                      step.isDone
                        ? 'border-[#163300] bg-[#163300] text-[#9fe870] dark:border-primary dark:bg-primary dark:text-primary-foreground'
                        : 'border-input bg-background text-transparent',
                    )}
                  >
                    {isMutating ? (
                      <LoaderCircleIcon
                        className={cn(
                          'size-4 animate-spin',
                          step.isDone ? 'text-current' : 'text-foreground',
                        )}
                      />
                    ) : step.isDone ? (
                      <CheckIcon className="size-4 stroke-[2.5]" />
                    ) : null}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'text-[15px] leading-5 font-semibold',
                          step.isDone ? 'text-foreground' : 'text-foreground',
                        )}
                      >
                        {getProductionStepLabel(step.stepKey)}
                      </span>
                      {!step.isRequired ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                          Opsional
                        </span>
                      ) : null}
                    </div>

                    {step.isDone ? (
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm leading-5 text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1 font-medium text-foreground/85">
                          <UserCheckIcon className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>{workerLabel}</span>
                        </span>
                        <span>{completedLabel ? `· ${completedLabel}` : '· Baru saja'}</span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-sm leading-5 text-muted-foreground">
                        Ketuk untuk menandai selesai
                      </p>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </Card>

      <ResponsiveModal
        open={Boolean(previewEvidence)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPreviewEvidence(null)
        }}
        title={previewEvidence?.item.name ?? 'Foto kondisi item'}
        description={previewEvidence?.item.note ?? undefined}
      >
        {previewEvidence ? (
          <div className="overflow-hidden rounded-xl border border-border bg-muted">
            <img
              src={previewEvidence.url}
              alt={`Bukti kondisi ${previewEvidence.item.name}`}
              width={640}
              height={480}
              className="max-h-[65dvh] w-full object-contain"
            />
          </div>
        ) : null}
      </ResponsiveModal>
    </div>
  )
}
