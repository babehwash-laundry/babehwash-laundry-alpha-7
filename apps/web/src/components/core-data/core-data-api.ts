import { useSelector } from '@legendapp/state/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  PRODUCTION_STEP_KEY_LIST,
  ProductionStepKeyDTOSchema,
  PaymentMethodDTOSchema,
  ServiceInventoryUsageDTOSchema,
  ServiceWorkflowStepDTOSchema,
  type PaymentMethodDTO,
  type ProductionStepKeyDTO,
  type ServiceInventoryUsageDTO,
  type ServiceWorkflowStepDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { z } from 'zod/v4-mini'
import { laundryKeys, useLaundryScope } from '@/hooks/api/useLaundryMe'
import { ApiClientRequestError } from '@/services/http'
import { laundryCall, pageOf, type LaundryListQuery } from '@/services/laundry/client'
import { outletStore } from '@/stores/outlet'

/** Human-readable Indonesian labels for all 11 production workflow steps. */
export const PRODUCTION_STEP_LABELS: Record<ProductionStepKeyDTO, string> = {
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

export const SERVICE_UNITS = ['kg', 'pcs', 'm2', 'pair', 'pasang', 'set', 'unit'] as const
export type ServiceUnit = (typeof SERVICE_UNITS)[number]

export const PAYMENT_CHANNELS: ReadonlyArray<{ value: PaymentMethodDTO; label: string }> = [
  { value: 'cash', label: 'Tunai' },
  { value: 'transfer', label: 'Transfer Bank' },
  { value: 'qris', label: 'QRIS' },
]

export const INVENTORY_MOVEMENT_LABELS: Record<
  'in' | 'out' | 'auto_deduct' | 'restore' | 'adjustment',
  string
> = {
  in: 'Stok masuk',
  out: 'Stok keluar',
  auto_deduct: 'Pemakaian order',
  restore: 'Pengembalian order',
  adjustment: 'Stok opname',
}

/** Full API record schemas (preserving extra fields stripped by base shared schemas). */
export const OutletRecordDTOSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  address: z.nullable(z.string()),
  phone: z.nullable(z.string()),
  isActive: z.boolean(),
  taxRateBps: z.number(),
  serviceFee: z.number(),
  hasFonnteToken: z.boolean(),
  hasLogo: z.boolean(),
  createdAt: z.string(),
})
export type OutletRecordDTO = z.infer<typeof OutletRecordDTOSchema>

export const ServiceRecordDTOSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  outletId: z.nullable(z.string()),
  name: z.string(),
  description: z.nullable(z.string()),
  unit: z.string(),
  price: z.number(),
  estimatedHours: z.number(),
  isActive: z.boolean(),
  steps: z.array(ServiceWorkflowStepDTOSchema),
  inventoryUsage: z._default(z.array(ServiceInventoryUsageDTOSchema), []),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ServiceRecordDTO = z.infer<typeof ServiceRecordDTOSchema>

export const SimpleCatalogRecordDTOSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  outletId: z.nullable(z.string()),
  name: z.string(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type SimpleCatalogRecordDTO = z.infer<typeof SimpleCatalogRecordDTOSchema>

export const PaymentMethodRecordDTOSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  outletId: z.nullable(z.string()),
  name: z.string(),
  channel: PaymentMethodDTOSchema,
  accountNumber: z.nullable(z.string()),
  accountHolder: z.nullable(z.string()),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type PaymentMethodRecordDTO = z.infer<typeof PaymentMethodRecordDTOSchema>

export const VoucherRecordDTOSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  outletId: z.nullable(z.string()),
  code: z.string(),
  discountType: z.enum(['fixed', 'percent']),
  value: z.number(),
  minSubtotal: z.number(),
  maxDiscount: z.nullable(z.number()),
  usageLimit: z.nullable(z.number()),
  usedCount: z.number(),
  validFrom: z.nullable(z.string()),
  validUntil: z.nullable(z.string()),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type VoucherRecordDTO = z.infer<typeof VoucherRecordDTOSchema>

export const InventoryItemRecordDTOSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  outletId: z.string(),
  name: z.string(),
  unit: z.string(),
  stock: z.number(),
  minStock: z.number(),
  isActive: z.boolean(),
  isLowStock: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type InventoryItemRecordDTO = z.infer<typeof InventoryItemRecordDTOSchema>

export const InventoryMovementTypeAllSchema = z.enum([
  'in',
  'out',
  'auto_deduct',
  'restore',
  'adjustment',
])
export type InventoryMovementTypeAllDTO = z.infer<typeof InventoryMovementTypeAllSchema>

export const InventoryMovementRecordDTOSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  outletId: z.string(),
  inventoryItemId: z.string(),
  inventoryItemName: z.nullable(z.string()),
  unit: z.nullable(z.string()),
  type: InventoryMovementTypeAllSchema,
  quantity: z.number(),
  balanceAfter: z.number(),
  orderId: z.nullable(z.string()),
  note: z.nullable(z.string()),
  actorUserId: z.nullable(z.string()),
  actorName: z.nullable(z.string()),
  createdAt: z.string(),
})
export type InventoryMovementRecordDTO = z.infer<typeof InventoryMovementRecordDTOSchema>

