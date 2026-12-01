import type { AuditEntityTypeDTO } from '@babehwash-laundry-alpha-7/shared/contracts'
import {
  PAYMENT_METHOD_LIST,
  PRODUCTION_STEP_KEY_LIST,
  PaymentMethodDTOSchema,
  ProductionStepKeyDTOSchema,
  ServiceInventoryUsageDTOSchema,
  ServiceWorkflowStepDTOSchema,
  type FragranceDTO,
  type MasterItemDTO,
  type PaymentMethodDTO,
  type ProductionStepKeyDTO,
  type ServiceDTO,
  type ServiceInventoryUsageDTO,
  type ServiceWorkflowStepDTO,
  type VoucherDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { and, eq, isNull, or, type SQL } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4-mini'
import { writeAuditLog, type DbExecutor } from '../../db/repository-helpers'
import {
  outlets,
  type FragranceRowDTO,
  type MasterItemRowDTO,
  type PaymentMethodRowDTO,
  type ServiceInventoryUsageRowDTO,
  type ServiceRowDTO,
  type ServiceWorkflowStepJson,
  type VoucherRowDTO,
} from '../../db/schema'
import type { AuditActor, Page } from '../../db/types'
import { RepositoryError } from '../../http/errors'

export const SERVICE_UNIT_LIST = ['kg', 'pcs', 'm2', 'pair', 'pasang', 'set', 'unit'] as const
export type ServiceUnitDTO = (typeof SERVICE_UNIT_LIST)[number]
export const ServiceUnitSchema = z.enum(SERVICE_UNIT_LIST)

export const VOUCHER_DISCOUNT_TYPE_LIST = ['fixed', 'percent'] as const
export type VoucherDiscountTypeDTO = (typeof VOUCHER_DISCOUNT_TYPE_LIST)[number]
export const VoucherDiscountTypeSchema = z.enum(VOUCHER_DISCOUNT_TYPE_LIST)

const VALID_STEP_KEYS = new Set<string>(PRODUCTION_STEP_KEY_LIST)

export type CatalogListQuery = {
  limit?: number | undefined
  offset?: number | undefined
  search?: string | undefined
  outletId?: string | undefined
  isActive?: boolean | undefined
  includeOrgWide?: boolean | undefined
}

export type ServiceRecordDTO = ServiceDTO & {
  organizationId: string
  outletId: string | null
  description: string | null
  createdAt: string
  updatedAt: string
}

export type FragranceRecordDTO = FragranceDTO & {
  organizationId: string
  outletId: string | null
  createdAt: string
  updatedAt: string
}

export type MasterItemRecordDTO = MasterItemDTO & {
  organizationId: string
  outletId: string | null
  createdAt: string
  updatedAt: string
}

export type PaymentMethodRecordDTO = {
  id: string
  organizationId: string
  outletId: string | null
  name: string
  channel: PaymentMethodDTO
  accountNumber: string | null
  accountHolder: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type VoucherRecordDTO = VoucherDTO & {
  organizationId: string
  outletId: string | null
  maxDiscount: number | null
  usageLimit: number | null
  usedCount: number
  createdAt: string
  updatedAt: string
}

export type VoucherValidationFailureReason =
  | 'not_found'
  | 'inactive'
  | 'outlet_mismatch'
  | 'not_started'
  | 'expired'
  | 'usage_limit_reached'
  | 'min_subtotal_not_met'

export type VoucherValidationResultDTO = {
  valid: boolean
  reason: VoucherValidationFailureReason | null
  message: string
  discountAmount: number
  finalSubtotal: number
  voucher: VoucherRecordDTO | null
}

/** Zod schemas for catalog inputs */
const trimmedText = (max = 255) => z.string().check(z.trim(), z.minLength(1), z.maxLength(max))
const optNullableText = (max = 255) =>
  z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(max))))
const nonNegInt = () => z.number().check(z.int(), z.minimum(0))

