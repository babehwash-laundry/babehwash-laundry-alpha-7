import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  blank,
  resolveAuditActor,
  throwIfConflictConstraint,
} from '../../db/repository-helpers'
import { auditLogs, customers, outlets } from '../../db/schema'
import { sanitizeAuditRecord, type AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import {
  customerAuditSnapshot,
  toCustomerRecord,
  type CustomerRecord,
  type UpdateCustomerInput,
} from './types'

/** Updates a customer in an organization with partial patch semantics and audit logging. */
export async function updateCustomer({
  db,
  organizationId,
  customerId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  customerId: string
  input: UpdateCustomerInput
  actor?: AuditActor | undefined
}): Promise<CustomerRecord | null> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const existing = await tx.query.customers.findFirst({
      where: and(eq(customers.id, customerId), eq(customers.organizationId, organizationId)),
    })
    if (!existing) return null

    if (input.outletId !== undefined && input.outletId !== null) {
      const outlet = await tx.query.outlets.findFirst({
        where: and(eq(outlets.id, input.outletId), eq(outlets.organizationId, organizationId)),
        columns: { id: true },
      })
      if (!outlet) {
        throw new RepositoryError('not_found', 'Outlet tidak ditemukan')
      }
    }

    const patch: Partial<typeof customers.$inferInsert> = {
      updatedBy: actorUserId,
      updatedAt: new Date(),
    }

    if (input.outletId !== undefined) patch.outletId = blank(input.outletId)
    if (input.fullName !== undefined) patch.fullName = input.fullName.trim()
    if (input.whatsappNumber !== undefined) patch.whatsappNumber = input.whatsappNumber.trim()
    if (input.gender !== undefined) patch.gender = blank(input.gender)
    if (input.address !== undefined) patch.address = blank(input.address)
    if (input.salutation !== undefined) patch.salutation = blank(input.salutation)
    if (input.birthDayMonth !== undefined) patch.birthDayMonth = blank(input.birthDayMonth)
    if (input.institution !== undefined) patch.institution = blank(input.institution)
    if (input.email !== undefined) {
      patch.email = input.email ? input.email.trim().toLowerCase() : null
    }
    if (input.religion !== undefined) patch.religion = blank(input.religion)
    if (input.notes !== undefined) patch.notes = blank(input.notes)

    try {
      const updatedRows = await tx
        .update(customers)
        .set(patch)
        .where(and(eq(customers.id, customerId), eq(customers.organizationId, organizationId)))
        .returning()

      const updatedRow = updatedRows[0]
      if (!updatedRow) return null

      const beforeRecord = toCustomerRecord(existing)
      const afterRecord = toCustomerRecord(updatedRow)
      const resolvedActor = await resolveAuditActor({ executor: tx, actor })
      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId: resolvedActor.userId,
        actorEmail: resolvedActor.email,
        actorFullName: resolvedActor.fullName,
        action: 'update',
        entityType: 'customer',
        entityId: afterRecord.id,
        beforeData: sanitizeAuditRecord(customerAuditSnapshot(beforeRecord)),
        afterData: sanitizeAuditRecord(customerAuditSnapshot(afterRecord)),
      })

      return afterRecord
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Pelanggan gagal diperbarui' })
    }
  })
}