export type OutletMutationPayload = {
  code?: string
  name?: string
  address?: string | null
  phone?: string | null
  taxRateBps?: number
  serviceFee?: number
  fonnteToken?: string | null
  isActive?: boolean
}

export type ServiceMutationPayload = {
  outletId?: string | null
  name: string
  description?: string | null
  unit: string
  price: number
  estimatedHours: number
  isActive: boolean
  steps: ServiceWorkflowStepDTO[]
  inventoryUsage: ServiceInventoryUsageDTO[]
}

export type AdjustInventoryPayload = {
  type: 'in' | 'out' | 'adjustment'
  quantity?: number
  targetStock?: number
  note?: string | null
}

function useCoreDataQuery<T>(
  name: string,
  params: unknown,
  fetcher: () => Promise<T>,
  options: { enabled?: boolean; skipOutletScope?: boolean } = {},
) {
  const organizationId = useLaundryScope()
  const activeOutletId = useSelector(outletStore.activeOutletId)
  const outletScope = options.skipOutletScope ? null : activeOutletId
  return useQuery({
    queryKey: [...laundryKeys.resource(name, organizationId, outletScope), params ?? null] as const,
    enabled: (options.enabled ?? true) && Boolean(organizationId),
    queryFn: fetcher,
  })
}

function useInvalidateLaundry<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: laundryKeys.all })
    },
  })
}

/** Outlets (full DTO + extra config fields). */
export const useCoreOutletList = (
  query: LaundryListQuery & { isActive?: boolean } = {},
  enabled = true,
) =>
  useCoreDataQuery(
    'core-outlets',
    query,
    () =>
      laundryCall({
        path: '/outlets',
        query,
        schema: pageOf(OutletRecordDTOSchema),
        skipOutletHeader: true,
      }),
    { enabled, skipOutletScope: true },
  )

export const useCoreCreateOutlet = () =>
  useInvalidateLaundry((body: OutletMutationPayload) =>
    laundryCall({
      path: '/outlets',
      method: 'POST',
      body,
      schema: OutletRecordDTOSchema,
      skipOutletHeader: true,
    }),
  )

export const useCoreUpdateOutlet = () =>
  useInvalidateLaundry((input: { id: string; body: OutletMutationPayload }) =>
    laundryCall({
      path: `/outlets/${input.id}`,
      method: 'PATCH',
      body: input.body,
      schema: OutletRecordDTOSchema,
      skipOutletHeader: true,
    }),
  )

/** Catalog lists preserving `outletId`, `description`, `maxDiscount`, `usageLimit`, `usedCount`. */
export const useCoreServiceList = (query: LaundryListQuery = {}, enabled = true) =>
  useCoreDataQuery(
    'core-services',
    query,
    () =>
      laundryCall({
        path: '/catalog/services',
        query,
        schema: pageOf(ServiceRecordDTOSchema),
        skipOutletHeader: true,
      }),
    { enabled, skipOutletScope: true },
  )

export const useCoreFragranceList = (query: LaundryListQuery = {}, enabled = true) =>
  useCoreDataQuery(
    'core-fragrances',
    query,
    () =>
      laundryCall({
        path: '/catalog/fragrances',
        query,
        schema: pageOf(SimpleCatalogRecordDTOSchema),
        skipOutletHeader: true,
      }),
    { enabled, skipOutletScope: true },
  )

