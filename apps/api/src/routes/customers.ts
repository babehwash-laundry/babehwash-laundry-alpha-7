import { ListParamsDTOSchema } from '@babehwash-laundry-alpha-7/shared/contracts'
import { CreateCustomerBodyDTOSchema } from '@babehwash-laundry-alpha-7/shared/laundry'
import { Hono } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { createCustomer, findCustomerList, updateCustomer } from '../repositories/customers'
import { actorFromContext } from './core'

const CustomerListQuerySchema = z.extend(ListParamsDTOSchema, {
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  q: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  outletId: z.optional(z.uuid()),
})

const CreateCustomerRouteBodySchema = z.extend(CreateCustomerBodyDTOSchema, {
  outletId: z.optional(z.nullable(z.uuid())),
  notes: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
})

const UpdateCustomerRouteBodySchema = z
  .partial(CreateCustomerRouteBodySchema)
  .check(
    z.refine(
      (value) => Object.values(value).some((fieldValue) => fieldValue !== undefined),
      'minimal satu field',
    ),
  )

export type CustomerRouteDeps = {
  findCustomerList: typeof findCustomerList
  createCustomer: typeof createCustomer
  updateCustomer: typeof updateCustomer
}

const defaultDeps: CustomerRouteDeps = {
  findCustomerList,
  createCustomer,
  updateCustomer,
}

export function createCustomerRoutes(deps: Partial<CustomerRouteDeps> = {}) {
  const resolved = { ...defaultDeps, ...deps }
  const routes = new Hono<ApiEnv>()

  routes.get('/', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const parsed = CustomerListQuerySchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const page = await resolved.findCustomerList({
      db: database.db,
      organizationId,
      params: {
        limit: parsed.data.limit,
        offset: parsed.data.offset,
        search: parsed.data.search ?? parsed.data.q,
        outletId: parsed.data.outletId,
      },
    })
    return c.json(page)
  })

  routes.post('/', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = CreateCustomerRouteBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    try {
      const created = await resolved.createCustomer({
        db: database.db,
        organizationId,
        input: parsed.data,
        actor: actorFromContext(c),
      })
      return c.json(created, 201)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  routes.patch('/:id', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const customerId = c.req.param('id')
    if (!z.uuid().safeParse(customerId).success) {
      return c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400)
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = UpdateCustomerRouteBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    try {
      const updated = await resolved.updateCustomer({
        db: database.db,
        organizationId,
        customerId,
        input: parsed.data,
        actor: actorFromContext(c),
      })
      if (!updated) {
        return c.json(errorBody('not_found', 'Pelanggan tidak ditemukan'), 404)
      }
      return c.json(updated)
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

export const customerRoutes = createCustomerRoutes()
