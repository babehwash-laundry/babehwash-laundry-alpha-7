import { and, asc, count, eq, ilike, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  deleteEntityWithAudit,
  escapeLikePattern,
  throwIfConflictConstraint,
  totalOf,
} from '../../db/repository-helpers'
import { paymentMethods } from '../../db/schema'
import type { AuditActor, DeleteResult, Page } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import {
  assertOutletInOrganization,
  buildOutletScopeCondition,
  toPaymentMethodDTO,
  writeDomainAuditLog,
  type CatalogListQuery,
  type CreatePaymentMethodInput,
  type PaymentMethodRecordDTO,
  type UpdatePaymentMethodInput,
} from './catalogTypes'

/** Lists payment methods for an organization with pagination, search, and outlet filtering. */
export async function findPaymentMethodList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: CatalogListQuery
}): Promise<Page<PaymentMethodRecordDTO>> {
  const limit = query.limit ?? 20
  const offset = query.offset ?? 0

  const conditions: SQL[] = [eq(paymentMethods.organizationId, organizationId)]
  const outletCond = buildOutletScopeCondition(
    paymentMethods.outletId,
    query.outletId,
    query.includeOrgWide ?? true,
  )
  if (outletCond) conditions.push(outletCond)
  if (query.isActive !== undefined) conditions.push(eq(paymentMethods.isActive, query.isActive))

  const term = query.search?.trim()
  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`
    const searchCond = or(
      ilike(paymentMethods.name, pattern),
      ilike(paymentMethods.accountHolder, pattern),
      ilike(paymentMethods.accountNumber, pattern),
    )
    if (searchCond) conditions.push(searchCond)
  }

  const where = and(...conditions)
  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(paymentMethods)
      .where(where)
      .orderBy(asc(paymentMethods.createdAt), asc(paymentMethods.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(paymentMethods).where(where),
  ])

  return {
    items: rows.map(toPaymentMethodDTO),
    limit,
    offset,
    total: totalOf(countRows),
  }
}

/** Finds a single payment method by ID within an organization. */
export async function findPaymentMethodById({
  db,
  organizationId,
  paymentMethodId,
}: {
  db: Database
  organizationId: string
  paymentMethodId: string
}): Promise<PaymentMethodRecordDTO | null> {
  const row = await db.query.paymentMethods.findFirst({
    where: and(
      eq(paymentMethods.organizationId, organizationId),
      eq(paymentMethods.id, paymentMethodId),
    ),
  })
  return row ? toPaymentMethodDTO(row) : null
}

/** Creates a payment method with audit logging. */
export async function createPaymentMethod({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreatePaymentMethodInput
  actor?: AuditActor | undefined
}): Promise<PaymentMethodRecordDTO> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    await assertOutletInOrganization({
      executor: tx,
      organizationId,
      outletId: input.outletId,
    })

    try {
      const inserted = await tx
        .insert(paymentMethods)
        .values({
          organizationId,
          outletId: input.outletId ?? null,
          name: input.name.trim(),
          channel: input.channel,
          accountNumber: input.accountNumber?.trim() || null,
          accountHolder: input.accountHolder?.trim() || null,
          isActive: input.isActive,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = inserted[0]
      if (!row) throw new Error('PaymentMethod insert returned no row')

      const dto = toPaymentMethodDTO(row)
      await writeDomainAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'payment_method',
        entityId: dto.id,
        afterData: dto,
      })
      return dto
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Metode pembayaran gagal disimpan' })
    }
  })
}

/** Updates a payment method with audit logging. */
export async function updatePaymentMethod({
  db,
  organizationId,
  paymentMethodId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  paymentMethodId: string
  input: UpdatePaymentMethodInput
  actor?: AuditActor | undefined
}): Promise<PaymentMethodRecordDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const existing = await tx.query.paymentMethods.findFirst({
      where: and(
        eq(paymentMethods.organizationId, organizationId),
        eq(paymentMethods.id, paymentMethodId),
      ),
    })
    if (!existing) return null

    if (input.outletId !== undefined) {
      await assertOutletInOrganization({
        executor: tx,
        organizationId,
        outletId: input.outletId,
      })
    }

    const patch: Partial<typeof paymentMethods.$inferInsert> = {
      updatedBy: actorUserId,
    }
    if (input.outletId !== undefined) patch.outletId = input.outletId
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.channel !== undefined) patch.channel = input.channel
    if (input.accountNumber !== undefined) {
      patch.accountNumber = input.accountNumber?.trim() || null
    }
    if (input.accountHolder !== undefined) {
      patch.accountHolder = input.accountHolder?.trim() || null
    }
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedRows = await tx
        .update(paymentMethods)
        .set(patch)
        .where(
          and(
            eq(paymentMethods.organizationId, organizationId),
            eq(paymentMethods.id, paymentMethodId),
          ),
        )
        .returning()
      const updated = updatedRows[0]
      if (!updated) return null

      const afterDto = toPaymentMethodDTO(updated)
      await writeDomainAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'payment_method',
        entityId: paymentMethodId,
        beforeData: toPaymentMethodDTO(existing),
        afterData: afterDto,
      })
      return afterDto
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Metode pembayaran gagal diperbarui' })
    }
  })
}

/** Deletes a payment method with audit logging. */
export async function deletePaymentMethod({
  db,
  organizationId,
  paymentMethodId,
  actor,
}: {
  db: Database
  organizationId: string
  paymentMethodId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  return deleteEntityWithAudit({
    db,
    organizationId,
    entityType: 'payment_method' as never,
    entityId: paymentMethodId,
    actor,
    selectBefore: async (tx) => {
      const row = await tx.query.paymentMethods.findFirst({
        where: and(
          eq(paymentMethods.organizationId, organizationId),
          eq(paymentMethods.id, paymentMethodId),
        ),
      })
      return row ? toPaymentMethodDTO(row) : null
    },
    deleteRow: async (tx) => {
      const deleted = await tx
        .delete(paymentMethods)
        .where(
          and(
            eq(paymentMethods.organizationId, organizationId),
            eq(paymentMethods.id, paymentMethodId),
          ),
        )
        .returning({ id: paymentMethods.id })
      return deleted.length > 0
    },
    toSnapshot: (before) => before,
  })
}
