import { and, asc, count, eq, ilike, inArray, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  deleteEntityWithAudit,
  escapeLikePattern,
  throwIfConflictConstraint,
  totalOf,
  type DbExecutor,
} from '../../db/repository-helpers'
import {
  inventoryItems,
  serviceInventoryUsages,
  services,
  type ServiceInventoryUsageRowDTO,
} from '../../db/schema'
import type { AuditActor, DeleteResult, Page } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import {
  assertOutletInOrganization,
  buildOutletScopeCondition,
  normalizeWorkflowSteps,
  toServiceDTO,
  writeDomainAuditLog,
  type CatalogListQuery,
  type CreateServiceInput,
  type ServiceRecordDTO,
  type UpdateServiceInput,
} from './catalogTypes'

function formatQty3(value: number): string {
  return (Math.round(value * 1000) / 1000).toFixed(3)
}

async function assertInventoryItemsExist({
  executor,
  organizationId,
  itemIds,
}: {
  executor: DbExecutor
  organizationId: string
  itemIds: readonly string[]
}): Promise<void> {
  if (itemIds.length === 0) return
  const uniqueIds = Array.from(new Set(itemIds))
  const foundRows = await executor
    .select({ id: inventoryItems.id })
    .from(inventoryItems)
    .where(
      and(eq(inventoryItems.organizationId, organizationId), inArray(inventoryItems.id, uniqueIds)),
    )
  if (foundRows.length !== uniqueIds.length) {
    throw new RepositoryError('not_found', 'Item inventori pada resep layanan tidak ditemukan')
  }
}

async function replaceServiceInventoryUsages({
  executor,
  organizationId,
  serviceId,
  usages,
}: {
  executor: DbExecutor
  organizationId: string
  serviceId: string
  usages: CreateServiceInput['inventoryUsage']
}): Promise<ServiceInventoryUsageRowDTO[]> {
  await executor
    .delete(serviceInventoryUsages)
    .where(
      and(
        eq(serviceInventoryUsages.organizationId, organizationId),
        eq(serviceInventoryUsages.serviceId, serviceId),
      ),
    )

  if (usages.length === 0) return []

  await assertInventoryItemsExist({
    executor,
    organizationId,
    itemIds: usages.map((usage) => usage.inventoryItemId),
  })

  return executor
    .insert(serviceInventoryUsages)
    .values(
      usages.map((usage) => ({
        organizationId,
        serviceId,
        inventoryItemId: usage.inventoryItemId,
        qtyPerServiceUnit: formatQty3(usage.quantityPerUnit),
      })),
    )
    .returning()
}

