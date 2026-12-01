import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import {
  AdjustInventoryStockBodySchema,
  CreateInventoryItemBodySchema,
  InventoryListParamsSchema,
  InventoryMovementsParamsSchema,
  UpdateInventoryItemBodySchema,
  createInventoryRepository,
  type InventoryRepository,
} from '../repositories/inventory'
import { actorFromContext } from './core'

export type InventoryRouteOptions = {
  repository?: InventoryRepository | undefined
}

function resolveOrganizationId(c: Context<ApiEnv>): string | null {
  const paramOrgId = c.req.param('organizationId')
  if (paramOrgId) return paramOrgId
  const principal = c.get('principal')
  return principal?.activeOrganizationId ?? principal?.memberships[0]?.organizationId ?? null
}

function resolveOutletHeaderId(c: Context<ApiEnv>): string | undefined {
  const raw = c.req.header('X-Outlet-Id')?.trim()
  if (!raw) return undefined
  return z.uuid().safeParse(raw).success ? raw : undefined
}

function resolveInventoryRepository(
  c: Context<ApiEnv>,
  injected?: InventoryRepository,
): InventoryRepository | null {
  if (injected) return injected
  const maybeRepo = c.var.repository as Partial<InventoryRepository> | undefined
  if (
    maybeRepo &&
    typeof maybeRepo.listItems === 'function' &&
    typeof maybeRepo.adjustStock === 'function'
  ) {
    return maybeRepo as InventoryRepository
  }
  const database = c.get('getDatabase')?.()
  return database ? createInventoryRepository(database.db) : null
}

function ensureWritePermission(c: Context<ApiEnv>): Response | null {
  const role = c.get('organizationRole')
  if (role && role !== 'owner' && role !== 'admin') {
    return c.json(
      errorBody('forbidden', 'Anda tidak memiliki izin untuk mengubah data inventori'),
      403,
    )
  }
  return null
}

function handleRepositoryError(c: Context<ApiEnv>, err: unknown): Response {
  if (err instanceof RepositoryError) {
    const status = err.code === 'conflict' ? 409 : err.code === 'not_found' ? 404 : 400
    return c.json(errorBody(err.code, err.message), status)
  }
  throw err
}

/** Creates the Inventory Hono sub-router for items, stock adjustments, and movements. */
export function createInventoryRoutes(options?: InventoryRouteOptions) {
  const router = new Hono<ApiEnv>()
  const getRepo = (c: Context<ApiEnv>) => resolveInventoryRepository(c, options?.repository)

  router.get('/items', async (c) => {
    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }

    const rawQuery = c.req.query()
    const parsed = InventoryListParamsSchema.safeParse({
      ...rawQuery,
      search: rawQuery.search ?? rawQuery.q,
    })
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repo = getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const outletId = parsed.data.outletId ?? resolveOutletHeaderId(c)
    const page = await repo.listItems(organizationId, {
      ...parsed.data,
      outletId,
    })
    return c.json(page)
  })

  router.get('/items/:id', async (c) => {
    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }
    const id = c.req.param('id')
    if (!z.uuid().safeParse(id).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const repo = getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const item = await repo.getItem(organizationId, id)
    if (!item) {
      return c.json(errorBody('not_found', 'Item inventori tidak ditemukan'), 404)
    }
    return c.json(item)
  })

  router.post('/items', async (c) => {
    const forbidden = ensureWritePermission(c)
    if (forbidden) return forbidden

    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = CreateInventoryItemBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const outletId = parsed.data.outletId ?? resolveOutletHeaderId(c)
    if (!outletId) {
      return c.json(errorBody('validation_error', 'outletId: wajib diisi'), 400)
    }

    const repo = getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const created = await repo.createItem(
        organizationId,
        {
          ...parsed.data,
          outletId,
        },
        actorFromContext(c),
      )
      return c.json(created, 201)
    } catch (err) {
      return handleRepositoryError(c, err)
    }
  })

  router.patch('/items/:id', async (c) => {
    const forbidden = ensureWritePermission(c)
    if (forbidden) return forbidden

    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }
    const id = c.req.param('id')
    if (!z.uuid().safeParse(id).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = UpdateInventoryItemBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repo = getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const updated = await repo.updateItem(organizationId, id, parsed.data, actorFromContext(c))
      if (!updated) {
        return c.json(errorBody('not_found', 'Item inventori tidak ditemukan'), 404)
      }
      return c.json(updated)
    } catch (err) {
      return handleRepositoryError(c, err)
    }
  })

  router.delete('/items/:id', async (c) => {
    const forbidden = ensureWritePermission(c)
    if (forbidden) return forbidden

    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }
    const id = c.req.param('id')
    if (!z.uuid().safeParse(id).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const repo = getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const result = await repo.deleteItem(organizationId, id, actorFromContext(c))
    if (result === 'missing') {
      return c.json(errorBody('not_found', 'Item inventori tidak ditemukan'), 404)
    }
    if (result === 'conflict') {
      return c.json(
        errorBody('conflict', 'Item inventori masih dipakai dan tidak dapat dihapus'),
        409,
      )
    }
    return c.json({ ok: true })
  })

  router.post('/items/:id/adjust', async (c) => {
    const forbidden = ensureWritePermission(c)
    if (forbidden) return forbidden

    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }
    const id = c.req.param('id')
    if (!z.uuid().safeParse(id).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = AdjustInventoryStockBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repo = getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const adjusted = await repo.adjustStock(organizationId, id, parsed.data, actorFromContext(c))
      if (!adjusted) {
        return c.json(errorBody('not_found', 'Item inventori tidak ditemukan'), 404)
      }
      return c.json(adjusted)
    } catch (err) {
      return handleRepositoryError(c, err)
    }
  })

  router.get('/movements', async (c) => {
    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }

    const rawQuery = c.req.query()
    const parsed = InventoryMovementsParamsSchema.safeParse({
      ...rawQuery,
      search: rawQuery.search ?? rawQuery.q,
    })
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repo = getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const outletId = parsed.data.outletId ?? resolveOutletHeaderId(c)
    const page = await repo.listMovements(organizationId, {
      ...parsed.data,
      outletId,
    })
    return c.json(page)
  })

  return router
}

export const inventoryRoutes = createInventoryRoutes()
