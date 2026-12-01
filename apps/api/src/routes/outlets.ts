import { CreateOutletBodyDTOSchema } from '@babehwash-laundry-alpha-7/shared/laundry'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { Database } from '../db/client'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { createOutlet } from '../repositories/outlets/createOutlet'
import { findOutletById, findOutletLogoObjectKey } from '../repositories/outlets/findOutletById'
import { findOutletList } from '../repositories/outlets/findOutletList'
import { updateOutlet } from '../repositories/outlets/updateOutlet'
import { updateOutletLogoObjectKey } from '../repositories/outlets/updateOutletLogoObjectKey'
import { resolveAttachmentStorage } from '../storage/r2'
import {
  AttachmentValidationError,
  detectAttachmentMimeType,
  prepareAttachmentPayload,
} from '../storage/webp'
import { actorFromContext } from './core'

const LOGO_MAX_BYTES = 2 * 1024 * 1024
const LOGO_MIME_ERROR = 'Logo harus berupa gambar JPG, PNG, atau WEBP'

/** Write-only extras on top of the shared outlet contract. `fonnteToken` is never returned. */
const OutletExtraFields = {
  code: z.optional(z.string().check(z.trim(), z.minLength(2), z.maxLength(12))),
  taxRateBps: z.optional(z.number().check(z.int(), z.minimum(0), z.maximum(10000))),
  serviceFee: z.optional(z.number().check(z.int(), z.minimum(0))),
  fonnteToken: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(255)))),
}
export const CreateOutletRouteBodySchema = z.extend(CreateOutletBodyDTOSchema, OutletExtraFields)
/** Explicit optional fields (no defaults) so omitted keys never overwrite stored values. */
export const UpdateOutletRouteBodySchema = z.object({
  name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
  address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  phone: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(30)))),
  isActive: z.optional(z.boolean()),
  ...OutletExtraFields,
})

export const PaginationQuerySchema = z.object({
  limit: z.optional(z.coerce.number().check(z.int(), z.minimum(1), z.maximum(100))),
  offset: z.optional(z.coerce.number().check(z.int(), z.minimum(0))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
})

export function requireDatabase(c: Context<ApiEnv>): Database | null {
  return c.get('getDatabase')?.()?.db ?? null
}

export function repositoryErrorResponse(c: Context<ApiEnv>, err: RepositoryError) {
  const status = err.code === 'conflict' ? 409 : 404
  return c.json(errorBody(err.code, err.message), status)
}

export const outletRoutes = new Hono<ApiEnv>()

outletRoutes.use('*', requireOrganizationRole(['owner'], { readOnlyAllowed: true }))

outletRoutes.get('/', async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const query = PaginationQuerySchema.safeParse(c.req.query())
  if (!query.success) {
    return c.json(errorBody('validation_error', formatZodError(query.error)), 400)
  }
  const isActiveParam = c.req.query('isActive')
  const page = await findOutletList({
    db,
    organizationId: c.req.param('organizationId')!,
    limit: query.data.limit ?? 20,
    offset: query.data.offset ?? 0,
    search: query.data.search,
    isActive: isActiveParam === undefined ? undefined : isActiveParam === 'true',
  })
  return c.json(page)
})

outletRoutes.post('/', async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const parsed = CreateOutletRouteBodySchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const outlet = await createOutlet({
      db,
      organizationId: c.req.param('organizationId')!,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    return c.json(outlet, 201)
  } catch (err) {
    if (err instanceof RepositoryError) return repositoryErrorResponse(c, err)
    throw err
  }
})

