import {
  BearerAuthorizationDTOSchema,
  type MeResponseDTO,
  type RoleDTO,
} from '@babehwash-laundry-alpha-7/shared/auth'
import type { StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import type { Context, MiddlewareHandler } from 'hono'
import { z } from 'zod/v4-mini'
import {
  clearPrincipalCache,
  createDatabasePrincipalLookup,
  createSupabaseAccessTokenVerifier,
  derivePrincipalCacheScope,
  readPrincipalCache,
  resolveJwksUrl,
  resolveJwtIssuer,
  type PrincipalCacheOptions,
  type PrincipalLookup,
} from '../auth/jwt'
import { createDatabase } from '../db/client'
import type { ApiEnv } from '../env'
import { errorBody, formatZodError } from '../http/errors'

/**
 * Titik pasang verifikasi JWT. Bila custom verifier disediakan di `createApp`,
 * fungsi tersebut dipakai; jika tidak, verifier JWT Supabase (ES256 JWKS) akan
 * dibuat dari environment worker saat `SUPABASE_URL` dan DB tersedia.
 */
export type VerifyAccessToken = (token: string) => Promise<MeResponseDTO | null>

export const unverifiedAccessToken: VerifyAccessToken = async () => null

const readOnlyMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

export function isReadOnlyMethod(method: string) {
  return readOnlyMethods.has(method.toUpperCase())
}

export function resolveDatabaseUrl(env?: ApiEnv['Bindings']) {
  return env?.HYPERDRIVE?.connectionString?.trim() || env?.DATABASE_URL?.trim() || undefined
}

export function createEnvironmentAccessTokenVerifier(
  c: Context<ApiEnv>,
  options?: { lookupPrincipal?: PrincipalLookup },
): VerifyAccessToken {
  const jwksUrl = resolveJwksUrl(c.env?.SUPABASE_URL)
  if (!jwksUrl) return unverifiedAccessToken

  const databaseUrl = resolveDatabaseUrl(c.env)
  if (!databaseUrl && !options?.lookupPrincipal) {
    return unverifiedAccessToken
  }

  const cacheOptions: PrincipalCacheOptions = {
    cacheScope: derivePrincipalCacheScope({ jwksUrl, databaseUrl }),
    bypassCache: c.req.path === '/me' || c.req.path === '/finance/me',
  }

  const lookupPrincipal =
    options?.lookupPrincipal ??
    (async (input) => {
      const cached = readPrincipalCache(input.userId, cacheOptions)
      if (cached) return cached
      const database = c.get('getDatabase')?.()
      if (!database) return null
      return createDatabasePrincipalLookup(database.db, cacheOptions)(input)
    })

  return createSupabaseAccessTokenVerifier({
    jwksUrl,
    databaseUrl,
    audience: c.env?.SUPABASE_JWT_AUD,
    issuer: resolveJwtIssuer({
      supabaseUrl: c.env?.SUPABASE_URL,
      jwtIssuer: c.env?.SUPABASE_JWT_ISSUER,
    }),
    lookupPrincipal,
  })
}

export function captureAuthorization(
  verifyAccessToken?: VerifyAccessToken,
  options?: { lookupPrincipal?: PrincipalLookup },
): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    c.set('authorization', c.req.header('Authorization') ?? null)
    c.set(
      'verifyAccessToken',
      verifyAccessToken ?? createEnvironmentAccessTokenVerifier(c, options),
    )
    await next()
  }
}

export function requirePrincipal(): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const header = c.req.header('Authorization')
    if (!header) {
      return c.json(errorBody('unauthorized', 'Header Authorization wajib'), 401)
    }

    const parsed = BearerAuthorizationDTOSchema.safeParse(header)
    if (!parsed.success) {
      return c.json(errorBody('unauthorized', formatZodError(parsed.error)), 401)
    }

    const token = parsed.data.replace(/^Bearer\s+/, '')
    const principal = await c.get('verifyAccessToken')(token)
    if (!principal) {
      return c.json(errorBody('unauthorized', 'Token tidak sah'), 401)
    }

    c.set('principal', principal)
    await next()
  }
}

