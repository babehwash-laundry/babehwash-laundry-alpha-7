import { and, asc, count, eq, ilike, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  deleteEntityWithAudit,
  escapeLikePattern,
  throwIfConflictConstraint,
  totalOf,
} from '../../db/repository-helpers'
import { fragrances, masterItems } from '../../db/schema'
import type { AuditActor, DeleteResult, Page } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import {
  assertOutletInOrganization,
  buildOutletScopeCondition,
  toIsoString,
  writeDomainAuditLog,
  type CatalogListQuery,
  type CreateSimpleCatalogInput,
  type UpdateSimpleCatalogInput,
} from './catalogTypes'

type SimpleCatalogTable = typeof fragrances | typeof masterItems

export type SimpleCatalogRecord = {
  id: string
  organizationId: string
  outletId: string | null
  name: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

function mapSimpleRow(row: {
  id: string
  organizationId: string
  outletId: string | null
  name: string
  isActive: boolean
  createdAt: Date | string
  updatedAt: Date | string
}): SimpleCatalogRecord {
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

/** Shared CRUD helpers for simple name/active catalog tables (`fragrances`, `master_items`). */
export function createSimpleCatalogOps(
  table: SimpleCatalogTable,
  entityType: string,
  errorLabel: string,
) {
  async function findList({
    db,
    organizationId,
    query,
  }: {
    db: Database
    organizationId: string
    query: CatalogListQuery
  }): Promise<Page<SimpleCatalogRecord>> {
    const limit = query.limit ?? 20
    const offset = query.offset ?? 0

    const conditions: SQL[] = [eq(table.organizationId, organizationId)]
    const outletCond = buildOutletScopeCondition(
      table.outletId,
      query.outletId,
      query.includeOrgWide ?? true,
    )
    if (outletCond) conditions.push(outletCond)
    if (query.isActive !== undefined) conditions.push(eq(table.isActive, query.isActive))

    const term = query.search?.trim()
    if (term) {
      conditions.push(ilike(table.name, `%${escapeLikePattern(term)}%`))
    }

    const where = and(...conditions)
    const [rows, countRows] = await Promise.all([
      db
        .select()
        .from(table)
        .where(where)
        .orderBy(asc(table.createdAt), asc(table.id))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(table).where(where),
    ])

    return {
      items: rows.map(mapSimpleRow),
      limit,
      offset,
      total: totalOf(countRows),
    }
  }

  async function findById({
    db,
    organizationId,
    id,
  }: {
    db: Database
    organizationId: string
    id: string
  }): Promise<SimpleCatalogRecord | null> {
    const rows = await db
      .select()
      .from(table)
      .where(and(eq(table.organizationId, organizationId), eq(table.id, id)))
      .limit(1)
    return rows[0] ? mapSimpleRow(rows[0]) : null
  }

  async function create({
    db,
    organizationId,
    input,
    actor,
  }: {
    db: Database
    organizationId: string
    input: CreateSimpleCatalogInput
    actor?: AuditActor | undefined
  }): Promise<SimpleCatalogRecord> {
    const actorUserId = actorUserIdOf({ actor })
    return db.transaction(async (tx) => {
      await assertOutletInOrganization({
        executor: tx,
        organizationId,
        outletId: input.outletId,
      })

      try {
        const inserted = await tx
          .insert(table)
          .values({
            organizationId,
            outletId: input.outletId ?? null,
            name: input.name.trim(),
            isActive: input.isActive,
            createdBy: actorUserId,
            updatedBy: actorUserId,
          })
          .returning()
        const row = inserted[0]
        if (!row) throw new Error(`${entityType} insert returned no row`)

        const dto = mapSimpleRow(row)
        await writeDomainAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'create',
          entityType,
          entityId: dto.id,
          afterData: dto,
        })
        return dto
      } catch (error) {
        if (error instanceof RepositoryError) throw error
        return throwIfConflictConstraint({ error, message: `${errorLabel} gagal disimpan` })
      }
    })
  }

  async function update({
    db,
    organizationId,
    id,
    input,
    actor,
  }: {
    db: Database
    organizationId: string
    id: string
    input: UpdateSimpleCatalogInput
    actor?: AuditActor | undefined
  }): Promise<SimpleCatalogRecord | null> {
    const actorUserId = actorUserIdOf({ actor })
    return db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(table)
        .where(and(eq(table.organizationId, organizationId), eq(table.id, id)))
        .limit(1)
      const existing = existingRows[0]
      if (!existing) return null

      if (input.outletId !== undefined) {
        await assertOutletInOrganization({
          executor: tx,
          organizationId,
          outletId: input.outletId,
        })
      }

      const patch: Partial<typeof table.$inferInsert> = {
        updatedBy: actorUserId,
      }
      if (input.outletId !== undefined) patch.outletId = input.outletId
      if (input.name !== undefined) patch.name = input.name.trim()
      if (input.isActive !== undefined) patch.isActive = input.isActive

      try {
        const updatedRows = await tx
          .update(table)
          .set(patch)
          .where(and(eq(table.organizationId, organizationId), eq(table.id, id)))
          .returning()
        const updated = updatedRows[0]
        if (!updated) return null

        const afterDto = mapSimpleRow(updated)
        await writeDomainAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType,
          entityId: id,
          beforeData: mapSimpleRow(existing),
          afterData: afterDto,
        })
        return afterDto
      } catch (error) {
        if (error instanceof RepositoryError) throw error
        return throwIfConflictConstraint({ error, message: `${errorLabel} gagal diperbarui` })
      }
    })
  }

  async function remove({
    db,
    organizationId,
    id,
    actor,
  }: {
    db: Database
    organizationId: string
    id: string
    actor?: AuditActor | undefined
  }): Promise<DeleteResult> {
    return deleteEntityWithAudit({
      db,
      organizationId,
      entityType: entityType as never,
      entityId: id,
      actor,
      selectBefore: async (tx) => {
        const rows = await tx
          .select()
          .from(table)
          .where(and(eq(table.organizationId, organizationId), eq(table.id, id)))
          .limit(1)
        return rows[0] ? mapSimpleRow(rows[0]) : null
      },
      deleteRow: async (tx) => {
        const deleted = await tx
          .delete(table)
          .where(and(eq(table.organizationId, organizationId), eq(table.id, id)))
          .returning({ id: table.id })
        return deleted.length > 0
      },
      toSnapshot: (before) => before,
    })
  }

  return { findList, findById, create, update, remove }
}
