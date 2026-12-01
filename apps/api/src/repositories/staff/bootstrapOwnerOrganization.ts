import { eq } from 'drizzle-orm'
import type { StaffProfileDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import type { Database } from '../../db/client'
import { throwIfConflictConstraint, writeAuditLog } from '../../db/repository-helpers'
import { memberships, organizations, staffProfiles, users } from '../../db/schema'
import { insertOutlet } from '../outlets/createOutlet'
import type { OutletResponseDTO } from '../outlets/outletTypes'
import { staffSnapshot } from './staffTypes'

export type BootstrapOwnerResult = {
  organization: { id: string; name: string }
  outlet: OutletResponseDTO
  staff: StaffProfileDTO
}

/**
 * Creates organization + owner membership + initial outlet + owner staff profile in one
 * transaction for an already-authenticated user, and makes it their active organization.
 */
export async function bootstrapOwnerOrganization({
  db,
  user,
  organizationName,
  outlet,
}: {
  db: Database
  user: { id: string; email: string; fullName: string | null }
  organizationName: string
  outlet: {
    name: string
    code?: string | undefined
    address?: string | null
    phone?: string | null
  }
}): Promise<BootstrapOwnerResult> {
  const actor = { userId: user.id, email: user.email, fullName: user.fullName }
  try {
    return await db.transaction(async (tx) => {
      const orgRowList = await tx
        .insert(organizations)
        .values({ name: organizationName, updatedBy: user.id })
        .returning({ id: organizations.id, name: organizations.name })
      const organization = orgRowList[0]
      if (!organization) throw new Error('Organization insert returned no row')

      await tx.insert(memberships).values({
        organizationId: organization.id,
        userId: user.id,
        role: 'owner',
        createdBy: user.id,
      })
      await tx
        .update(users)
        .set({ activeOrganizationId: organization.id, updatedBy: user.id })
        .where(eq(users.id, user.id))

      await writeAuditLog({
        executor: tx,
        organizationId: organization.id,
        actor,
        action: 'create',
        entityType: 'organization',
        entityId: organization.id,
        afterData: { name: organization.name },
      })

      const createdOutlet = await insertOutlet({
        executor: tx,
        organizationId: organization.id,
        input: outlet,
        actor,
      })

      const staffRowList = await tx
        .insert(staffProfiles)
        .values({
          organizationId: organization.id,
          userId: user.id,
          outletId: createdOutlet.id,
          role: 'owner',
          createdBy: user.id,
          updatedBy: user.id,
        })
        .returning()
      const staffRow = staffRowList[0]
      if (!staffRow) throw new Error('Staff insert returned no row')
      const staff: StaffProfileDTO = {
        id: staffRow.id,
        userId: user.id,
        email: user.email,
        fullName: user.fullName ?? '',
        role: 'owner',
        outletId: createdOutlet.id,
        isActive: staffRow.isActive,
      }
      await writeAuditLog({
        executor: tx,
        organizationId: organization.id,
        actor,
        action: 'create',
        entityType: 'staff_profile' as never,
        entityId: staff.id,
        afterData: staffSnapshot(staff),
      })

      return { organization, outlet: createdOutlet, staff }
    })
  } catch (error) {
    return throwIfConflictConstraint({ error, message: 'Organisasi gagal dibuat' })
  }
}
