import {
  CreateStaffBodyDTOSchema,
  STAFF_ROLE_LIST,
  StaffRoleDTOSchema,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { Hono } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { invalidatePrincipalCache } from '../auth/jwt'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole, requirePrincipal } from '../middleware/auth'
import { bootstrapOwnerOrganization } from '../repositories/staff/bootstrapOwnerOrganization'
import { createStaffProfile } from '../repositories/staff/createStaffProfile'
import { findStaffList } from '../repositories/staff/findStaffList'
import { updateStaffProfile } from '../repositories/staff/updateStaffProfile'
import { actorFromContext } from './core'
import { PaginationQuerySchema, repositoryErrorResponse, requireDatabase } from './outlets'

export const UpdateStaffRouteBodySchema = z.object({
  fullName: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
  role: z.optional(StaffRoleDTOSchema),
  outletId: z.optional(z.nullable(z.uuid())),
  isActive: z.optional(z.boolean()),
})

export const RegisterOwnerBodySchema = z.object({
  organizationName: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  outletName: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  outletCode: z.optional(z.string().check(z.trim(), z.minLength(2), z.maxLength(12))),
  outletAddress: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  outletPhone: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(30)))),
})

/** Organization-scoped staff routes. Mount at `/organizations/:organizationId/staff`. */
export const staffRoutes = new Hono<ApiEnv>()

staffRoutes.use('*', async (c, next) => {
  const handler =
    c.req.method === 'GET'
      ? requireOrganizationRole(['owner', 'admin'])
      : requireOrganizationRole(['owner'])
  return handler(c, next)
})

staffRoutes.get('/', async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const query = PaginationQuerySchema.safeParse(c.req.query())
  if (!query.success) {
    return c.json(errorBody('validation_error', formatZodError(query.error)), 400)
  }
  const outletId = c.req.query('outletId')
  if (outletId !== undefined && !z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }
  const roleParam = c.req.query('role')
  const role = roleParam === undefined ? undefined : StaffRoleDTOSchema.safeParse(roleParam)
  if (role && !role.success) {
    return c.json(
      errorBody('validation_error', `role: harus salah satu dari ${STAFF_ROLE_LIST.join(', ')}`),
      400,
    )
  }
  const page = await findStaffList({
    db,
    organizationId: c.req.param('organizationId')!,
    outletId,
    role: role?.data,
    search: query.data.search,
    limit: query.data.limit ?? 20,
    offset: query.data.offset ?? 0,
  })
  return c.json(page)
})

staffRoutes.post('/', async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const parsed = CreateStaffBodyDTOSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const staff = await createStaffProfile({
      db,
      organizationId: c.req.param('organizationId')!,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    invalidatePrincipalCache(staff.userId)
    return c.json(staff, 201)
  } catch (err) {
    if (err instanceof RepositoryError) return repositoryErrorResponse(c, err)
    throw err
  }
})

staffRoutes.patch('/:staffId', async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const staffId = c.req.param('staffId')
  if (!z.uuid().safeParse(staffId).success) {
    return c.json(errorBody('validation_error', 'staffId: uuid tidak valid'), 400)
  }
  const parsed = UpdateStaffRouteBodySchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  if (!Object.values(parsed.data).some((value) => value !== undefined)) {
    return c.json(errorBody('validation_error', 'minimal satu field'), 400)
  }
  try {
    const staff = await updateStaffProfile({
      db,
      organizationId: c.req.param('organizationId')!,
      staffId,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    if (!staff) return c.json(errorBody('not_found', 'Staf tidak ditemukan'), 404)
    invalidatePrincipalCache(staff.userId)
    return c.json(staff)
  } catch (err) {
    if (err instanceof RepositoryError) return repositoryErrorResponse(c, err)
    throw err
  }
})

/**
 * Owner onboarding for an authenticated user without an organization yet.
 * Mount at the API root (e.g. `/staff`) -> `POST /staff/register-owner`; it is not org-scoped.
 */
export const registerOwnerRoutes = new Hono<ApiEnv>()

registerOwnerRoutes.post('/register-owner', requirePrincipal(), async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const principal = c.get('principal')!
  const parsed = RegisterOwnerBodySchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const result = await bootstrapOwnerOrganization({
      db,
      user: {
        id: principal.user.id,
        email: principal.user.email,
        fullName: principal.user.fullName,
      },
      organizationName: parsed.data.organizationName,
      outlet: {
        name: parsed.data.outletName,
        code: parsed.data.outletCode,
        address: parsed.data.outletAddress ?? null,
        phone: parsed.data.outletPhone ?? null,
      },
    })
    invalidatePrincipalCache(principal.user.id)
    return c.json(result, 201)
  } catch (err) {
    if (err instanceof RepositoryError) return repositoryErrorResponse(c, err)
    throw err
  }
})
