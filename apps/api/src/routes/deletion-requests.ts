import { ListParamsDTOSchema } from '@babehwash-laundry-alpha-7/shared/contracts'
import { DeletionRequestStatusDTOSchema } from '@babehwash-laundry-alpha-7/shared/laundry'
import { Hono } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { findDeletionRequestList, resolveDeletionRequest } from '../repositories/orders'
import { actorFromContext } from './core'

const DeletionRequestListQuerySchema = z.extend(ListParamsDTOSchema, {
  status: z.optional(DeletionRequestStatusDTOSchema),
  outletId: z.optional(z.uuid()),
})

const ResolveDecisionSchema = z.enum(['approved', 'rejected'] as const)

const ResolveDeletionRequestBodySchema = z
  .object({
    status: z.optional(ResolveDecisionSchema),
    decision: z.optional(ResolveDecisionSchema),
    resolutionNote: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  })
  .check(
    z.refine(
      (value) => value.status !== undefined || value.decision !== undefined,
      'status wajib diisi (approved atau rejected)',
    ),
  )

const requireOwnerOrAdmin = () =>
  requireOrganizationRole(['owner', 'admin'], {
    forbiddenMessage:
      'Hanya owner atau admin yang dapat mengakses dan memproses pengajuan hapus transaksi',
  })

export type DeletionRequestRouteDeps = {
  findDeletionRequestList: typeof findDeletionRequestList
  resolveDeletionRequest: typeof resolveDeletionRequest
}

const defaultDeps: DeletionRequestRouteDeps = {
  findDeletionRequestList,
  resolveDeletionRequest,
}

export function createDeletionRequestRoutes(deps: Partial<DeletionRequestRouteDeps> = {}) {
  const resolved = { ...defaultDeps, ...deps }
  const routes = new Hono<ApiEnv>()

  routes.use('*', requireOwnerOrAdmin())

  routes.get('/', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const parsed = DeletionRequestListQuerySchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const page = await resolved.findDeletionRequestList({
      db: database.db,
      organizationId,
      params: parsed.data,
    })
    return c.json(page)
  })

  routes.post('/:id/resolve', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const requestId = c.req.param('id')
    if (!z.uuid().safeParse(requestId).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = ResolveDeletionRequestBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const nextStatus = parsed.data.status ?? parsed.data.decision!

    try {
      const result = await resolved.resolveDeletionRequest({
        db: database.db,
        organizationId,
        requestId,
        input: {
          status: nextStatus,
          resolutionNote: parsed.data.resolutionNote,
        },
        actor: actorFromContext(c),
      })
      if (!result) {
        return c.json(errorBody('not_found', 'Pengajuan hapus transaksi tidak ditemukan'), 404)
      }
      return c.json(result)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  return routes
}

export const deletionRequestRoutes = createDeletionRequestRoutes()
