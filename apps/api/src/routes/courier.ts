import { and, eq } from 'drizzle-orm'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { Database } from '../db/client'
import { courierTasks } from '../db/schema'
import type { ApiEnv } from '../env'
import { errorBody, formatZodError } from '../http/errors'
import { requireWritableMember } from '../middleware/auth'
import { createCourierTask } from '../repositories/courier/createCourierTask'
import { findCourierTaskList } from '../repositories/courier/findCourierTaskList'
import { updateCourierProofObjectKey } from '../repositories/courier/updateCourierProofObjectKey'
import { updateCourierTaskStatus } from '../repositories/courier/updateCourierTaskStatus'
import {
  createAttachmentObjectKey,
  resolveAttachmentStorage,
  type AttachmentStorage,
} from '../storage/r2'
import {
  AttachmentValidationError,
  detectAttachmentMimeType,
  prepareAttachmentPayload,
} from '../storage/webp'
import { actorFromContext } from './core'
import { parsePagination } from './production'

export type CourierRouteDeps = {
  findCourierTaskList: typeof findCourierTaskList
  createCourierTask: typeof createCourierTask
  updateCourierTaskStatus: typeof updateCourierTaskStatus
  updateCourierProofObjectKey: typeof updateCourierProofObjectKey
  storage?: AttachmentStorage
}

const defaultDeps: CourierRouteDeps = {
  findCourierTaskList,
  createCourierTask,
  updateCourierTaskStatus,
  updateCourierProofObjectKey,
}

const TASK_STATUS_LIST = [
  'pending',
  'assigned',
  'on_the_way',
  'done',
  'failed',
  'cancelled',
] as const
const TASK_TYPE_LIST = ['pickup', 'delivery'] as const

const ListParamsSchema = z.object({
  status: z.optional(z.enum(TASK_STATUS_LIST)),
  taskType: z.optional(z.enum(TASK_TYPE_LIST)),
  outletId: z.optional(z.uuid()),
  courierUserId: z.optional(z.uuid()),
})
const CreateTaskBodySchema = z.object({
  orderId: z.uuid(),
  taskType: z.enum(TASK_TYPE_LIST),
  courierUserId: z.optional(z.nullable(z.uuid())),
  address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  note: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  scheduledAt: z.optional(z.nullable(z.iso.datetime({ offset: true }))),
})
const UpdateStatusBodySchema = z.object({
  status: z.enum(TASK_STATUS_LIST),
  note: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
})

const PROOF_ERROR = 'Format foto bukti harus JPEG, PNG, atau WebP'

function resolveDb(c: Context<ApiEnv>): Database | null {
  return c.get('getDatabase')()?.db ?? null
}

