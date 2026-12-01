import { useSelector } from '@legendapp/state/react'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod/v4-mini'
import type { BadgeVariant } from '@/components/ui/badge'
import { laundryKeys, useLaundryScope } from '@/hooks/api/useLaundryMe'
import { laundryCall, pageOf } from '@/services/laundry/client'
import { outletStore } from '@/stores/outlet'

export const ProductionStepDTOSchema = z.object({
  id: z.string(),
  stepKey: z.string(),
  sortOrder: z.number(),
  isRequired: z.boolean(),
  isDone: z.boolean(),
  completedAt: z.nullable(z.string()),
  completedByUserId: z.nullable(z.string()),
  completedByName: z.nullable(z.string()),
})

export const ProductionOrderDTOSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  outletId: z.string(),
  status: z.string(),
  storageRack: z.nullable(z.string()),
  estimatedReadyAt: z.nullable(z.string()),
  note: z.nullable(z.string()),
  serviceNameList: z.array(z.string()),
  stepList: z.array(ProductionStepDTOSchema),
})

export const ProductionQueueItemDTOSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  outletId: z.string(),
  status: z.string(),
  storageRack: z.nullable(z.string()),
  estimatedReadyAt: z.nullable(z.string()),
  orderDate: z.string(),
  serviceNameList: z.array(z.string()),
  requiredStepCount: z.number(),
  doneRequiredStepCount: z.number(),
})

export const ProductionQueuePageDTOSchema = pageOf(ProductionQueueItemDTOSchema)

export const OrderEvidenceItemDTOSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.number(),
  note: z.optional(z.nullable(z.string())),
  hasPhoto: z.optional(z.boolean()),
})

export const OrderEvidenceLineDTOSchema = z.object({
  id: z.string(),
  serviceName: z.optional(z.string()),
  items: z._default(z.array(OrderEvidenceItemDTOSchema), []),
})

export const OrderEvidenceDetailDTOSchema = z.object({
  id: z.string(),
  customerName: z.optional(z.string()),
  lines: z._default(z.array(OrderEvidenceLineDTOSchema), []),
})

export type ProductionStepDTO = z.infer<typeof ProductionStepDTOSchema>
export type ProductionOrderDTO = z.infer<typeof ProductionOrderDTOSchema>
export type ProductionQueueItemDTO = z.infer<typeof ProductionQueueItemDTOSchema>
export type ProductionQueuePageDTO = z.infer<typeof ProductionQueuePageDTOSchema>
export type OrderEvidenceItemDTO = z.infer<typeof OrderEvidenceItemDTOSchema> & {
  serviceName?: string
}

export type ProductionFilterKey = 'queued' | 'in_production' | 'ready'

export const PRODUCTION_FILTER_OPTIONS: readonly {
  key: ProductionFilterKey
  label: string
}[] = [
  { key: 'queued', label: 'Antrean' },
  { key: 'in_production', label: 'Sedang Diproses' },
  { key: 'ready', label: 'Siap Ambil / Rak' },
]

export const STORAGE_RACK_PRESETS = [
  'A-01',
  'A-02',
  'A-03',
  'B-01',
  'B-02',
  'B-03',
  'C-01',
  'C-02',
  'VIP-1',
  'Gantung',
] as const

export const PRODUCTION_STEP_LABELS: Record<string, string> = {
  label: 'Label',
  sortir: 'Sortir',
  cleaning: 'Cleaning',
  spotting: 'Spotting',
  detailing: 'Detailing',
  cuci: 'Cuci',
  kering: 'Kering',
  setrika: 'Setrika',
  lipat: 'Lipat',
  pengemasan: 'Pengemasan',
  rak_penyimpanan: 'Rak Penyimpanan',
}

export const PRODUCTION_STATUS_META: Record<string, { label: string; tone: BadgeVariant }> = {
  received: { label: 'Antrean', tone: 'capital' },
  in_production: { label: 'Diproses', tone: 'due' },
  ready: { label: 'Siap di rak', tone: 'income' },
  ready_for_pickup: { label: 'Siap diambil', tone: 'income' },
  ready_for_delivery: { label: 'Siap diantar', tone: 'income' },
  out_for_delivery: { label: 'Sedang diantar', tone: 'capital' },
  completed: { label: 'Selesai', tone: 'income' },
  cancelled: { label: 'Dibatalkan', tone: 'expense' },
}

export function getProductionStepLabel(stepKey: string): string {
  const normalized = stepKey.trim().toLowerCase()
  if (PRODUCTION_STEP_LABELS[normalized]) {
    return PRODUCTION_STEP_LABELS[normalized]
  }
  return normalized
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function getProductionStatusMeta(status: string): { label: string; tone: BadgeVariant } {
  return (
    PRODUCTION_STATUS_META[status.trim().toLowerCase()] ?? {
      label: status,
      tone: 'muted',
    }
  )
}

/** Extracts a clean order code or QR token from raw scan text or a `/track/` URL. */
export function extractProductionCode(rawValue: string): string | null {
  const trimmed = rawValue.trim()
  if (!trimmed) return null

  let candidate = trimmed
  const trackMatch = /\/track\/([^/?#]+)/i.exec(trimmed)
  if (trackMatch?.[1]) {
    try {
      candidate = decodeURIComponent(trackMatch[1]).trim()
    } catch {
      candidate = trackMatch[1].trim()
    }
  } else if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed)
      const segments = url.pathname.split('/').filter(Boolean)
      const last = segments[segments.length - 1]
      if (last) candidate = decodeURIComponent(last).trim()
    } catch {
      return null
    }
  }

  if (candidate.length === 0 || candidate.length > 64) {
    return null
  }
  return candidate
}

