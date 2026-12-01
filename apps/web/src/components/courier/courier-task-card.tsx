import {
  CameraIcon,
  CheckCircle2Icon,
  ClockIcon,
  MapPinIcon,
  MessageCircleIcon,
  NavigationIcon,
  PhoneIcon,
  TruckIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import {
  COURIER_STATUS_META,
  COURIER_TYPE_META,
  buildTelHref,
  buildWhatsappHref,
  formatJakartaDateTime,
  type CourierOrderMeta,
  type CourierTaskItem,
} from './courier-types'

export type CourierTaskCardProps = {
  task: CourierTaskItem
  orderMeta?: CourierOrderMeta
  assigneeName?: string | null
  isStarting: boolean
  onStartTask: (task: CourierTaskItem) => void
  onOpenCompleteSheet: (task: CourierTaskItem) => void
  onViewProof: (task: CourierTaskItem) => void
}

export function CourierTaskCard({
  task,
  orderMeta,
  assigneeName,
  isStarting,
  onStartTask,
  onOpenCompleteSheet,
  onViewProof,
}: CourierTaskCardProps) {
  const typeMeta = COURIER_TYPE_META[task.taskType]
  const statusMeta = COURIER_STATUS_META[task.status]
  const customerName = orderMeta?.customerName ?? 'Pelanggan'
  const orderCode = orderMeta?.code ?? task.orderId.slice(0, 8).toUpperCase()
  const displayAddress = task.address ?? 'Alamat belum dicatat'
  const scheduledText = formatJakartaDateTime(task.scheduledAt)
  const completedText = formatJakartaDateTime(task.completedAt)

  const waMessage =
    task.taskType === 'pickup'
      ? `Halo ${customerName}, kurir BabehWash sedang menuju lokasi untuk jemput cucian (${orderCode}).`
      : `Halo ${customerName}, kurir BabehWash sedang menuju lokasi untuk mengantar cucian (${orderCode}).`
  const whatsappHref = buildWhatsappHref(orderMeta?.customerWhatsapp, waMessage)
  const telHref = buildTelHref(orderMeta?.customerWhatsapp)

  const canStart = task.status === 'pending' || task.status === 'assigned'
  const canComplete = task.status === 'on_the_way'
  const isDone = task.status === 'done'

  return (
    <Card
      className={cn(
        'flex min-w-0 flex-col gap-3.5 p-4 transition-colors',
        task.status === 'on_the_way' && 'border-[#163300]/35 dark:border-[#9fe870]/40',
      )}
    >
      {/* Header row: Type, Order code, Status */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant={typeMeta.variant} className="shrink-0">
            <TruckIcon className="size-3.5" aria-hidden="true" />
            {typeMeta.label}
          </Badge>
          <span className="truncate font-mono text-sm font-semibold text-foreground">
            {orderCode}
          </span>
        </div>
        <Badge variant={statusMeta.variant} className="shrink-0">
          {statusMeta.label}
        </Badge>
      </div>

      {/* Customer & Address */}
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="min-w-0 truncate text-base leading-6 font-bold tracking-tight text-foreground">
            {customerName}
          </h2>
          {assigneeName ? (
            <span className="text-sm font-medium text-muted-foreground">Kurir: {assigneeName}</span>
          ) : null}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-muted/55 px-3 py-2.5 text-sm leading-5 text-foreground">
          <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="min-w-0 flex-1 wrap-break-word">{displayAddress}</p>
        </div>

        {task.note ? (
          <p className="text-sm leading-5 wrap-break-word text-muted-foreground">
            Catatan: {task.note}
          </p>
        ) : null}

        {scheduledText || completedText ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            {scheduledText ? (
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon className="size-3.5 shrink-0" aria-hidden="true" />
                Jadwal: {scheduledText}
              </span>
            ) : null}
            {completedText ? (
              <span className="inline-flex items-center gap-1.5 text-income">
                <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
                Selesai: {completedText}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 1-tap WhatsApp & Call actions */}
      {whatsappHref || telHref ? (
        <div className="grid grid-cols-2 gap-2">
          {whatsappHref ? (
            <Button asChild variant="outline" className="min-h-11 w-full">
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                <MessageCircleIcon className="size-4 text-income" aria-hidden="true" />
                WhatsApp
              </a>
            </Button>
          ) : null}
          {telHref ? (
            <Button asChild variant="outline" className="min-h-11 w-full">
              <a href={telHref}>
                <PhoneIcon className="size-4 text-capital" aria-hidden="true" />
                Telepon
              </a>
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Thumb-zone Primary CTA */}
      {canStart ? (
        <Button
          type="button"
          size="lg"
          loading={isStarting}
          onClick={() => onStartTask(task)}
          className="min-h-12 w-full"
        >
          <NavigationIcon className="size-4" aria-hidden="true" />
          {typeMeta.actionStart}
        </Button>
      ) : null}

      {canComplete ? (
        <Button
          type="button"
          size="lg"
          onClick={() => onOpenCompleteSheet(task)}
          className="min-h-12 w-full"
        >
          <CameraIcon className="size-4" aria-hidden="true" />
          Selesaikan & Foto Bukti
        </Button>
      ) : null}

      {isDone && task.hasProof ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => onViewProof(task)}
          className="min-h-11 w-full"
        >
          <CameraIcon className="size-4" aria-hidden="true" />
          Lihat Foto Bukti
        </Button>
      ) : null}
    </Card>
  )
}