outletRoutes.patch('/:outletId', async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const outletId = c.req.param('outletId')
  if (!z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }
  const parsed = UpdateOutletRouteBodySchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  if (!Object.values(parsed.data).some((value) => value !== undefined)) {
    return c.json(errorBody('validation_error', 'minimal satu field'), 400)
  }
  try {
    const outlet = await updateOutlet({
      db,
      organizationId: c.req.param('organizationId')!,
      outletId,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    if (!outlet) return c.json(errorBody('not_found', 'Outlet tidak ditemukan'), 404)
    return c.json(outlet)
  } catch (err) {
    if (err instanceof RepositoryError) return repositoryErrorResponse(c, err)
    throw err
  }
})

outletRoutes.post('/:outletId/logo', async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const organizationId = c.req.param('organizationId')!
  const outletId = c.req.param('outletId')
  if (!z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }
  const storage = resolveStorage(c)
  if (!storage) return c.json(errorBody('internal_error', 'Storage belum dikonfigurasi'), 503)

  const outlet = await findOutletById({ db, organizationId, outletId })
  if (!outlet) return c.json(errorBody('not_found', 'Outlet tidak ditemukan'), 404)

  let formBody: Record<string, unknown>
  try {
    formBody = await c.req.parseBody()
  } catch {
    return c.json(errorBody('validation_error', 'Payload multipart/form-data tidak valid'), 400)
  }
  const uploaded = formBody.file
  if (!(uploaded instanceof File)) {
    return c.json(errorBody('validation_error', 'File logo wajib diisi'), 400)
  }
  if (uploaded.size === 0) return c.json(errorBody('validation_error', 'File logo kosong'), 400)
  if (uploaded.size > LOGO_MAX_BYTES) {
    return c.json(errorBody('validation_error', 'Ukuran logo melebihi 2 MB'), 400)
  }

  const rawBytes = new Uint8Array(await uploaded.arrayBuffer())
  const detectedMime = detectAttachmentMimeType(rawBytes)
  if (!detectedMime || detectedMime === 'application/pdf') {
    return c.json(errorBody('validation_error', LOGO_MIME_ERROR), 400)
  }

  let prepared
  try {
    prepared = await prepareAttachmentPayload({
      fileName: uploaded.name.trim().split(/[/\\]/).pop()?.slice(0, 180) ?? 'logo',
      bytes: rawBytes,
      declaredMimeType: uploaded.type,
      images: c.env?.IMAGES,
    })
  } catch (error) {
    if (error instanceof AttachmentValidationError) {
      return c.json(errorBody('validation_error', error.message), 400)
    }
    throw error
  }
  if (prepared.mimeType !== 'image/webp' || prepared.sizeBytes > LOGO_MAX_BYTES) {
    return c.json(errorBody('validation_error', LOGO_MIME_ERROR), 400)
  }

  const objectKey = `outlets/${organizationId}/${outletId}/${crypto.randomUUID()}.webp`
  await storage.put(objectKey, prepared.bytes, {
    contentType: 'image/webp',
    customMetadata: { organizationId, outletId },
  })

  let result
  try {
    result = await updateOutletLogoObjectKey({
      db,
      organizationId,
      outletId,
      objectKey,
      actor: actorFromContext(c),
    })
  } catch (error) {
    await storage.delete(objectKey).catch(() => undefined)
    throw error
  }
  if (!result) {
    await storage.delete(objectKey).catch(() => undefined)
    return c.json(errorBody('not_found', 'Outlet tidak ditemukan'), 404)
  }
  if (result.previousLogoObjectKey) {
    await storage.delete(result.previousLogoObjectKey).catch(() => undefined)
  }
  return c.json(result.outlet)
})

outletRoutes.get('/:outletId/logo', async (c) => {
  const db = requireDatabase(c)
  if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  const outletId = c.req.param('outletId')
  if (!z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }
  const record = await findOutletLogoObjectKey({
    db,
    organizationId: c.req.param('organizationId')!,
    outletId,
  })
  if (!record?.logoObjectKey) return c.json(errorBody('not_found', 'Logo tidak ditemukan'), 404)

  const storage = resolveStorage(c)
  if (!storage) return c.json(errorBody('internal_error', 'Storage belum dikonfigurasi'), 503)
  const file = await storage.get(record.logoObjectKey)
  if (!file) return c.json(errorBody('not_found', 'Berkas logo tidak ditemukan'), 404)

  return new Response(file.body, {
    status: 200,
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, max-age=300',
    },
  })
})

function resolveStorage(c: Context<ApiEnv>) {
  return resolveAttachmentStorage(
    { RECEIPTS_BUCKET: c.env?.UPLOADS_BUCKET ?? c.env?.RECEIPTS_BUCKET },
    c.var.storage,
  )
}