/** Formats an ISO timestamp into concise Jakarta local time without timezone suffix. */
export function formatWorkshopTime(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).format(date)
}

function compareQueueDeadline(a: ProductionQueueItemDTO, b: ProductionQueueItemDTO): number {
  if (a.estimatedReadyAt && b.estimatedReadyAt) {
    return a.estimatedReadyAt.localeCompare(b.estimatedReadyAt)
  }
  if (a.estimatedReadyAt) return -1
  if (b.estimatedReadyAt) return 1
  return a.orderDate.localeCompare(b.orderDate)
}

/** Fetches the workshop queue for the selected filter tab and outlet. */
export async function fetchProductionQueueByFilter(
  filterKey: ProductionFilterKey,
  outletId: string | null,
): Promise<ProductionQueueItemDTO[]> {
  const baseQuery = {
    limit: 50,
    offset: 0,
    outletId: outletId ?? undefined,
  }

  if (filterKey === 'queued') {
    const page = await laundryCall({
      path: '/production/queue',
      query: { ...baseQuery, status: 'received' },
      schema: ProductionQueuePageDTOSchema,
    })
    return page.items
  }

  if (filterKey === 'in_production') {
    const page = await laundryCall({
      path: '/production/queue',
      query: { ...baseQuery, status: 'in_production' },
      schema: ProductionQueuePageDTOSchema,
    })
    return page.items
  }

  const [readyPickup, readyDelivery, readyLegacy] = await Promise.all([
    laundryCall({
      path: '/production/queue',
      query: { ...baseQuery, status: 'ready_for_pickup' },
      schema: ProductionQueuePageDTOSchema,
    }),
    laundryCall({
      path: '/production/queue',
      query: { ...baseQuery, status: 'ready_for_delivery' },
      schema: ProductionQueuePageDTOSchema,
    }),
    laundryCall({
      path: '/production/queue',
      query: { ...baseQuery, status: 'ready' },
      schema: ProductionQueuePageDTOSchema,
    }),
  ])

  const merged = new Map<string, ProductionQueueItemDTO>()
  for (const item of [...readyPickup.items, ...readyDelivery.items, ...readyLegacy.items]) {
    merged.set(item.id, item)
  }
  return [...merged.values()].sort(compareQueueDeadline)
}

export function fetchProductionOrderLookup(code: string): Promise<ProductionOrderDTO> {
  return laundryCall({
    path: `/production/orders/lookup/${encodeURIComponent(code)}`,
    schema: ProductionOrderDTOSchema,
  })
}

export async function fetchOrderEvidenceItems(orderId: string): Promise<{
  customerName: string | null
  items: OrderEvidenceItemDTO[]
}> {
  const detail = await laundryCall({
    path: `/orders/${orderId}`,
    schema: OrderEvidenceDetailDTOSchema,
  })

  const items: OrderEvidenceItemDTO[] = []
  for (const line of detail.lines) {
    for (const item of line.items) {
      if (item.note || item.hasPhoto) {
        items.push({
          ...item,
          serviceName: line.serviceName,
        })
      }
    }
  }

  return {
    customerName: detail.customerName ?? null,
    items,
  }
}

export function useProductionQueueQuery(filterKey: ProductionFilterKey) {
  const organizationId = useLaundryScope()
  const outletId = useSelector(outletStore.activeOutletId)

  return useQuery({
    queryKey: [...laundryKeys.resource('production-queue', organizationId, outletId), filterKey],
    enabled: Boolean(organizationId),
    queryFn: () => fetchProductionQueueByFilter(filterKey, outletId),
  })
}

export function useProductionOrderLookupQuery(code: string | null) {
  const organizationId = useLaundryScope()
  const outletId = useSelector(outletStore.activeOutletId)

  return useQuery({
    queryKey: [
      ...laundryKeys.resource('production-lookup', organizationId, outletId),
      code ?? null,
    ],
    enabled: Boolean(organizationId && code),
    queryFn: () => fetchProductionOrderLookup(code!),
  })
}

export function useProductionOrderEvidenceQuery(orderId: string | null, enabled: boolean) {
  const organizationId = useLaundryScope()
  const outletId = useSelector(outletStore.activeOutletId)

  return useQuery({
    queryKey: [
      ...laundryKeys.resource('production-order-evidence', organizationId, outletId),
      orderId ?? null,
    ],
    enabled: Boolean(organizationId && orderId && enabled),
    staleTime: 30_000,
    queryFn: () => fetchOrderEvidenceItems(orderId!),
  })
}