export const CatalogListParamsSchema = z.object({
  limit: z.optional(z.coerce.number().check(z.int(), z.minimum(1), z.maximum(100))),
  offset: z.optional(z.coerce.number().check(z.int(), z.minimum(0))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  outletId: z.optional(z.uuid()),
  isActive: z.optional(
    z.pipe(
      z.enum(['true', 'false']),
      z.transform((val) => val === 'true'),
    ),
  ),
})

function validateUniqueWorkflowSteps(
  steps: readonly ServiceWorkflowStepDTO[] | undefined,
  ctx: z.core.$RefinementCtx,
) {
  if (!steps) return
  const seen = new Set<string>()
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i]
    if (!step) continue
    if (seen.has(step.stepKey)) {
      ctx.issues.push({
        code: 'custom',
        path: ['steps', i, 'stepKey'],
        message: `Langkah produksi duplikat: ${step.stepKey}`,
        input: step.stepKey,
      })
    }
    seen.add(step.stepKey)
  }
}

function validateUniqueInventoryUsages(
  usages: readonly ServiceInventoryUsageDTO[] | undefined,
  ctx: z.core.$RefinementCtx,
) {
  if (!usages) return
  const seen = new Set<string>()
  for (let i = 0; i < usages.length; i += 1) {
    const usage = usages[i]
    if (!usage) continue
    if (seen.has(usage.inventoryItemId)) {
      ctx.issues.push({
        code: 'custom',
        path: ['inventoryUsage', i, 'inventoryItemId'],
        message: 'Item inventori tidak boleh duplikat pada satu layanan',
        input: usage.inventoryItemId,
      })
    }
    seen.add(usage.inventoryItemId)
  }
}

export const CreateServiceBodySchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    name: trimmedText(120),
    description: optNullableText(500),
    unit: z._default(ServiceUnitSchema, 'kg'),
    price: nonNegInt(),
    estimatedHours: z._default(nonNegInt(), 24),
    isActive: z._default(z.boolean(), true),
    steps: z
      .array(ServiceWorkflowStepDTOSchema)
      .check(z.minLength(1, 'minimal satu langkah produksi')),
    inventoryUsage: z._default(z.array(ServiceInventoryUsageDTOSchema), []),
  })
  .check(
    z.superRefine((value, ctx) => {
      validateUniqueWorkflowSteps(value.steps, ctx)
      validateUniqueInventoryUsages(value.inventoryUsage, ctx)
    }),
  )

export const UpdateServiceBodySchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    name: z.optional(trimmedText(120)),
    description: optNullableText(500),
    unit: z.optional(ServiceUnitSchema),
    price: z.optional(nonNegInt()),
    estimatedHours: z.optional(nonNegInt()),
    isActive: z.optional(z.boolean()),
    steps: z.optional(
      z.array(ServiceWorkflowStepDTOSchema).check(z.minLength(1, 'minimal satu langkah produksi')),
    ),
    inventoryUsage: z.optional(z.array(ServiceInventoryUsageDTOSchema)),
  })
  .check(
    z.refine((v) => Object.values(v).some((x) => x !== undefined), 'minimal satu field'),
    z.superRefine((value, ctx) => {
      validateUniqueWorkflowSteps(value.steps, ctx)
      validateUniqueInventoryUsages(value.inventoryUsage, ctx)
    }),
  )

export const CreateSimpleCatalogBodySchema = z.object({
  outletId: z.optional(z.nullable(z.uuid())),
  name: trimmedText(120),
  isActive: z._default(z.boolean(), true),
})

export const UpdateSimpleCatalogBodySchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    name: z.optional(trimmedText(120)),
    isActive: z.optional(z.boolean()),
  })
  .check(z.refine((v) => Object.values(v).some((x) => x !== undefined), 'minimal satu field'))

export const CreatePaymentMethodBodySchema = z.object({
  outletId: z.optional(z.nullable(z.uuid())),
  name: trimmedText(120),
  channel: PaymentMethodDTOSchema,
  accountNumber: optNullableText(80),
  accountHolder: optNullableText(120),
  isActive: z._default(z.boolean(), true),
})

export const UpdatePaymentMethodBodySchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    name: z.optional(trimmedText(120)),
    channel: z.optional(PaymentMethodDTOSchema),
    accountNumber: optNullableText(80),
    accountHolder: optNullableText(120),
    isActive: z.optional(z.boolean()),
  })
  .check(z.refine((v) => Object.values(v).some((x) => x !== undefined), 'minimal satu field'))

function isValidIsoDateTime(value: string): boolean {
  return !Number.isNaN(Date.parse(value))
}