export const useCoreMasterItemList = (query: LaundryListQuery = {}, enabled = true) =>
  useCoreDataQuery(
    'core-master-items',
    query,
    () =>
      laundryCall({
        path: '/catalog/master-items',
        query,
        schema: pageOf(SimpleCatalogRecordDTOSchema),
        skipOutletHeader: true,
      }),
    { enabled, skipOutletScope: true },
  )

export const useCorePaymentMethodList = (query: LaundryListQuery = {}, enabled = true) =>
  useCoreDataQuery(
    'core-payment-methods',
    query,
    () =>
      laundryCall({
        path: '/catalog/payment-methods',
        query,
        schema: pageOf(PaymentMethodRecordDTOSchema),
        skipOutletHeader: true,
      }),
    { enabled, skipOutletScope: true },
  )

export const useCoreVoucherList = (query: LaundryListQuery = {}, enabled = true) =>
  useCoreDataQuery(
    'core-vouchers',
    query,
    () =>
      laundryCall({
        path: '/catalog/vouchers',
        query,
        schema: pageOf(VoucherRecordDTOSchema),
        skipOutletHeader: true,
      }),
    { enabled, skipOutletScope: true },
  )

/** Inventory items & movements (preserving `isLowStock`, `balanceAfter`, `auto_deduct`, `restore`). */
export const useCoreInventoryList = (
  query: LaundryListQuery & { lowStockOnly?: boolean } = {},
  enabled = true,
) =>
  useCoreDataQuery(
    'core-inventory',
    query,
    () =>
      laundryCall({
        path: '/inventory/items',
        query,
        schema: pageOf(InventoryItemRecordDTOSchema),
        skipOutletHeader: true,
      }),
    { enabled, skipOutletScope: true },
  )

export const useCoreInventoryMovementList = (
  query: LaundryListQuery & {
    inventoryItemId?: string
    type?: InventoryMovementTypeAllDTO
  } = {},
  enabled = true,
) =>
  useCoreDataQuery(
    'core-inventory-movements',
    query,
    () =>
      laundryCall({
        path: '/inventory/movements',
        query,
        schema: pageOf(InventoryMovementRecordDTOSchema),
        skipOutletHeader: true,
      }),
    { enabled, skipOutletScope: true },
  )

export const useCoreAdjustInventory = () =>
  useInvalidateLaundry((input: { id: string; body: AdjustInventoryPayload }) =>
    laundryCall({
      path: `/inventory/items/${input.id}/adjust`,
      method: 'POST',
      body: input.body,
      schema: z.object({
        item: InventoryItemRecordDTOSchema,
        movement: InventoryMovementRecordDTOSchema,
      }),
      skipOutletHeader: true,
    }),
  )

/** Extract human-readable error details and conflict status from API errors. */
export function getCoreDataErrorInfo(error: unknown, fallback: string) {
  if (error instanceof ApiClientRequestError) {
    return {
      message: error.message || fallback,
      isConflict: error.status === 409 || error.code === 'conflict',
    }
  }
  if (error instanceof Error && error.message.trim()) {
    return { message: error.message, isConflict: false }
  }
  return { message: fallback, isConflict: false }
}

export function formatJakartaDateTime(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value

  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed)

  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(parsed)
    .replace(':', '.')

  return `${datePart}, ${timePart}`
}

export function formatStockQuantity(value: number, unit?: string | null): string {
  const formatted = Number.isInteger(value) ? String(value) : Number(value.toFixed(3)).toString()
  return unit ? `${formatted} ${unit}` : formatted
}

export function isoToJakartaDateInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed)
}

export function defaultWorkflowSteps(): ServiceWorkflowStepDTO[] {
  const defaultKeys: ProductionStepKeyDTO[] = ['label', 'cuci', 'kering', 'setrika', 'pengemasan']
  return defaultKeys.map((stepKey, index) => ({
    stepKey,
    sortOrder: index,
    isRequired: true,
  }))
}

export function isValidProductionStepKey(value: string): value is ProductionStepKeyDTO {
  return ProductionStepKeyDTOSchema.safeParse(value).success
}

export { PRODUCTION_STEP_KEY_LIST }