export function requireOrganizationMember(): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const principal = c.get('principal')
    if (!principal) {
      return c.json(errorBody('unauthorized', 'Token tidak sah'), 401)
    }

    const organizationId = c.req.param('organizationId')
    const membership = principal.memberships.find(
      (membershipEntry) => membershipEntry.organizationId === organizationId,
    )
    if (!membership) {
      return c.json(errorBody('forbidden', 'Anda tidak memiliki akses ke organisasi ini'), 403)
    }

    c.set('organizationRole', membership.role)
    await next()
  }
}

export function requireOrganizationRole(
  allowedRoles: readonly RoleDTO[],
  options?: {
    readOnlyAllowed?: boolean
    forbiddenMessage?: string
  },
): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    if (options?.readOnlyAllowed && isReadOnlyMethod(c.req.method)) {
      await next()
      return
    }

    const role = c.get('organizationRole')
    if (!role || !allowedRoles.includes(role)) {
      return c.json(
        errorBody(
          'forbidden',
          options?.forbiddenMessage ?? 'Anda tidak memiliki izin untuk aksi ini',
        ),
        403,
      )
    }

    await next()
  }
}

export function requireWritableMember(): MiddlewareHandler<ApiEnv> {
  return requireOrganizationRole(['owner', 'admin'], {
    readOnlyAllowed: true,
    forbiddenMessage: 'Peran viewer hanya dapat melihat data',
  })
}

export function requireOwnerWrite(): MiddlewareHandler<ApiEnv> {
  return requireOrganizationRole(['owner'], {
    readOnlyAllowed: true,
    forbiddenMessage: 'Hanya owner yang dapat mengubah modal pemilik',
  })
}

export type ResolvedStaffContext = {
  staffProfileId: string | null
  organizationId: string
  userId: string
  role: StaffRoleDTO
  outletId: string | null
  isActive: boolean
}

const requestStaffContextMap = new WeakMap<Request, ResolvedStaffContext>()

function parseUuidCandidate(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  return z.uuid().safeParse(trimmed).success ? trimmed : null
}

/** Read the already-resolved staff context for the current request, if available. */
export function getStaffContext(c: Context<ApiEnv>): ResolvedStaffContext | null {
  return requestStaffContextMap.get(c.req.raw) ?? null
}

/**
 * Resolve and cache the authenticated user's operational staff profile for the
 * active `:organizationId`. Falls back to `owner` when the user holds an owner
 * organization membership without a dedicated `staff_profiles` row.
 */
export async function resolveStaffContext(
  c: Context<ApiEnv>,
): Promise<ResolvedStaffContext | null> {
  const organizationId = c.req.param('organizationId')
  const existing = requestStaffContextMap.get(c.req.raw)
  if (existing && (!organizationId || existing.organizationId === organizationId)) {
    return existing
  }

  const principal = c.get('principal')
  if (!principal || !organizationId) return null

  const repository = c.var.repository
  const profile = repository
    ? await repository.findStaffProfileForOrganization(organizationId, principal.user.id)
    : null

  if (profile) {
    const resolved: ResolvedStaffContext = {
      staffProfileId: profile.id,
      organizationId: profile.organizationId,
      userId: profile.userId,
      role: profile.role,
      outletId: profile.outletId,
      isActive: profile.isActive,
    }
    requestStaffContextMap.set(c.req.raw, resolved)
    return resolved
  }

  if (c.get('organizationRole') === 'owner') {
    const resolved: ResolvedStaffContext = {
      staffProfileId: null,
      organizationId,
      userId: principal.user.id,
      role: 'owner',
      outletId: null,
      isActive: true,
    }
    requestStaffContextMap.set(c.req.raw, resolved)
    return resolved
  }

  return null
}

