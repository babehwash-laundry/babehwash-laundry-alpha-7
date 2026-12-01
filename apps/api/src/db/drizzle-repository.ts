import { and, asc, eq, inArray, or } from 'drizzle-orm'
import { findAuditLogList } from '../repositories/audit-logs/findAuditLogList'
import { createMember } from '../repositories/members/createMember'
import { deleteMember } from '../repositories/members/deleteMember'
import { findMemberList } from '../repositories/members/findMemberList'
import { updateMember } from '../repositories/members/updateMember'
import { toOutletDTO } from '../repositories/outlets/outletTypes'
import { findMemberAvatarByUser } from '../repositories/users/findMemberAvatarByUser'
import { findUserAvatarById } from '../repositories/users/findUserAvatarById'
import { updateUserAvatarObjectKey } from '../repositories/users/updateUserAvatarObjectKey'
import { updateUserProfile } from '../repositories/users/updateUserProfile'
import type { Database } from './client'
import { outlets, staffProfiles } from './schema'
import type {
  AppRepository,
  UserAccessibleOutletRecord,
  UserAccessibleOutletsQuery,
  UserStaffProfileRecord,
} from './types'

async function listUserStaffProfiles(
  db: Database,
  userId: string,
): Promise<UserStaffProfileRecord[]> {
  return db
    .select({
      id: staffProfiles.id,
      organizationId: staffProfiles.organizationId,
      userId: staffProfiles.userId,
      outletId: staffProfiles.outletId,
      role: staffProfiles.role,
      isActive: staffProfiles.isActive,
    })
    .from(staffProfiles)
    .where(and(eq(staffProfiles.userId, userId), eq(staffProfiles.isActive, true)))
    .orderBy(asc(staffProfiles.createdAt), asc(staffProfiles.id))
}

async function findStaffProfileForOrganization(
  db: Database,
  organizationId: string,
  userId: string,
): Promise<UserStaffProfileRecord | null> {
  const rows = await db
    .select({
      id: staffProfiles.id,
      organizationId: staffProfiles.organizationId,
      userId: staffProfiles.userId,
      outletId: staffProfiles.outletId,
      role: staffProfiles.role,
      isActive: staffProfiles.isActive,
    })
    .from(staffProfiles)
    .where(and(eq(staffProfiles.organizationId, organizationId), eq(staffProfiles.userId, userId)))
    .limit(1)

  return rows[0] ?? null
}

async function listUserAccessibleOutlets(
  db: Database,
  query: UserAccessibleOutletsQuery,
): Promise<UserAccessibleOutletRecord[]> {
  const { ownerOrganizationIds, assignedOutletIds } = query
  if (ownerOrganizationIds.length === 0 && assignedOutletIds.length === 0) {
    return []
  }

  const whereClause =
    ownerOrganizationIds.length > 0 && assignedOutletIds.length > 0
      ? or(
          inArray(outlets.organizationId, ownerOrganizationIds),
          inArray(outlets.id, assignedOutletIds),
        )
      : ownerOrganizationIds.length > 0
        ? inArray(outlets.organizationId, ownerOrganizationIds)
        : inArray(outlets.id, assignedOutletIds)

  const rows = await db
    .select()
    .from(outlets)
    .where(whereClause)
    .orderBy(asc(outlets.createdAt), asc(outlets.id))

  return rows.map((row) => ({
    ...toOutletDTO(row),
    organizationId: row.organizationId,
  }))
}

export function createDrizzleRepository(db: Database): AppRepository {
  return {
    getUserAvatar: (userId) => findUserAvatarById({ db, userId }),
    getOrganizationMemberAvatar: (organizationId, userId) =>
      findMemberAvatarByUser({ db, organizationId, userId }),
    updateUserProfile: (userId, input, actor) => updateUserProfile({ db, userId, input, actor }),
    setUserAvatarObjectKey: (userId, objectKey, actor) =>
      updateUserAvatarObjectKey({ db, userId, objectKey, actor }),
    listMembers: (organizationId) => findMemberList({ db, organizationId }),
    createMember: (organizationId, input, actor) =>
      createMember({ db, organizationId, input, actor }),
    updateMember: (organizationId, memberId, input, actor) =>
      updateMember({ db, organizationId, memberId, input, actor }),
    deleteMember: (organizationId, memberId, actor) =>
      deleteMember({ db, organizationId, memberId, actor }),
    listAuditLogs: (organizationId, query) => findAuditLogList({ db, organizationId, query }),
    listUserStaffProfiles: (userId) => listUserStaffProfiles(db, userId),
    findStaffProfileForOrganization: (organizationId, userId) =>
      findStaffProfileForOrganization(db, organizationId, userId),
    listUserAccessibleOutlets: (query) => listUserAccessibleOutlets(db, query),
  }
}
