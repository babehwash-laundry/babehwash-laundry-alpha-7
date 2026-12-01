import {
  InventoryMovementTypeDTOSchema,
  type InventoryItemDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { z } from 'zod/v4-mini'
import type { InventoryItemRowDTO, InventoryMovementRowDTO } from '../../db/schema'
import type { AuditActor, DeleteResult, Page } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { toIsoString } from '../catalog/catalogTypes'

export const INVENTORY_MOVEMENT_TYPE_ALL_LIST = [
  'in',
  'out',
  'auto_deduct',
  'restore',
  'adjustment',
] as const
export type InventoryMovementTypeAllDTO = (typeof INVENTORY_MOVEMENT_TYPE_ALL_LIST)[number]
export const InventoryMovementTypeAllSchema = z.enum(INVENTORY_MOVEMENT_TYPE_ALL_LIST)

export type InventoryItemRecordDTO = InventoryItemDTO & {
  organizationId: string
  isActive: boolean
  isLowStock: boolean
  createdAt: string
  updatedAt: string
}

export type InventoryMovementRecordDTO = {
  id: string
  organizationId: string
  outletId: string
  inventoryItemId: string
  inventoryItemName: string | null
  unit: string | null
  type: InventoryMovementTypeAllDTO
  quantity: number
  balanceAfter: number
  orderId: string | null
  note: string | null
  actorUserId: string | null
  actorName: string | null
  createdAt: string
}

export type InventoryAdjustResultDTO = {
  item: InventoryItemRecordDTO
  movement: InventoryMovementRecordDTO
}

export type InventoryListQuery = {
  limit?: number | undefined
  offset?: number | undefined
  search?: string | undefined
  outletId?: string | undefined
  isActive?: boolean | undefined
  lowStockOnly?: boolean | undefined
}

export type InventoryMovementsQuery = {
  limit?: number | undefined
  offset?: number | undefined
  search?: string | undefined
  outletId?: string | undefined
  inventoryItemId?: string | undefined
  type?: InventoryMovementTypeAllDTO | undefined
}

const trimmedText = (max = 255) => z.string().check(z.trim(), z.minLength(1), z.maxLength(max))
const finiteNumber = () =>
  z.number().check(z.refine((v) => Number.isFinite(v), 'angka tidak valid'))
const nonNegQty = () =>
  z.number().check(
    z.refine((v) => Number.isFinite(v), 'angka tidak valid'),
    z.minimum(0),
  )
const booleanQueryParam = z.optional(
  z.pipe(
    z.enum(['true', 'false']),
    z.transform((val) => val === 'true'),
  ),
)

export const InventoryListParamsSchema = z.object({
  limit: z.optional(z.coerce.number().check(z.int(), z.minimum(1), z.maximum(100))),
  offset: z.optional(z.coerce.number().check(z.int(), z.minimum(0))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  outletId: z.optional(z.uuid()),
  isActive: booleanQueryParam,
  lowStockOnly: booleanQueryParam,
})

export const InventoryMovementsParamsSchema = z.object({
  limit: z.optional(z.coerce.number().check(z.int(), z.minimum(1), z.maximum(100))),
  offset: z.optional(z.coerce.number().check(z.int(), z.minimum(0))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  outletId: z.optional(z.uuid()),
  inventoryItemId: z.optional(z.uuid()),
  type: z.optional(InventoryMovementTypeAllSchema),
})

export const CreateInventoryItemBodySchema = z.object({
  outletId: z.optional(z.uuid()),
  name: trimmedText(120),
  unit: z._default(trimmedText(20), 'ml'),
  stock: z._default(nonNegQty(), 0),
  minStock: z._default(nonNegQty(), 0),
  isActive: z._default(z.boolean(), true),
})

export const UpdateInventoryItemBodySchema = z
  .object({
    outletId: z.optional(z.uuid()),
    name: z.optional(trimmedText(120)),
    unit: z.optional(trimmedText(20)),
    minStock: z.optional(nonNegQty()),
    isActive: z.optional(z.boolean()),
  })
  .check(z.refine((v) => Object.values(v).some((x) => x !== undefined), 'minimal satu field'))

export const AdjustInventoryStockBodySchema = z
  .object({
    type: InventoryMovementTypeDTOSchema,
    quantity: z.optional(finiteNumber()),
    targetStock: z.optional(nonNegQty()),
    note: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  })
  .check(
    z.superRefine((value, ctx) => {
      if (value.type === 'in' || value.type === 'out') {
        if (value.quantity === undefined || value.quantity <= 0) {
          ctx.issues.push({
            code: 'custom',
            path: ['quantity'],
            message: 'jumlah stok harus lebih dari 0',
            input: value.quantity,
          })
        }
        return
      }

      if (value.targetStock === undefined && value.quantity === undefined) {
        ctx.issues.push({
          code: 'custom',
          path: ['quantity'],
          message: 'quantity atau targetStock wajib diisi untuk adjustment',
          input: value.quantity,
        })
      }
      if (value.targetStock === undefined && value.quantity === 0) {
        ctx.issues.push({
          code: 'custom',
          path: ['quantity'],
          message: 'jumlah penyesuaian tidak boleh 0',
          input: value.quantity,
        })
      }
    }),
  )

export type CreateInventoryItemInput = z.infer<typeof CreateInventoryItemBodySchema> & {
  outletId: string
}
export type UpdateInventoryItemInput = z.infer<typeof UpdateInventoryItemBodySchema>
export type AdjustInventoryStockInput = z.infer<typeof AdjustInventoryStockBodySchema>

export type InventoryRepository = {
  listItems(
    organizationId: string,
    query: InventoryListQuery,
  ): Promise<Page<InventoryItemRecordDTO>>
  getItem(organizationId: string, inventoryItemId: string): Promise<InventoryItemRecordDTO | null>
  createItem(
    organizationId: string,
    input: CreateInventoryItemInput,
    actor?: AuditActor,
  ): Promise<InventoryItemRecordDTO>
  updateItem(
    organizationId: string,
    inventoryItemId: string,
    input: UpdateInventoryItemInput,
    actor?: AuditActor,
  ): Promise<InventoryItemRecordDTO | null>
  deleteItem(
    organizationId: string,
    inventoryItemId: string,
    actor?: AuditActor,
  ): Promise<DeleteResult>
  adjustStock(
    organizationId: string,
    inventoryItemId: string,
    input: AdjustInventoryStockInput,
    actor?: AuditActor,
  ): Promise<InventoryAdjustResultDTO | null>
  listMovements(
    organizationId: string,
    query: InventoryMovementsQuery,
  ): Promise<Page<InventoryMovementRecordDTO>>
}

export function roundQty3(value: number): number {
  return Math.round(value * 1000) / 1000
}

export function formatNumeric3(value: number): string {
  return roundQty3(value).toFixed(3)
}

export function parseNumeric3(raw: string | number): number {
  const num = typeof raw === 'number' ? raw : Number(raw)
  return Number.isFinite(num) ? roundQty3(num) : 0
}

export function toInventoryItemDTO(row: InventoryItemRowDTO): InventoryItemRecordDTO {
  const stock = parseNumeric3(row.stockQty)
  const minStock = parseNumeric3(row.minStockQty)
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    name: row.name,
    unit: row.unit,
    stock,
    minStock,
    isActive: row.isActive,
    isLowStock: stock <= minStock,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

export function toInventoryMovementDTO(
  row: InventoryMovementRowDTO,
  extra?: { inventoryItemName?: string | null; unit?: string | null; actorName?: string | null },
): InventoryMovementRecordDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    inventoryItemId: row.inventoryItemId,
    inventoryItemName: extra?.inventoryItemName ?? null,
    unit: extra?.unit ?? null,
    type: row.movementType,
    quantity: parseNumeric3(row.quantityDelta),
    balanceAfter: parseNumeric3(row.balanceAfter),
    orderId: row.orderId,
    note: row.note,
    actorUserId: row.actorUserId,
    actorName: extra?.actorName ?? null,
    createdAt: toIsoString(row.createdAt),
  }
}

/** Computes atomic quantity delta and new stock balance, rejecting negative resulting stock. */
export function computeStockAdjustment({
  currentStock,
  type,
  quantity,
  targetStock,
}: {
  currentStock: number
  type: 'in' | 'out' | 'adjustment'
  quantity?: number | undefined
  targetStock?: number | undefined
}): { delta: number; nextStock: number } {
  let delta: number
  if (type === 'in') {
    if (quantity === undefined || quantity <= 0) {
      throw new RepositoryError('conflict', 'Jumlah stok masuk harus lebih dari 0')
    }
    delta = roundQty3(quantity)
  } else if (type === 'out') {
    if (quantity === undefined || quantity <= 0) {
      throw new RepositoryError('conflict', 'Jumlah stok keluar harus lebih dari 0')
    }
    delta = roundQty3(-quantity)
  } else if (targetStock !== undefined) {
    delta = roundQty3(targetStock - currentStock)
  } else {
    if (quantity === undefined || quantity === 0) {
      throw new RepositoryError('conflict', 'Jumlah penyesuaian stok tidak valid')
    }
    delta = roundQty3(quantity)
  }

  const nextStock = roundQty3(currentStock + delta)
  if (nextStock < 0) {
    throw new RepositoryError('conflict', 'Stok inventori tidak mencukupi')
  }

  return { delta, nextStock }
}
