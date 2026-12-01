import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { Database } from '../db/client'
import type { ApiEnv } from '../env'
import { errorBody, formatZodError } from '../http/errors'
import { requireWritableMember } from '../middleware/auth'
import { findProductionQueue } from '../repositories/production/findProductionQueue'
import { lookupProductionOrder } from '../repositories/production/lookupProductionOrder'
import { toggleProductionStep } from '../repositories/production/toggleProductionStep'
import { updateStorageRack } from '../repositories/production/updateStorageRack'
import { actorFromContext } from './core'

export type ProductionRouteDeps = {
  findProductionQueue: typeof findProductionQueue
  lookupProductionOrder: typeof lookupProductionOrder
  toggleProductionStep: typeof toggleProductionStep
  updateStorageRack: typeof updateStorageRack
}

const defaultDeps: ProductionRouteDeps = {
  findProductionQueue,
  lookupProductionOrder,
  toggleProductionStep,
  updateStorageRack,
}

const ORDER_STATUS_LIST = [
  'received',
  'in_production',
  'ready',
  'ready_for_pickup',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
  'cancelled',
] as const

const QueueParamsSchema = z.object({
  status: z.optional(z.enum(ORDER_STATUS_LIST)),
  outletId: z.optional(z.uuid()),
})
const ToggleStepBodySchema = z.object({ isDone: z.boolean() })
const StorageRackBodySchema = z.object({
  storageRack: z.nullable(z.string().check(z.trim(), z.maxLength(40))),
})

export function parsePagination(query: Record<string, string | undefined>) {
  const limitValue = Number(query.limit ?? 20)
  const offsetValue = Number(query.offset ?? 0)
  const limit = Number.isInteger(limitValue) ? Math.min(Math.max(limitValue, 1), 100) : 20
  const offset = Number.isInteger(offsetValue) ? Math.max(offsetValue, 0) : 0
  return { limit, offset }
}

function resolveDb(c: Context<ApiEnv>): Database | null {
  return c.get('getDatabase')()?.db ?? null
}

const databaseUnavailable = (c: Context<ApiEnv>) =>
  c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)

/** Workshop routes, mounted under `/organizations/:organizationId/production`. */
export function createProductionRoutes(deps: ProductionRouteDeps = defaultDeps) {
  const routes = new Hono<ApiEnv>()

  routes.get('/queue', async (c) => {
    const parsed = QueueParamsSchema.safeParse({
      status: c.req.query('status'),
      outletId: c.req.query('outletId'),
    })
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    const db = resolveDb(c)
    if (!db) return databaseUnavailable(c)
    const page = await deps.findProductionQueue({
      db,
      organizationId: c.req.param('organizationId')!,
      ...parsed.data,
      ...parsePagination(c.req.query()),
    })
    return c.json(page)
  })

  routes.get('/orders/lookup/:code', async (c) => {
    const db = resolveDb(c)
    if (!db) return databaseUnavailable(c)
    const order = await deps.lookupProductionOrder({
      db,
      organizationId: c.req.param('organizationId')!,
      code: c.req.param('code'),
    })
    if (!order) return c.json(errorBody('not_found', 'Pesanan tidak ditemukan'), 404)
    return c.json(order)
  })

  routes.patch('/orders/:orderId/steps/:stepId', requireWritableMember(), async (c) => {
    const orderId = c.req.param('orderId')
    const stepId = c.req.param('stepId')
    if (!z.uuid().safeParse(orderId).success || !z.uuid().safeParse(stepId).success) {
      return c.json(errorBody('validation_error', 'orderId/stepId: uuid tidak valid'), 400)
    }
    const parsed = ToggleStepBodySchema.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    const db = resolveDb(c)
    if (!db) return databaseUnavailable(c)
    const result = await deps.toggleProductionStep({
      db,
      organizationId: c.req.param('organizationId')!,
      orderId,
      stepId,
      isDone: parsed.data.isDone,
      actor: actorFromContext(c),
    })
    if (!result) return c.json(errorBody('not_found', 'Langkah produksi tidak ditemukan'), 404)
    return c.json(result)
  })

  routes.patch('/orders/:orderId/storage-rack', requireWritableMember(), async (c) => {
    const orderId = c.req.param('orderId')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'orderId: uuid tidak valid'), 400)
    }
    const parsed = StorageRackBodySchema.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    const db = resolveDb(c)
    if (!db) return databaseUnavailable(c)
    const storageRack = parsed.data.storageRack?.length ? parsed.data.storageRack : null
    const result = await deps.updateStorageRack({
      db,
      organizationId: c.req.param('organizationId')!,
      orderId,
      storageRack,
      actor: actorFromContext(c),
    })
    if (!result) return c.json(errorBody('not_found', 'Pesanan tidak ditemukan'), 404)
    return c.json(result)
  })

  return routes
}

export const productionRoutes = createProductionRoutes()
