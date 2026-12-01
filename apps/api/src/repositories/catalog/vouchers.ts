import { and, asc, count, eq, ilike, sql, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  deleteEntityWithAudit,
  escapeLikePattern,
  throwIfConflictConstraint,
  totalOf,
} from '../../db/repository-helpers'
import { vouchers, type VoucherRowDTO } from '../../db/schema'
import type { AuditActor, DeleteResult, Page } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import {
  assertOutletInOrganization,
  buildOutletScopeCondition,
  toVoucherDTO,
  writeDomainAuditLog,
  type CatalogListQuery,
  type CreateVoucherInput,
  type UpdateVoucherInput,
  type ValidateVoucherInput,
  type VoucherRecordDTO,
  type VoucherValidationFailureReason,
  type VoucherValidationResultDTO,
} from './catalogTypes'

export function normalizeVoucherCode(code: string): string {
  return code.trim().toUpperCase()
}

function parseOptionalDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  return new Date(value)
}

function invalidVoucherResult(
  subtotal: number,
  reason: VoucherValidationFailureReason,
  message: string,
  voucher: VoucherRecordDTO | null = null,
): VoucherValidationResultDTO {
  return {
    valid: false,
    reason,
    message,
    discountAmount: 0,
    finalSubtotal: subtotal,
    voucher,
  }
}

/** Pure evaluator for voucher eligibility and discount calculation against an order subtotal. */
export function evaluateVoucherRow({
  row,
  subtotal,
  outletId,
  now = new Date(),
}: {
  row: VoucherRowDTO | undefined | null
  subtotal: number
  outletId?: string | null | undefined
  now?: Date | undefined
}): VoucherValidationResultDTO {
  if (!row) {
    return invalidVoucherResult(subtotal, 'not_found', 'Kode voucher tidak ditemukan')
  }

  const dto = toVoucherDTO(row)

  if (!row.isActive) {
    return invalidVoucherResult(subtotal, 'inactive', 'Voucher tidak aktif', dto)
  }

  if (row.outletId && outletId && row.outletId !== outletId) {
    return invalidVoucherResult(
      subtotal,
      'outlet_mismatch',
      'Voucher tidak berlaku untuk outlet ini',
      dto,
    )
  }

  if (row.validFrom && now.getTime() < row.validFrom.getTime()) {
    return invalidVoucherResult(subtotal, 'not_started', 'Voucher belum berlaku', dto)
  }

  if (row.validUntil && now.getTime() > row.validUntil.getTime()) {
    return invalidVoucherResult(subtotal, 'expired', 'Voucher sudah kedaluwarsa', dto)
  }

  if (row.usageLimit !== null && row.usedCount >= row.usageLimit) {
    return invalidVoucherResult(subtotal, 'usage_limit_reached', 'Kuota voucher sudah habis', dto)
  }

  if (subtotal < row.minSubtotal) {
    return invalidVoucherResult(
      subtotal,
      'min_subtotal_not_met',
      `Minimal belanja untuk voucher ini adalah ${row.minSubtotal}`,
      dto,
    )
  }

  let rawDiscount =
    row.discountType === 'percent' ? Math.round((subtotal * row.value) / 100) : row.value

  if (row.maxDiscount !== null) {
    rawDiscount = Math.min(rawDiscount, row.maxDiscount)
  }

  const discountAmount = Math.max(0, Math.min(rawDiscount, subtotal))
  const finalSubtotal = Math.max(0, subtotal - discountAmount)

  return {
    valid: true,
    reason: null,
    message: 'Voucher valid',
    discountAmount,
    finalSubtotal,
    voucher: dto,
  }
}

/** Lists vouchers with server-side pagination, search by code, and outlet scope. */
export async function findVoucherList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: CatalogListQuery
}): Promise<Page<VoucherRecordDTO>> {
  const limit = query.limit ?? 20
  const offset = query.offset ?? 0

  const conditions: SQL[] = [eq(vouchers.organizationId, organizationId)]
  const outletCond = buildOutletScopeCondition(
    vouchers.outletId,
    query.outletId,
    query.includeOrgWide ?? true,
  )
  if (outletCond) conditions.push(outletCond)
  if (query.isActive !== undefined) conditions.push(eq(vouchers.isActive, query.isActive))

  const term = query.search?.trim()
  if (term) {
    conditions.push(ilike(vouchers.code, `%${escapeLikePattern(term)}%`))
  }

  const where = and(...conditions)
  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(vouchers)
      .where(where)
      .orderBy(asc(vouchers.createdAt), asc(vouchers.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(vouchers).where(where),
  ])

  return {
    items: rows.map(toVoucherDTO),
    limit,
    offset,
    total: totalOf(countRows),
  }
}

/** Finds a single voucher by ID within an organization. */
export async function findVoucherById({
  db,
  organizationId,
  voucherId,
}: {
  db: Database
  organizationId: string
  voucherId: string
}): Promise<VoucherRecordDTO | null> {
  const row = await db.query.vouchers.findFirst({
    where: and(eq(vouchers.organizationId, organizationId), eq(vouchers.id, voucherId)),
  })
  return row ? toVoucherDTO(row) : null
}

