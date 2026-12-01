import { Hono, type MiddlewareHandler } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod/v4-mini'
import type { PrincipalLookup } from './auth/jwt'
import { createDatabase, getDevelopmentDatabase } from './db/client'
import { createDrizzleRepository } from './db/drizzle-repository'
import type { AppRepository } from './db/types'
import type { ApiEnv } from './env'
import { errorBody } from './http/errors'
import {
  captureAuthorization,
  isReadOnlyMethod,
  requireOrganizationMember,
  requirePrincipal,
  requireStaffRole,
  resolveDatabaseUrl,
  type VerifyAccessToken,
} from './middleware/auth'
import { catalogRoutes } from './routes/catalog'
import { coreRoutes } from './routes/core'
import { courierRoutes } from './routes/courier'
import { customerRoutes } from './routes/customers'
import { deletionRequestRoutes } from './routes/deletion-requests'
import { healthRoutes } from './routes/health'
import { inventoryRoutes } from './routes/inventory'
import { meRoutes } from './routes/me'
import { orderRoutes } from './routes/orders'
import { outletRoutes } from './routes/outlets'
import { productionRoutes } from './routes/production'
import { publicTrackRoutes } from './routes/public-track'
import { registerOwnerRoutes, staffRoutes } from './routes/staff'

const defaultWebOrigins = ['http://localhost:3760', 'http://127.0.0.1:3760']

function webOrigins(raw: string | undefined) {
  const parsed =
    raw
      ?.split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0) ?? []

  return parsed.length > 0 ? parsed : defaultWebOrigins
}

