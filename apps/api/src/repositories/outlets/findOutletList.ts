import { and, asc, count, eq, ilike, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { escapeLikePattern, totalOf } from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import { toOutletDTO, type OutletPageDTO } from './outletTypes'

/** Lists outlets of an organization with server-side pagination and optional search. */
export async function findOutletList({
  db,
  organizationId,
  limit,
  offset,
  search,
  isActive,
}: {
  db: Database
  organizationId: string
  limit: number
  offset: number
  search?: string | undefined
  isActive?: boolean | undefined
}): Promise<OutletPageDTO> {
  const conditionList: SQL[] = [eq(outlets.organizationId, organizationId)]
  if (isActive !== undefined) conditionList.push(eq(outlets.isActive, isActive))
  const term = search?.trim()
  if (term) {
    const pattern = `%${escapeLikePattern(term)}%`
    const searchCondition = or(ilike(outlets.name, pattern), ilike(outlets.code, pattern))
    if (searchCondition) conditionList.push(searchCondition)
  }
  const where = and(...conditionList)

  const [rowList, totalRowList] = await Promise.all([
    db
      .select()
      .from(outlets)
      .where(where)
      .orderBy(asc(outlets.createdAt), asc(outlets.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(outlets).where(where),
  ])

  return { items: rowList.map(toOutletDTO), limit, offset, total: totalOf(totalRowList) }
}
