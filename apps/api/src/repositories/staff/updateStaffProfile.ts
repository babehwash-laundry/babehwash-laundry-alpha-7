import type { StaffProfileDTO, StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
} from '../../db/repository-helpers'
import { memberships, outlets, staffProfiles, users } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { membershipRoleForStaff, staffSnapshot } from './staffTypes'

export type UpdateStaffInput = {
  fullName?: string | undefined
  role?: StaffRoleDTO | undefined
  outletId?: string | null | undefined
  isActive?: boolean | undefined
}

async function loadStaff(
  tx: Pick<Database, 'select'>,
  organizationId: string,
  staffId: string,
): Promise<StaffProfileDTO | null> {
  const rowList = await tx
    .select({
      id: staffProfiles.id,
      userId: staffProfiles.userId,
      email: users.email,
      fullName: users.fullName,
      role: staffProfiles.role,
      outletId: staffProfiles.outletId,
      isActive: staffProfiles.isActive,
    })
    .from(staffProfiles)
    .innerJoin(users, eq(users.id, staffProfiles.userId))
    .where(and(eq(staffProfiles.id, staffId), eq(staffProfiles.organizationId, organizationId)))
    .limit(1)
  const row = rowList[0]
  return row ? { ...row, fullName: row.fullName ?? '' } : null
}

export async function updateStaffProfile({
  db,
  organizationId,
  staffId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  staffId: string
  input: UpdateStaffInput
  actor?: AuditActor | undefined
}): Promise<StaffProfileDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  try {
    return await db.transaction(async (tx) => {
      const before = await loadStaff(tx, organizationId, staffId)
      if (!before) return null

      if (input.outletId) {
        const outlet = await tx.query.outlets.findFirst({
          where: and(eq(outlets.id, input.outletId), eq(outlets.organizationId, organizationId)),
          columns: { id: true },
        })
        if (!outlet) throw new RepositoryError('not_found', 'Outlet tidak ditemukan')
      }

      const patch: Partial<typeof staffProfiles.$inferInsert> = { updatedBy: actorUserId }
      if (input.role !== undefined) patch.role = input.role
      if (input.outletId !== undefined) patch.outletId = input.outletId
      if (input.isActive !== undefined) patch.isActive = input.isActive
      await tx
        .update(staffProfiles)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(staffProfiles.id, staffId), eq(staffProfiles.organizationId, organizationId)))

      if (input.fullName !== undefined) {
        await tx
          .update(users)
          .set({ fullName: input.fullName, updatedBy: actorUserId, updatedAt: new Date() })
          .where(eq(users.id, before.userId))
      }
      if (input.role !== undefined && input.role !== before.role) {
        await tx
          .update(memberships)
          .set({ role: membershipRoleForStaff(input.role), updatedBy: actorUserId })
          .where(
            and(
              eq(memberships.organizationId, organizationId),
              eq(memberships.userId, before.userId),
            ),
          )
      }

      const after = await loadStaff(tx, organizationId, staffId)
      if (!after) return null
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'staff_profile' as never,
        entityId: staffId,
        beforeData: staffSnapshot(before),
        afterData: staffSnapshot(after),
      })
      return after
    })
  } catch (error) {
    if (error instanceof RepositoryError) throw error
    return throwIfConflictConstraint({ error, message: 'Staf gagal diperbarui' })
  }
}