const optionalIsoTimestamp = z.optional(
  z.nullable(
    z.string().check(z.refine(isValidIsoDateTime, 'format tanggal waktu ISO tidak valid')),
  ),
)

function validateVoucherBusinessRules(
  value: {
    discountType?: VoucherDiscountTypeDTO | undefined
    value?: number | undefined
    validFrom?: string | null | undefined
    validUntil?: string | null | undefined
  },
  ctx: z.core.$RefinementCtx,
) {
  if (value.discountType === 'percent' && value.value !== undefined && value.value > 100) {
    ctx.issues.push({
      code: 'custom',
      path: ['value'],
      message: 'diskon persentase maksimal 100',
      input: value.value,
    })
  }
  if (value.validFrom && value.validUntil) {
    const fromMs = Date.parse(value.validFrom)
    const untilMs = Date.parse(value.validUntil)
    if (!Number.isNaN(fromMs) && !Number.isNaN(untilMs) && untilMs < fromMs) {
      ctx.issues.push({
        code: 'custom',
        path: ['validUntil'],
        message: 'validUntil harus sama atau setelah validFrom',
        input: value.validUntil,
      })
    }
  }
}

export const CreateVoucherBodySchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    code: trimmedText(40),
    discountType: VoucherDiscountTypeSchema,
    value: nonNegInt(),
    minSubtotal: z._default(nonNegInt(), 0),
    maxDiscount: z.optional(z.nullable(nonNegInt())),
    usageLimit: z.optional(z.nullable(z.number().check(z.int(), z.minimum(1)))),
    validFrom: optionalIsoTimestamp,
    validUntil: optionalIsoTimestamp,
    isActive: z._default(z.boolean(), true),
  })
  .check(z.superRefine(validateVoucherBusinessRules))

export const UpdateVoucherBodySchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    code: z.optional(trimmedText(40)),
    discountType: z.optional(VoucherDiscountTypeSchema),
    value: z.optional(nonNegInt()),
    minSubtotal: z.optional(nonNegInt()),
    maxDiscount: z.optional(z.nullable(nonNegInt())),
    usageLimit: z.optional(z.nullable(z.number().check(z.int(), z.minimum(1)))),
    validFrom: optionalIsoTimestamp,
    validUntil: optionalIsoTimestamp,
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((v) => Object.values(v).some((x) => x !== undefined), 'minimal satu field'),
    z.superRefine(validateVoucherBusinessRules),
  )

export const ValidateVoucherBodySchema = z.object({
  code: trimmedText(40),
  subtotal: nonNegInt(),
  outletId: z.optional(z.nullable(z.uuid())),
})

export type CreateServiceInput = z.infer<typeof CreateServiceBodySchema>
export type UpdateServiceInput = z.infer<typeof UpdateServiceBodySchema>
export type CreateSimpleCatalogInput = z.infer<typeof CreateSimpleCatalogBodySchema>
export type UpdateSimpleCatalogInput = z.infer<typeof UpdateSimpleCatalogBodySchema>
export type CreatePaymentMethodInput = z.infer<typeof CreatePaymentMethodBodySchema>
export type UpdatePaymentMethodInput = z.infer<typeof UpdatePaymentMethodBodySchema>
export type CreateVoucherInput = z.infer<typeof CreateVoucherBodySchema>
export type UpdateVoucherInput = z.infer<typeof UpdateVoucherBodySchema>
export type ValidateVoucherInput = z.infer<typeof ValidateVoucherBodySchema> & {
  now?: Date | undefined
}

