import { and, count, desc, eq, ilike, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { escapeLikePattern, totalOf } from '../../db/repository-helpers'
import { customers } from '../../db/schema'
import type { Page } from '../../db/types'
import { toCustomerRecord, type CustomerListParams, type CustomerRecord } from './types'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

/** Lists customers in an organization with server-side pagination, outlet filter, and search. */
export async function findCustomerList({
  db,
  organizationId,
  params = {},
}: {
  db: Database
  organizationId: string
  params?: CustomerListParams
}): Promise<Page<CustomerRecord>> {
  const limit = Math.min(Math.max(params.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT)
  const offset = Math.max(params.offset ?? 0, 0)

  const conditions: SQL[] = [eq(customers.organizationId, organizationId)]
  if (params.outletId) {
    conditions.push(eq(customers.outletId, params.outletId))
  }

  const trimmedSearch = params.search?.trim()
  if (trimmedSearch && trimmedSearch.length > 0) {
    const pattern = `%${escapeLikePattern(trimmedSearch)}%`
    const searchCondition = or(
      ilike(customers.fullName, pattern),
      ilike(customers.whatsappNumber, pattern),
      ilike(customers.email, pattern),
      ilike(customers.institution, pattern),
    )
    if (searchCondition) {
      conditions.push(searchCondition)
    }
  }

  const whereClause = and(...conditions)

  const [rows, totalRows] = await Promise.all([
    db
      .select()
      .from(customers)
      .where(whereClause)
      .orderBy(desc(customers.createdAt), desc(customers.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(customers).where(whereClause),
  ])

  return {
    items: rows.map(toCustomerRecord),
    limit,
    offset,
    total: totalOf(totalRows),
  }
}