export function createApp(options?: {
  repository?: AppRepository
  verifyAccessToken?: VerifyAccessToken
  lookupPrincipal?: PrincipalLookup
}) {
  const app = new Hono<ApiEnv>()

  app.use('*', async (c, next) => {
    const middleware = cors({
      origin: webOrigins(c.env?.WEB_ORIGIN),
      allowHeaders: ['Content-Type', 'Authorization', 'X-Outlet-Id'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 86400,
    })

    return middleware(c, next)
  })

  app.use('*', async (c, next) => {
    const isWorkersRuntime =
      typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers'
    const isDevelopment = c.env?.ENVIRONMENT === 'development' && !isWorkersRuntime
    const dbState: { current: ReturnType<typeof createDatabase> | null; owned: boolean } = {
      current: null,
      owned: false,
    }
    c.set('getDatabase', () => {
      if (dbState.current) return dbState.current
      const databaseUrl = resolveDatabaseUrl(c.env)
      if (!databaseUrl) return null
      if (isDevelopment) {
        dbState.current = getDevelopmentDatabase(databaseUrl)
        dbState.owned = false
      } else {
        dbState.current = createDatabase(databaseUrl)
        dbState.owned = true
      }
      return dbState.current
    })

    try {
      await next()
    } finally {
      if (dbState.current && dbState.owned) {
        const endPromise = dbState.current.client.end({ timeout: 1 })
        try {
          c.executionCtx.waitUntil(endPromise)
        } catch {
          await endPromise
        }
      }
    }
  })

  app.use(
    '*',
    captureAuthorization(options?.verifyAccessToken, { lookupPrincipal: options?.lookupPrincipal }),
  )

  app.route('/', healthRoutes)
  app.route('/public/track', publicTrackRoutes)
  app.route('/staff', registerOwnerRoutes)

  const injectMeRepository: MiddlewareHandler<ApiEnv> = async (c, next) => {
    if (options?.repository) {
      c.set('repository', options.repository)
      await next()
      return
    }

    const database = c.get('getDatabase')()
    if (database) {
      c.set('repository', createDrizzleRepository(database.db))
    }

    await next()
  }

  app.use('/me', injectMeRepository)
  app.use('/me/*', injectMeRepository)
  app.route('/', meRoutes)

  const organization = new Hono<ApiEnv>()
  organization.use('*', async (c, next) => {
    const organizationId = z.uuid().safeParse(c.req.param('organizationId'))
    if (!organizationId.success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }
    await next()
  })
  organization.use('*', requirePrincipal())
  organization.use('*', requireOrganizationMember())
  organization.use('*', async (c, next) => {
    if (options?.repository) {
      c.set('repository', options.repository)
      await next()
      return
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    c.set('repository', createDrizzleRepository(database.db))
    await next()
  })
  organization.route('/', coreRoutes)

  const guardedOutlets = new Hono<ApiEnv>()
  const outletGuard = requireStaffRole(['owner'], { readOnlyAllowed: true })
  guardedOutlets.use('*', outletGuard)
  guardedOutlets.use('/:outletId', outletGuard)
  guardedOutlets.use('/:outletId/*', outletGuard)
  guardedOutlets.route('/', outletRoutes)
  organization.route('/outlets', guardedOutlets)

  const guardedStaff = new Hono<ApiEnv>()
  guardedStaff.use('*', async (c, next) => {
    const guard = isReadOnlyMethod(c.req.method)
      ? requireStaffRole(['owner', 'cashier'])
      : requireStaffRole(['owner'])
    return guard(c, next)
  })
  guardedStaff.route('/', staffRoutes)
  organization.route('/staff', guardedStaff)

  const guardedCatalog = new Hono<ApiEnv>()
  guardedCatalog.use('*', async (c, next) => {
    const isVoucherValidate =
      c.req.method.toUpperCase() === 'POST' && c.req.path.endsWith('/vouchers/validate')
    const guard = isVoucherValidate
      ? requireStaffRole(['owner', 'cashier'])
      : requireStaffRole(['owner'], { readOnlyAllowed: true })
    return guard(c, next)
  })
  guardedCatalog.route('/', catalogRoutes)
  organization.route('/catalog', guardedCatalog)

  const guardedInventory = new Hono<ApiEnv>()
  guardedInventory.use('*', async (c, next) => {
    const guard = isReadOnlyMethod(c.req.method)
      ? requireStaffRole(['owner', 'cashier', 'workshop'])
      : requireStaffRole(['owner', 'workshop'])
    return guard(c, next)
  })
  guardedInventory.route('/', inventoryRoutes)
  organization.route('/inventory', guardedInventory)

  const guardedCustomers = new Hono<ApiEnv>()
  guardedCustomers.use('*', requireStaffRole(['owner', 'cashier']))
  guardedCustomers.route('/', customerRoutes)
  organization.route('/customers', guardedCustomers)

  const guardedOrders = new Hono<ApiEnv>()
  guardedOrders.use('*', requireStaffRole(['owner', 'cashier'], { readOnlyAllowed: true }))
  guardedOrders.route('/', orderRoutes)
  organization.route('/orders', guardedOrders)

  const guardedDeletionRequests = new Hono<ApiEnv>()
  guardedDeletionRequests.use(
    '*',
    requireStaffRole(['owner'], {
      forbiddenMessage: 'Hanya owner yang dapat mengakses dan memproses pengajuan hapus transaksi',
    }),
  )
  guardedDeletionRequests.route('/', deletionRequestRoutes)
  organization.route('/deletion-requests', guardedDeletionRequests)

  const guardedProduction = new Hono<ApiEnv>()
  guardedProduction.use('*', async (c, next) => {
    const guard = isReadOnlyMethod(c.req.method)
      ? requireStaffRole(['owner', 'workshop', 'cashier'])
      : requireStaffRole(['owner', 'workshop'])
    return guard(c, next)
  })
  guardedProduction.route('/', productionRoutes)
  organization.route('/production', guardedProduction)

  const guardedCourier = new Hono<ApiEnv>()
  guardedCourier.use('*', async (c, next) => {
    const method = c.req.method.toUpperCase()
    const guard = isReadOnlyMethod(method)
      ? requireStaffRole(['owner', 'cashier', 'courier'])
      : method === 'POST'
        ? requireStaffRole(['owner', 'cashier'])
        : requireStaffRole(['owner', 'courier'])
    return guard(c, next)
  })
  guardedCourier.route('/', courierRoutes)
  organization.route('/courier', guardedCourier)

  app.route('/organizations/:organizationId', organization)

  app.notFound((c) => c.json(errorBody('not_found', 'Endpoint tidak ditemukan'), 404))
  app.onError((err, c) => {
    console.error(`[api] ${c.req.method} ${c.req.path}`, err)
    return c.json(errorBody('internal_error', 'Terjadi kesalahan'), 500)
  })

  return app
}

export const app = createApp()
export type AppType = typeof app