export type CatalogRepository = {
  listServices(organizationId: string, query: CatalogListQuery): Promise<Page<ServiceRecordDTO>>
  getService(organizationId: string, serviceId: string): Promise<ServiceRecordDTO | null>
  createService(
    organizationId: string,
    input: CreateServiceInput,
    actor?: AuditActor,
  ): Promise<ServiceRecordDTO>
  updateService(
    organizationId: string,
    serviceId: string,
    input: UpdateServiceInput,
    actor?: AuditActor,
  ): Promise<ServiceRecordDTO | null>
  deleteService(
    organizationId: string,
    serviceId: string,
    actor?: AuditActor,
  ): Promise<'deleted' | 'missing' | 'conflict'>

  listFragrances(organizationId: string, query: CatalogListQuery): Promise<Page<FragranceRecordDTO>>
  getFragrance(organizationId: string, fragranceId: string): Promise<FragranceRecordDTO | null>
  createFragrance(
    organizationId: string,
    input: CreateSimpleCatalogInput,
    actor?: AuditActor,
  ): Promise<FragranceRecordDTO>
  updateFragrance(
    organizationId: string,
    fragranceId: string,
    input: UpdateSimpleCatalogInput,
    actor?: AuditActor,
  ): Promise<FragranceRecordDTO | null>
  deleteFragrance(
    organizationId: string,
    fragranceId: string,
    actor?: AuditActor,
  ): Promise<'deleted' | 'missing' | 'conflict'>

  listMasterItems(
    organizationId: string,
    query: CatalogListQuery,
  ): Promise<Page<MasterItemRecordDTO>>
  getMasterItem(organizationId: string, masterItemId: string): Promise<MasterItemRecordDTO | null>
  createMasterItem(
    organizationId: string,
    input: CreateSimpleCatalogInput,
    actor?: AuditActor,
  ): Promise<MasterItemRecordDTO>
  updateMasterItem(
    organizationId: string,
    masterItemId: string,
    input: UpdateSimpleCatalogInput,
    actor?: AuditActor,
  ): Promise<MasterItemRecordDTO | null>
  deleteMasterItem(
    organizationId: string,
    masterItemId: string,
    actor?: AuditActor,
  ): Promise<'deleted' | 'missing' | 'conflict'>

  listPaymentMethods(
    organizationId: string,
    query: CatalogListQuery,
  ): Promise<Page<PaymentMethodRecordDTO>>
  getPaymentMethod(
    organizationId: string,
    paymentMethodId: string,
  ): Promise<PaymentMethodRecordDTO | null>
  createPaymentMethod(
    organizationId: string,
    input: CreatePaymentMethodInput,
    actor?: AuditActor,
  ): Promise<PaymentMethodRecordDTO>
  updatePaymentMethod(
    organizationId: string,
    paymentMethodId: string,
    input: UpdatePaymentMethodInput,
    actor?: AuditActor,
  ): Promise<PaymentMethodRecordDTO | null>
  deletePaymentMethod(
    organizationId: string,
    paymentMethodId: string,
    actor?: AuditActor,
  ): Promise<'deleted' | 'missing' | 'conflict'>

  listVouchers(organizationId: string, query: CatalogListQuery): Promise<Page<VoucherRecordDTO>>
  getVoucher(organizationId: string, voucherId: string): Promise<VoucherRecordDTO | null>
  createVoucher(
    organizationId: string,
    input: CreateVoucherInput,
    actor?: AuditActor,
  ): Promise<VoucherRecordDTO>
  updateVoucher(
    organizationId: string,
    voucherId: string,
    input: UpdateVoucherInput,
    actor?: AuditActor,
  ): Promise<VoucherRecordDTO | null>
  deleteVoucher(
    organizationId: string,
    voucherId: string,
    actor?: AuditActor,
  ): Promise<'deleted' | 'missing' | 'conflict'>
  validateVoucher(
    organizationId: string,
    input: ValidateVoucherInput,
  ): Promise<VoucherValidationResultDTO>
}

export function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

export function normalizeWorkflowSteps(
  steps: readonly ServiceWorkflowStepDTO[],
): ServiceWorkflowStepJson[] {
  const seen = new Set<string>()
  const normalized: ServiceWorkflowStepJson[] = []
  for (const step of steps) {
    if (!VALID_STEP_KEYS.has(step.stepKey)) {
      throw new Error(`Langkah produksi tidak dikenal: ${step.stepKey}`)
    }
    if (seen.has(step.stepKey)) {
      throw new Error(`Langkah produksi duplikat: ${step.stepKey}`)
    }
    seen.add(step.stepKey)
    normalized.push({
      stepKey: step.stepKey,
      sortOrder: step.sortOrder,
      isRequired: step.isRequired ?? true,
    })
  }
  return normalized.sort((a, b) => a.sortOrder - b.sortOrder)
}

