import { pageSchema } from '@babehwash-laundry-alpha-7/shared/contracts'
import { z, type ZodMiniType } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'
import { outletHeaders } from '@/stores/outlet'

export type LaundryQuery = Record<string, string | number | boolean | null | undefined>

export type LaundryListQuery = LaundryQuery & {
  limit?: number
  offset?: number
  search?: string
  outletId?: string | null
}

export type LaundryCallInput<TSchema extends ZodMiniType> = {
  path: string
  schema: TSchema
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: LaundryQuery
  organizationId?: string | null
  /** Skip the owner-selected `X-Outlet-Id` header. */
  skipOutletHeader?: boolean
}

export function buildQueryString(query: LaundryQuery = {}): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    params.set(key, String(value))
  }
  const text = params.toString()
  return text.length > 0 ? `?${text}` : ''
}

export const emptyResponseDTOSchema = z.optional(z.nullable(z.unknown()))

export const looseRecordDTOSchema = z.record(z.string(), z.unknown())

export function pageOf<T extends ZodMiniType>(entrySchema: T) {
  return pageSchema(entrySchema)
}

/** Calls `/organizations/:organizationId/<path>` with outlet header + schema validation. */
export async function laundryCall<TSchema extends ZodMiniType>({
  path,
  schema,
  method = 'GET',
  body,
  query,
  organizationId,
  skipOutletHeader,
}: LaundryCallInput<TSchema>): Promise<z.infer<TSchema>> {
  const endpoint = resolveOrganizationEndpoint({ path, organizationId })
  return await apiCall({
    url: `${endpoint}${buildQueryString(query)}`,
    schema,
    init: {
      method,
      headers: skipOutletHeader ? undefined : outletHeaders(),
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  })
}
