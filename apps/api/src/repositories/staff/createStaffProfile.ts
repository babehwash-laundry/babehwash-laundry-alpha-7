import type { CreateStaffBodyDTO, StaffProfileDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
} from '../../db/repository-helpers'
import { outlets, staffProfiles } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { createMember } from '../members/createMember'
import { membershipRoleForStaff, staffSnapshot } from './staffTypes'

/**
 * Creates an auth user + membership (via `createMember`) and a staff profile atomically.
 * The nested `createMember` transaction runs as a savepoint of the outer transaction.
 */
export async function createStaffProfile({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateStaffBodyDTO
  actor?: AuditActor | undefined
}): Promise<StaffProfileDTO> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    if (input.outletId) {
      const outlet = await tx.query.outlets.findFirst({
        where: and(eq(outlets.id, input.outletId), eq(outlets.organizationId, organizationId)),
        columns: { id: true },
      })
      if (!outlet) throw new RepositoryError('not_found', 'Outlet tidak ditemukan')
    }

    const member = await createMember({
      db: tx as unknown as Database,
      organizationId,
      input: {
        fullName: input.fullName,
        email: input.email,
        password: input.password,
        role: membershipRoleForStaff(input.role),
      },
      actor,
    })

    try {
      const rowList = await tx
        .insert(staffProfiles)
        .values({
          organizationId,
          userId: member.userId,
          outletId: input.outletId ?? null,
          role: input.role,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = rowList[0]
      if (!row) throw new RepositoryError('conflict', 'Staf gagal disimpan')

      const created: StaffProfileDTO = {
        id: row.id,
        userId: row.userId,
        email: member.email,
        fullName: member.fullName ?? '',
        role: row.role,
        outletId: row.outletId,
        isActive: row.isActive,
      }
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'staff_profile' as never,
        entityId: created.id,
        afterData: staffSnapshot(created),
      })
      return created
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Staf gagal disimpan' })
    }
  })
}