/** Lists services with server-side pagination, search, outlet scope, and inventory usage recipes. */
export async function findServiceList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: CatalogListQuery
}): Promise<Page<ServiceRecordDTO>> {
  const limit = query.limit ?? 20
  const offset = query.offset ?? 0

  const conditions: SQL[] = [eq(services.organizationId, organizationId)]
  const outletCond = buildOutletScopeCondition(
    services.outletId,
    query.outletId,
    query.includeOrgWide ?? true,
  )
  if (outletCond) conditions.push(outletCond)
  if (query.isActive !== undefined) conditions.push(eq(services.isActive, query.isActive))

  const term = query.search?.trim()
  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`
    const searchCond = or(ilike(services.name, pattern), ilike(services.description, pattern))
    if (searchCond) conditions.push(searchCond)
  }

  const where = and(...conditions)
  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(services)
      .where(where)
      .orderBy(asc(services.createdAt), asc(services.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(services).where(where),
  ])

  const serviceIds = rows.map((row) => row.id)
  const usageRows =
    serviceIds.length > 0
      ? await db
          .select()
          .from(serviceInventoryUsages)
          .where(
            and(
              eq(serviceInventoryUsages.organizationId, organizationId),
              inArray(serviceInventoryUsages.serviceId, serviceIds),
            ),
          )
      : []

  const usageMap = new Map<string, ServiceInventoryUsageRowDTO[]>()
  for (const usage of usageRows) {
    const existing = usageMap.get(usage.serviceId)
    if (existing) {
      existing.push(usage)
    } else {
      usageMap.set(usage.serviceId, [usage])
    }
  }

  return {
    items: rows.map((row) => toServiceDTO(row, usageMap.get(row.id) ?? [])),
    limit,
    offset,
    total: totalOf(countRows),
  }
}

/** Finds a single service and its inventory usage recipe within an organization. */
export async function findServiceById({
  db,
  organizationId,
  serviceId,
}: {
  db: Database
  organizationId: string
  serviceId: string
}): Promise<ServiceRecordDTO | null> {
  const row = await db.query.services.findFirst({
    where: and(eq(services.organizationId, organizationId), eq(services.id, serviceId)),
  })
  if (!row) return null

  const usages = await db
    .select()
    .from(serviceInventoryUsages)
    .where(
      and(
        eq(serviceInventoryUsages.organizationId, organizationId),
        eq(serviceInventoryUsages.serviceId, serviceId),
      ),
    )

  return toServiceDTO(row, usages)
}

/** Creates a service with normalized workflow steps and optional inventory usage recipes. */
export async function createService({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateServiceInput
  actor?: AuditActor | undefined
}): Promise<ServiceRecordDTO> {
  const actorUserId = actorUserIdOf({ actor })
  const normalizedSteps = normalizeWorkflowSteps(input.steps)

  return db.transaction(async (tx) => {
    await assertOutletInOrganization({
      executor: tx,
      organizationId,
      outletId: input.outletId,
    })

    try {
      const inserted = await tx
        .insert(services)
        .values({
          organizationId,
          outletId: input.outletId ?? null,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          unit: input.unit,
          price: input.price,
          estimatedHours: input.estimatedHours,
          workflowSteps: normalizedSteps,
          isActive: input.isActive,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()

      const row = inserted[0]
      if (!row) throw new Error('Service insert returned no row')

      const usages =
        input.inventoryUsage.length > 0
          ? await replaceServiceInventoryUsages({
              executor: tx,
              organizationId,
              serviceId: row.id,
              usages: input.inventoryUsage,
            })
          : []

      const dto = toServiceDTO(row, usages)
      await writeDomainAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'service',
        entityId: dto.id,
        afterData: dto,
      })

      return dto
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Layanan gagal disimpan' })
    }
  })
}

/** Updates a service, its workflow steps, and optionally replaces its inventory usage recipes. */
export async function updateService({
  db,
  organizationId,
  serviceId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  serviceId: string
  input: UpdateServiceInput
  actor?: AuditActor | undefined
}): Promise<ServiceRecordDTO | null> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const existing = await tx.query.services.findFirst({
      where: and(eq(services.organizationId, organizationId), eq(services.id, serviceId)),
    })
    if (!existing) return null

    if (input.outletId !== undefined) {
      await assertOutletInOrganization({
        executor: tx,
        organizationId,
        outletId: input.outletId,
      })
    }

    const existingUsages = await tx
      .select()
      .from(serviceInventoryUsages)
      .where(
        and(
          eq(serviceInventoryUsages.organizationId, organizationId),
          eq(serviceInventoryUsages.serviceId, serviceId),
        ),
      )

    const beforeDto = toServiceDTO(existing, existingUsages)

    const patch: Partial<typeof services.$inferInsert> = {
      updatedBy: actorUserId,
    }
    if (input.outletId !== undefined) patch.outletId = input.outletId
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.description !== undefined) patch.description = input.description?.trim() || null
    if (input.unit !== undefined) patch.unit = input.unit
    if (input.price !== undefined) patch.price = input.price
    if (input.estimatedHours !== undefined) patch.estimatedHours = input.estimatedHours
    if (input.isActive !== undefined) patch.isActive = input.isActive
    if (input.steps !== undefined) patch.workflowSteps = normalizeWorkflowSteps(input.steps)

    try {
      const updatedRows = await tx
        .update(services)
        .set(patch)
        .where(and(eq(services.organizationId, organizationId), eq(services.id, serviceId)))
        .returning()
      const updated = updatedRows[0]
      if (!updated) return null

      const nextUsages =
        input.inventoryUsage !== undefined
          ? await replaceServiceInventoryUsages({
              executor: tx,
              organizationId,
              serviceId,
              usages: input.inventoryUsage,
            })
          : existingUsages

      const afterDto = toServiceDTO(updated, nextUsages)
      await writeDomainAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'service',
        entityId: serviceId,
        beforeData: beforeDto,
        afterData: afterDto,
      })

      return afterDto
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Layanan gagal diperbarui' })
    }
  })
}

/** Deletes a service if not referenced by existing orders, recording an audit snapshot. */
export async function deleteService({
  db,
  organizationId,
  serviceId,
  actor,
}: {
  db: Database
  organizationId: string
  serviceId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  return deleteEntityWithAudit({
    db,
    organizationId,
    entityType: 'service' as never,
    entityId: serviceId,
    actor,
    selectBefore: async (tx) => {
      const row = await tx.query.services.findFirst({
        where: and(eq(services.organizationId, organizationId), eq(services.id, serviceId)),
      })
      if (!row) return null
      const usages = await tx
        .select()
        .from(serviceInventoryUsages)
        .where(
          and(
            eq(serviceInventoryUsages.organizationId, organizationId),
            eq(serviceInventoryUsages.serviceId, serviceId),
          ),
        )
      return toServiceDTO(row, usages)
    },
    deleteRow: async (tx) => {
      const deleted = await tx
        .delete(services)
        .where(and(eq(services.organizationId, organizationId), eq(services.id, serviceId)))
        .returning({ id: services.id })
      return deleted.length > 0
    },
    toSnapshot: (before) => before,
  })
}