/** Courier routes, mounted under `/organizations/:organizationId/courier`. */
export function createCourierRoutes(deps: CourierRouteDeps = defaultDeps) {
  const routes = new Hono<ApiEnv>()
  const dbMissing = (c: Context<ApiEnv>) =>
    c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)

  routes.get('/tasks', async (c) => {
    const parsed = ListParamsSchema.safeParse({
      status: c.req.query('status'),
      taskType: c.req.query('taskType'),
      outletId: c.req.query('outletId'),
      courierUserId: c.req.query('courierUserId'),
    })
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    const db = resolveDb(c)
    if (!db) return dbMissing(c)
    const page = await deps.findCourierTaskList({
      db,
      organizationId: c.req.param('organizationId')!,
      ...parsed.data,
      ...parsePagination(c.req.query()),
    })
    return c.json(page)
  })

  routes.post('/tasks', requireWritableMember(), async (c) => {
    const parsed = CreateTaskBodySchema.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    const db = resolveDb(c)
    if (!db) return dbMissing(c)
    const { scheduledAt, ...rest } = parsed.data
    const task = await deps.createCourierTask({
      db,
      organizationId: c.req.param('organizationId')!,
      input: { ...rest, scheduledAt: scheduledAt ? new Date(scheduledAt) : null },
      actor: actorFromContext(c),
    })
    if (!task) return c.json(errorBody('not_found', 'Pesanan tidak ditemukan'), 404)
    return c.json(task, 201)
  })

  routes.patch('/tasks/:taskId/status', requireWritableMember(), async (c) => {
    const taskId = c.req.param('taskId')
    if (!z.uuid().safeParse(taskId).success) {
      return c.json(errorBody('validation_error', 'taskId: uuid tidak valid'), 400)
    }
    const parsed = UpdateStatusBodySchema.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    const db = resolveDb(c)
    if (!db) return dbMissing(c)
    const result = await deps.updateCourierTaskStatus({
      db,
      organizationId: c.req.param('organizationId')!,
      taskId,
      status: parsed.data.status,
      note: parsed.data.note,
      actor: actorFromContext(c),
    })
    if (!result.ok) {
      return result.reason === 'not_found'
        ? c.json(errorBody('not_found', 'Tugas kurir tidak ditemukan'), 404)
        : c.json(errorBody('conflict', 'Perubahan status tugas tidak diizinkan'), 409)
    }
    return c.json(result.task)
  })

  routes.put('/tasks/:taskId/proof', requireWritableMember(), async (c) => {
    const taskId = c.req.param('taskId')
    const organizationId = c.req.param('organizationId')!
    if (!z.uuid().safeParse(taskId).success) {
      return c.json(errorBody('validation_error', 'taskId: uuid tidak valid'), 400)
    }
    const storage = resolveAttachmentStorage(c.env, deps.storage ?? c.get('storage'))
    if (!storage) return c.json(errorBody('storage_unavailable', 'Penyimpanan belum tersedia'), 503)
    const db = resolveDb(c)
    if (!db) return dbMissing(c)

    const form = await c.req.formData().catch(() => null)
    const uploaded = form?.get('file')
    if (!uploaded || typeof uploaded === 'string') {
      return c.json(errorBody('validation_error', 'file: foto bukti wajib diunggah'), 400)
    }

    const rawBytes = new Uint8Array(await uploaded.arrayBuffer())
    const detected = detectAttachmentMimeType(rawBytes)
    if (!detected || !detected.startsWith('image/')) {
      return c.json(errorBody('validation_error', PROOF_ERROR), 400)
    }

    let prepared
    try {
      prepared = await prepareAttachmentPayload({
        fileName: uploaded.name.trim().split(/[/\\]/).pop()?.slice(0, 180) ?? 'proof',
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

    const objectKey = createAttachmentObjectKey({
      organizationId,
      transactionId: taskId,
      mimeType: 'image/webp',
    })
    await storage.put(objectKey, prepared.bytes, { contentType: 'image/webp' })

    let result
    try {
      result = await deps.updateCourierProofObjectKey({
        db,
        organizationId,
        taskId,
        objectKey,
        actor: actorFromContext(c),
      })
    } catch (error) {
      await storage.delete(objectKey).catch(() => undefined)
      throw error
    }
    if (!result) {
      await storage.delete(objectKey).catch(() => undefined)
      return c.json(errorBody('not_found', 'Tugas kurir tidak ditemukan'), 404)
    }
    if (result.previousObjectKey && result.previousObjectKey !== objectKey) {
      await storage.delete(result.previousObjectKey).catch(() => undefined)
    }
    return c.json(result.task)
  })

  routes.get('/tasks/:taskId/proof', async (c) => {
    const taskId = c.req.param('taskId')
    if (!z.uuid().safeParse(taskId).success) {
      return c.json(errorBody('validation_error', 'taskId: uuid tidak valid'), 400)
    }
    const organizationId = c.req.param('organizationId')!
    // Keys are organization-scoped; resolve via the task list to avoid exposing other tenants.
    const db = resolveDb(c)
    const storage = resolveAttachmentStorage(c.env, deps.storage ?? c.get('storage'))
    if (!db || !storage)
      return c.json(errorBody('storage_unavailable', 'Penyimpanan belum tersedia'), 503)
    const rowList = await db
      .select({ key: courierTasks.proofObjectKey })
      .from(courierTasks)
      .where(and(eq(courierTasks.id, taskId), eq(courierTasks.organizationId, organizationId)))
      .limit(1)
    const key = rowList[0]?.key
    if (!key) return c.json(errorBody('not_found', 'Foto bukti tidak ditemukan'), 404)
    const object = await storage.get(key)
    if (!object) return c.json(errorBody('not_found', 'Foto bukti tidak ditemukan'), 404)
    return new Response(object.body, {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=300' },
    })
  })

  return routes
}

export const courierRoutes = createCourierRoutes()
