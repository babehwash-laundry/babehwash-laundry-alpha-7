import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { AuditActor, DeleteResult, Page } from '../db/types'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import {
  CatalogListParamsSchema,
  CreatePaymentMethodBodySchema,
  CreateServiceBodySchema,
  CreateSimpleCatalogBodySchema,
  CreateVoucherBodySchema,
  UpdatePaymentMethodBodySchema,
  UpdateServiceBodySchema,
  UpdateSimpleCatalogBodySchema,
  UpdateVoucherBodySchema,
  ValidateVoucherBodySchema,
  createCatalogRepository,
  type CatalogListQuery,
  type CatalogRepository,
} from '../repositories/catalog'
import { actorFromContext } from './core'

export type CatalogRouteOptions = {
  repository?: CatalogRepository | undefined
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

function resolveCatalogRepository(
  c: Context<ApiEnv>,
  injected?: CatalogRepository,
): CatalogRepository | null {
  if (injected) return injected
  const maybeRepo = c.var.repository as Partial<CatalogRepository> | undefined
  if (maybeRepo && typeof maybeRepo.listServices === 'function') {
    return maybeRepo as CatalogRepository
  }
  const database = c.get('getDatabase')?.()
  return database ? createCatalogRepository(database.db) : null
}

function ensureWritePermission(c: Context<ApiEnv>): Response | null {
  const role = c.get('organizationRole')
  if (role && role !== 'owner' && role !== 'admin') {
    return c.json(
      errorBody('forbidden', 'Anda tidak memiliki izin untuk mengubah data katalog'),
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

function registerCatalogCrudRoutes<TRecord, TCreate, TUpdate>(
  router: Hono<ApiEnv>,
  config: {
    basePath: string
    notFoundMessage: string
    conflictDeleteMessage: string
    createSchema: z.ZodMiniType<TCreate>
    updateSchema: z.ZodMiniType<TUpdate>
    getRepo: (c: Context<ApiEnv>) => CatalogRepository | null
    list: (
      repo: CatalogRepository,
      orgId: string,
      query: CatalogListQuery,
    ) => Promise<Page<TRecord>>
    get: (repo: CatalogRepository, orgId: string, id: string) => Promise<TRecord | null>
    create: (
      repo: CatalogRepository,
      orgId: string,
      input: TCreate,
      actor: AuditActor,
    ) => Promise<TRecord>
    update: (
      repo: CatalogRepository,
      orgId: string,
      id: string,
      input: TUpdate,
      actor: AuditActor,
    ) => Promise<TRecord | null>
    remove: (
      repo: CatalogRepository,
      orgId: string,
      id: string,
      actor: AuditActor,
    ) => Promise<DeleteResult>
  },
) {
  router.get(config.basePath, async (c) => {
    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }

    const rawQuery = c.req.query()
    const normalizedQuery = {
      ...rawQuery,
      search: rawQuery.search ?? rawQuery.q,
    }
    const parsed = CatalogListParamsSchema.safeParse(normalizedQuery)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repo = config.getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const outletId = parsed.data.outletId ?? resolveOutletHeaderId(c)
    const page = await config.list(repo, organizationId, {
      ...parsed.data,
      outletId,
    })
    return c.json(page)
  })

  router.get(`${config.basePath}/:id`, async (c) => {
    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }
    const id = c.req.param('id')
    if (!z.uuid().safeParse(id).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const repo = config.getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const item = await config.get(repo, organizationId, id)
    if (!item) {
      return c.json(errorBody('not_found', config.notFoundMessage), 404)
    }
    return c.json(item)
  })

  router.post(config.basePath, async (c) => {
    const forbidden = ensureWritePermission(c)
    if (forbidden) return forbidden

    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = config.createSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repo = config.getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const created = await config.create(repo, organizationId, parsed.data, actorFromContext(c))
      return c.json(created, 201)
    } catch (err) {
      return handleRepositoryError(c, err)
    }
  })

  router.patch(`${config.basePath}/:id`, async (c) => {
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
    const parsed = config.updateSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repo = config.getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const updated = await config.update(
        repo,
        organizationId,
        id,
        parsed.data,
        actorFromContext(c),
      )
      if (!updated) {
        return c.json(errorBody('not_found', config.notFoundMessage), 404)
      }
      return c.json(updated)
    } catch (err) {
      return handleRepositoryError(c, err)
    }
  })

  router.delete(`${config.basePath}/:id`, async (c) => {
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

    const repo = config.getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const result = await config.remove(repo, organizationId, id, actorFromContext(c))
    if (result === 'missing') {
      return c.json(errorBody('not_found', config.notFoundMessage), 404)
    }
    if (result === 'conflict') {
      return c.json(errorBody('conflict', config.conflictDeleteMessage), 409)
    }
    return c.json({ ok: true })
  })
}

/** Creates the Catalog Hono sub-router for services, fragrances, master items, payment methods, and vouchers. */
export function createCatalogRoutes(options?: CatalogRouteOptions) {
  const router = new Hono<ApiEnv>()
  const getRepo = (c: Context<ApiEnv>) => resolveCatalogRepository(c, options?.repository)

  registerCatalogCrudRoutes(router, {
    basePath: '/services',
    notFoundMessage: 'Layanan tidak ditemukan',
    conflictDeleteMessage: 'Layanan masih dipakai transaksi dan tidak dapat dihapus',
    createSchema: CreateServiceBodySchema,
    updateSchema: UpdateServiceBodySchema,
    getRepo,
    list: (repo, orgId, query) => repo.listServices(orgId, query),
    get: (repo, orgId, id) => repo.getService(orgId, id),
    create: (repo, orgId, input, actor) => repo.createService(orgId, input, actor),
    update: (repo, orgId, id, input, actor) => repo.updateService(orgId, id, input, actor),
    remove: (repo, orgId, id, actor) => repo.deleteService(orgId, id, actor),
  })

  registerCatalogCrudRoutes(router, {
    basePath: '/fragrances',
    notFoundMessage: 'Parfum tidak ditemukan',
    conflictDeleteMessage: 'Parfum masih dipakai transaksi dan tidak dapat dihapus',
    createSchema: CreateSimpleCatalogBodySchema,
    updateSchema: UpdateSimpleCatalogBodySchema,
    getRepo,
    list: (repo, orgId, query) => repo.listFragrances(orgId, query),
    get: (repo, orgId, id) => repo.getFragrance(orgId, id),
    create: (repo, orgId, input, actor) => repo.createFragrance(orgId, input, actor),
    update: (repo, orgId, id, input, actor) => repo.updateFragrance(orgId, id, input, actor),
    remove: (repo, orgId, id, actor) => repo.deleteFragrance(orgId, id, actor),
  })

  registerCatalogCrudRoutes(router, {
    basePath: '/master-items',
    notFoundMessage: 'Item master tidak ditemukan',
    conflictDeleteMessage: 'Item master masih dipakai transaksi dan tidak dapat dihapus',
    createSchema: CreateSimpleCatalogBodySchema,
    updateSchema: UpdateSimpleCatalogBodySchema,
    getRepo,
    list: (repo, orgId, query) => repo.listMasterItems(orgId, query),
    get: (repo, orgId, id) => repo.getMasterItem(orgId, id),
    create: (repo, orgId, input, actor) => repo.createMasterItem(orgId, input, actor),
    update: (repo, orgId, id, input, actor) => repo.updateMasterItem(orgId, id, input, actor),
    remove: (repo, orgId, id, actor) => repo.deleteMasterItem(orgId, id, actor),
  })

  registerCatalogCrudRoutes(router, {
    basePath: '/payment-methods',
    notFoundMessage: 'Metode pembayaran tidak ditemukan',
    conflictDeleteMessage: 'Metode pembayaran masih dipakai transaksi dan tidak dapat dihapus',
    createSchema: CreatePaymentMethodBodySchema,
    updateSchema: UpdatePaymentMethodBodySchema,
    getRepo,
    list: (repo, orgId, query) => repo.listPaymentMethods(orgId, query),
    get: (repo, orgId, id) => repo.getPaymentMethod(orgId, id),
    create: (repo, orgId, input, actor) => repo.createPaymentMethod(orgId, input, actor),
    update: (repo, orgId, id, input, actor) => repo.updatePaymentMethod(orgId, id, input, actor),
    remove: (repo, orgId, id, actor) => repo.deletePaymentMethod(orgId, id, actor),
  })

  router.post('/vouchers/validate', async (c) => {
    const organizationId = resolveOrganizationId(c)
    if (!organizationId || !z.uuid().safeParse(organizationId).success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = ValidateVoucherBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repo = getRepo(c)
    if (!repo) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const outletId = parsed.data.outletId ?? resolveOutletHeaderId(c)
    const result = await repo.validateVoucher(organizationId, {
      ...parsed.data,
      outletId,
    })
    return c.json(result)
  })

  registerCatalogCrudRoutes(router, {
    basePath: '/vouchers',
    notFoundMessage: 'Voucher tidak ditemukan',
    conflictDeleteMessage: 'Voucher masih dipakai transaksi dan tidak dapat dihapus',
    createSchema: CreateVoucherBodySchema,
    updateSchema: UpdateVoucherBodySchema,
    getRepo,
    list: (repo, orgId, query) => repo.listVouchers(orgId, query),
    get: (repo, orgId, id) => repo.getVoucher(orgId, id),
    create: (repo, orgId, input, actor) => repo.createVoucher(orgId, input, actor),
    update: (repo, orgId, id, input, actor) => repo.updateVoucher(orgId, id, input, actor),
    remove: (repo, orgId, id, actor) => repo.deleteVoucher(orgId, id, actor),
  })

  return router
}

export const catalogRoutes = createCatalogRoutes()
