import type { StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import { and, asc, count, eq, ilike, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { escapeLikePattern, totalOf } from '../../db/repository-helpers'
import { staffProfiles, users } from '../../db/schema'
import type { StaffPageDTO } from './staffTypes'

/** Lists staff profiles, paginated and filterable by outlet, role and name/email search. */
export async function findStaffList({
  db,
  organizationId,
  outletId,
  role,
  search,
  limit,
  offset,
}: {
  db: Database
  organizationId: string
  outletId?: string | undefined
  role?: StaffRoleDTO | undefined
  search?: string | undefined
  limit: number
  offset: number
}): Promise<StaffPageDTO> {
  const conditionList: SQL[] = [eq(staffProfiles.organizationId, organizationId)]
  if (outletId) conditionList.push(eq(staffProfiles.outletId, outletId))
  if (role) conditionList.push(eq(staffProfiles.role, role))
  const term = search?.trim()
  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`
    const searchCondition = or(ilike(users.fullName, pattern), ilike(users.email, pattern))
    if (searchCondition) conditionList.push(searchCondition)
  }
  const where = and(...conditionList)

  const [rowList, totalRowList] = await Promise.all([
    db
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
      .where(where)
      .orderBy(asc(staffProfiles.createdAt), asc(staffProfiles.id))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(staffProfiles)
      .innerJoin(users, eq(users.id, staffProfiles.userId))
      .where(where),
  ])

  return {
    items: rowList.map((row) => ({ ...row, fullName: row.fullName ?? '' })),
    limit,
    offset,
    total: totalOf(totalRowList),
  }
}
