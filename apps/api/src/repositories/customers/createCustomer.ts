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
  type CreateCustomerInput,
  type CustomerRecord,
} from './types'

/** Creates a customer inside a transaction with outlet validation and audit logging. */
export async function createCustomer({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateCustomerInput
  actor?: AuditActor | undefined
}): Promise<CustomerRecord> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const outletId = blank(input.outletId)
    if (outletId) {
      const outlet = await tx.query.outlets.findFirst({
        where: and(eq(outlets.id, outletId), eq(outlets.organizationId, organizationId)),
        columns: { id: true },
      })
      if (!outlet) {
        throw new RepositoryError('not_found', 'Outlet tidak ditemukan')
      }
    }

    try {
      const inserted = await tx
        .insert(customers)
        .values({
          organizationId,
          outletId,
          fullName: input.fullName.trim(),
          whatsappNumber: input.whatsappNumber.trim(),
          gender: blank(input.gender),
          address: blank(input.address),
          salutation: blank(input.salutation),
          birthDayMonth: blank(input.birthDayMonth),
          institution: blank(input.institution),
          email: input.email ? input.email.trim().toLowerCase() : null,
          religion: blank(input.religion),
          notes: blank(input.notes),
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()

      const row = inserted[0]
      if (!row) {
        throw new RepositoryError('conflict', 'Pelanggan gagal disimpan')
      }

      const record = toCustomerRecord(row)
      const resolvedActor = await resolveAuditActor({ executor: tx, actor })
      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId: resolvedActor.userId,
        actorEmail: resolvedActor.email,
        actorFullName: resolvedActor.fullName,
        action: 'create',
        entityType: 'customer',
        entityId: record.id,
        afterData: sanitizeAuditRecord(customerAuditSnapshot(record)),
      })

      return record
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Pelanggan gagal disimpan' })
    }
  })
}