export function toServiceWorkflowSteps(
  rawSteps: readonly ServiceWorkflowStepJson[] | null | undefined,
): ServiceWorkflowStepDTO[] {
  if (!Array.isArray(rawSteps)) return []
  const result: ServiceWorkflowStepDTO[] = []
  for (const item of rawSteps) {
    const parsedKey = ProductionStepKeyDTOSchema.safeParse(item?.stepKey)
    if (!parsedKey.success) continue
    result.push({
      stepKey: parsedKey.data as ProductionStepKeyDTO,
      sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : 0,
      isRequired: typeof item.isRequired === 'boolean' ? item.isRequired : true,
    })
  }
  return result.sort((a, b) => a.sortOrder - b.sortOrder)
}

export function toServiceDTO(
  row: ServiceRowDTO,
  usages: readonly ServiceInventoryUsageRowDTO[],
): ServiceRecordDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    name: row.name,
    description: row.description,
    unit: row.unit,
    price: row.price,
    estimatedHours: row.estimatedHours,
    isActive: row.isActive,
    steps: toServiceWorkflowSteps(row.workflowSteps),
    inventoryUsage: usages.map((usage) => ({
      inventoryItemId: usage.inventoryItemId,
      quantityPerUnit: Number(usage.qtyPerServiceUnit),
    })),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

export function toFragranceDTO(row: FragranceRowDTO): FragranceRecordDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    name: row.name,
    isActive: row.isActive,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

export function toMasterItemDTO(row: MasterItemRowDTO): MasterItemRecordDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    name: row.name,
    isActive: row.isActive,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

export function toPaymentMethodDTO(row: PaymentMethodRowDTO): PaymentMethodRecordDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    name: row.name,
    channel: (PAYMENT_METHOD_LIST as readonly string[]).includes(row.channel)
      ? row.channel
      : 'cash',
    accountNumber: row.accountNumber,
    accountHolder: row.accountHolder,
    isActive: row.isActive,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

export function toVoucherDTO(row: VoucherRowDTO): VoucherRecordDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    code: row.code,
    discountType: row.discountType === 'percent' ? 'percent' : 'fixed',
    value: row.value,
    minSubtotal: row.minSubtotal,
    maxDiscount: row.maxDiscount,
    usageLimit: row.usageLimit,
    usedCount: row.usedCount,
    validFrom: row.validFrom ? toIsoString(row.validFrom) : null,
    validUntil: row.validUntil ? toIsoString(row.validUntil) : null,
    isActive: row.isActive,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

/** Ensures a non-null outletId belongs to the given organization. */
export async function assertOutletInOrganization({
  executor,
  organizationId,
  outletId,
}: {
  executor: DbExecutor
  organizationId: string
  outletId: string | null | undefined
}): Promise<void> {
  if (!outletId) return
  const found = await executor.query.outlets.findFirst({
    where: and(eq(outlets.id, outletId), eq(outlets.organizationId, organizationId)),
    columns: { id: true },
  })
  if (!found) {
    throw new RepositoryError('not_found', 'Outlet tidak ditemukan')
  }
}

/** Builds an outlet filter condition (includes org-wide NULL rows by default). */
export function buildOutletScopeCondition(
  outletColumn: AnyPgColumn,
  outletId: string | undefined,
  includeOrgWide = true,
): SQL | undefined {
  if (!outletId) return undefined
  if (includeOrgWide) {
    return or(eq(outletColumn, outletId), isNull(outletColumn))
  }
  return eq(outletColumn, outletId)
}

/** Writes a catalog/inventory audit log using the shared writeAuditLog helper. */
export async function writeDomainAuditLog({
  executor,
  organizationId,
  actor,
  action,
  entityType,
  entityId,
  beforeData,
  afterData,
  metadata,
}: {
  executor: DbExecutor
  organizationId: string
  actor?: AuditActor | undefined
  action: 'create' | 'update' | 'delete'
  entityType: string
  entityId: string
  beforeData?: Record<string, unknown> | null | undefined
  afterData?: Record<string, unknown> | null | undefined
  metadata?: Record<string, unknown> | null | undefined
}): Promise<void> {
  await writeAuditLog({
    executor,
    organizationId,
    actor,
    action,
    entityType: entityType as AuditEntityTypeDTO,
    entityId,
    beforeData,
    afterData,
    metadata,
  })
}