/**
 * Resolve the effective outlet ID for the current request.
 * - Outlet-scoped staff (`cashier`, `workshop`, `courier`) are strictly locked to
 *   their assigned `outletId`, ignoring `X-Outlet-Id` or query `outletId`.
 * - `owner` can select an outlet via query `outletId` or header `X-Outlet-Id`.
 */
export function resolveActiveOutletId(c: Context<ApiEnv>): string | null {
  const staffContext = getStaffContext(c)
  if (staffContext && staffContext.role !== 'owner') {
    return staffContext.outletId
  }

  const queryOutletId = parseUuidCandidate(c.req.query('outletId'))
  if (queryOutletId) return queryOutletId

  const headerOutletId = parseUuidCandidate(c.req.header('X-Outlet-Id'))
  if (headerOutletId) return headerOutletId

  return staffContext?.outletId ?? null
}

async function extractRequestedOutletIds(c: Context<ApiEnv>): Promise<string[]> {
  const requested: string[] = []

  const paramOutletId = parseUuidCandidate(c.req.param('outletId'))
  if (paramOutletId) requested.push(paramOutletId)

  const queryOutletId = parseUuidCandidate(c.req.query('outletId'))
  if (queryOutletId) requested.push(queryOutletId)

  const headerOutletId = parseUuidCandidate(c.req.header('X-Outlet-Id'))
  if (headerOutletId) requested.push(headerOutletId)

  const method = c.req.method.toUpperCase()
  const contentType = c.req.header('Content-Type')?.toLowerCase() ?? ''
  if (
    (method === 'POST' || method === 'PATCH' || method === 'PUT') &&
    contentType.includes('application/json')
  ) {
    try {
      const cloned = await c.req.raw.clone().json()
      if (cloned && typeof cloned === 'object' && 'outletId' in cloned) {
        const rawBodyOutletId = (cloned as { outletId?: unknown }).outletId
        if (typeof rawBodyOutletId === 'string') {
          const bodyOutletId = parseUuidCandidate(rawBodyOutletId)
          if (bodyOutletId) requested.push(bodyOutletId)
        }
      }
    } catch {
      // Invalid JSON will be rejected by downstream route validation.
    }
  }

  return requested
}

/**
 * Enforce operational staff RBAC (`owner`, `cashier`, `workshop`, `courier`) and
 * outlet-scoping boundaries. Non-owner staff are blocked (`403`) if they attempt
 * to target a different outlet via `X-Outlet-Id`, query `outletId`, `:outletId`,
 * or JSON body `outletId`.
 */
export function requireStaffRole(
  allowedRoles: readonly StaffRoleDTO[],
  options?: {
    readOnlyAllowed?: boolean
    forbiddenMessage?: string
  },
): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const staffContext = await resolveStaffContext(c)
    if (!staffContext || !staffContext.isActive) {
      return c.json(
        errorBody('forbidden', 'Akun staf tidak aktif atau tidak memiliki akses operasional'),
        403,
      )
    }

    if (staffContext.role !== 'owner') {
      const requestedOutletIds = await extractRequestedOutletIds(c)
      for (const requestedOutletId of requestedOutletIds) {
        if (!staffContext.outletId || requestedOutletId !== staffContext.outletId) {
          return c.json(errorBody('forbidden', 'Anda tidak memiliki akses ke outlet ini'), 403)
        }
      }
    }

    if (options?.readOnlyAllowed && isReadOnlyMethod(c.req.method)) {
      await next()
      return
    }

    if (!allowedRoles.includes(staffContext.role)) {
      return c.json(
        errorBody(
          'forbidden',
          options?.forbiddenMessage ?? 'Peran Anda tidak memiliki izin untuk aksi ini',
        ),
        403,
      )
    }

    await next()
  }
}

export { clearPrincipalCache, createDatabase, createDatabasePrincipalLookup }