/** Creates a voucher with normalized uppercase code and audit log entry. */
export async function createVoucher({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateVoucherInput
  actor?: AuditActor | undefined
}): Promise<VoucherRecordDTO> {
  const actorUserId = actorUserIdOf({ actor })
  const code = normalizeVoucherCode(input.code)

  return db.transaction(async (tx) => {
    await assertOutletInOrganization({
      executor: tx,
      organizationId,
      outletId: input.outletId,
    })

    const duplicate = await tx.query.vouchers.findFirst({
      where: and(
        eq(vouchers.organizationId, organizationId),
        sql`upper(btrim(${vouchers.code})) = ${code}`,
      ),
      columns: { id: true },
    })
    if (duplicate) {
      throw new RepositoryError('conflict', 'Kode voucher sudah dipakai')
    }

    try {
      const inserted = await tx
        .insert(vouchers)
        .values({
          organizationId,
          outletId: input.outletId ?? null,
          code,
          discountType: input.discountType,
          value: input.value,
          minSubtotal: input.minSubtotal,
          maxDiscount: input.maxDiscount ?? null,
          usageLimit: input.usageLimit ?? null,
          validFrom: parseOptionalDate(input.validFrom) ?? null,
          validUntil: parseOptionalDate(input.validUntil) ?? null,
          isActive: input.isActive,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = inserted[0]
      if (!row) throw new Error('Voucher insert returned no row')

      const dto = toVoucherDTO(row)
      await writeDomainAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'voucher',
        entityId: dto.id,
        afterData: dto,
      })
      return dto
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Kode voucher sudah dipakai' })
    }
  })
}

/** Updates a voucher while enforcing merged percentage and date-range consistency. */
export async function updateVoucher({
  db,
  organizationId,
  voucherId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  voucherId: string
  input: UpdateVoucherInput
  actor?: AuditActor | undefined
}): Promise<VoucherRecordDTO | null> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const existing = await tx.query.vouchers.findFirst({
      where: and(eq(vouchers.organizationId, organizationId), eq(vouchers.id, voucherId)),
    })
    if (!existing) return null

    if (input.outletId !== undefined) {
      await assertOutletInOrganization({
        executor: tx,
        organizationId,
        outletId: input.outletId,
      })
    }

    const nextDiscountType = input.discountType ?? existing.discountType
    const nextValue = input.value ?? existing.value
    if (nextDiscountType === 'percent' && nextValue > 100) {
      throw new RepositoryError('conflict', 'Diskon persentase maksimal 100')
    }

    const nextValidFrom =
      input.validFrom !== undefined ? parseOptionalDate(input.validFrom) : existing.validFrom
    const nextValidUntil =
      input.validUntil !== undefined ? parseOptionalDate(input.validUntil) : existing.validUntil
    if (nextValidFrom && nextValidUntil && nextValidUntil.getTime() < nextValidFrom.getTime()) {
      throw new RepositoryError('conflict', 'validUntil harus sama atau setelah validFrom')
    }

    const patch: Partial<typeof vouchers.$inferInsert> = {
      updatedBy: actorUserId,
    }
    if (input.outletId !== undefined) patch.outletId = input.outletId
    if (input.code !== undefined) patch.code = normalizeVoucherCode(input.code)
    if (input.discountType !== undefined) patch.discountType = input.discountType
    if (input.value !== undefined) patch.value = input.value
    if (input.minSubtotal !== undefined) patch.minSubtotal = input.minSubtotal
    if (input.maxDiscount !== undefined) patch.maxDiscount = input.maxDiscount
    if (input.usageLimit !== undefined) patch.usageLimit = input.usageLimit
    if (input.validFrom !== undefined) patch.validFrom = nextValidFrom ?? null
    if (input.validUntil !== undefined) patch.validUntil = nextValidUntil ?? null
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedRows = await tx
        .update(vouchers)
        .set(patch)
        .where(and(eq(vouchers.organizationId, organizationId), eq(vouchers.id, voucherId)))
        .returning()
      const updated = updatedRows[0]
      if (!updated) return null

      const afterDto = toVoucherDTO(updated)
      await writeDomainAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'voucher',
        entityId: voucherId,
        beforeData: toVoucherDTO(existing),
        afterData: afterDto,
      })
      return afterDto
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Kode voucher sudah dipakai' })
    }
  })
}

/** Deletes a voucher if unused, recording an audit snapshot. */
export async function deleteVoucher({
  db,
  organizationId,
  voucherId,
  actor,
}: {
  db: Database
  organizationId: string
  voucherId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  return deleteEntityWithAudit({
    db,
    organizationId,
    entityType: 'voucher' as never,
    entityId: voucherId,
    actor,
    selectBefore: async (tx) => {
      const row = await tx.query.vouchers.findFirst({
        where: and(eq(vouchers.organizationId, organizationId), eq(vouchers.id, voucherId)),
      })
      return row ? toVoucherDTO(row) : null
    },
    deleteRow: async (tx) => {
      const deleted = await tx
        .delete(vouchers)
        .where(and(eq(vouchers.organizationId, organizationId), eq(vouchers.id, voucherId)))
        .returning({ id: vouchers.id })
      return deleted.length > 0
    },
    toSnapshot: (before) => before,
  })
}

/** Validates a voucher code for an organization/outlet and calculates the discount. */
export async function validateVoucher({
  db,
  organizationId,
  input,
}: {
  db: Database
  organizationId: string
  input: ValidateVoucherInput
}): Promise<VoucherValidationResultDTO> {
  const code = normalizeVoucherCode(input.code)
  const row = await db.query.vouchers.findFirst({
    where: and(
      eq(vouchers.organizationId, organizationId),
      sql`upper(btrim(${vouchers.code})) = ${code}`,
    ),
  })

  return evaluateVoucherRow({
    row,
    subtotal: input.subtotal,
    outletId: input.outletId,
    now: input.now,
  })
}
