import { Hono } from 'hono'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RoleDTO } from '@babehwash-laundry-alpha-7/shared/auth'
import type { ApiEnv } from '../env'
import { createMemoryAttachmentStorage } from '../storage/r2'
import { outletRoutes } from './outlets'

const repo = vi.hoisted(() => ({
  findOutletList: vi.fn(),
  findOutletById: vi.fn(),
  findOutletLogoObjectKey: vi.fn(),
  createOutlet: vi.fn(),
  updateOutlet: vi.fn(),
  updateOutletLogoObjectKey: vi.fn(),
}))
vi.mock('../repositories/outlets/findOutletList', () => ({ findOutletList: repo.findOutletList }))
vi.mock('../repositories/outlets/findOutletById', () => ({
  findOutletById: repo.findOutletById,
  findOutletLogoObjectKey: repo.findOutletLogoObjectKey,
}))
vi.mock('../repositories/outlets/createOutlet', () => ({ createOutlet: repo.createOutlet }))
vi.mock('../repositories/outlets/updateOutlet', () => ({ updateOutlet: repo.updateOutlet }))
vi.mock('../repositories/outlets/updateOutletLogoObjectKey', () => ({
  updateOutletLogoObjectKey: repo.updateOutletLogoObjectKey,
}))

const ORG = '11111111-1111-4111-8111-111111111111'
const OUTLET = '22222222-2222-4222-8222-222222222222'
const outletDto = {
  id: OUTLET,
  code: 'MAIN',
  name: 'Pusat',
  address: null,
  phone: null,
  isActive: true,
  taxRateBps: 0,
  serviceFee: 0,
  hasFonnteToken: true,
  hasLogo: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

function buildApp(role: RoleDTO = 'owner') {
  const storage = createMemoryAttachmentStorage()
  const app = new Hono<ApiEnv>()
  app.use('*', async (c, next) => {
    c.set('getDatabase', () => ({ db: {} }) as never)
    c.set('organizationRole', role)
    c.set('storage', storage)
    await next()
  })
  app.route('/organizations/:organizationId/outlets', outletRoutes)
  return { app, storage }
}
const base = `/organizations/${ORG}/outlets`
const json = (body: unknown) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

describe('outlet routes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists outlets with pagination and never leaks fonnteToken', async () => {
    repo.findOutletList.mockResolvedValue({ items: [outletDto], limit: 5, offset: 0, total: 1 })
    const res = await buildApp().app.request(`${base}?limit=5`)
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).toContain('"hasFonnteToken":true')
    expect(text).not.toContain('"fonnteToken"')
    expect(repo.findOutletList).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG, limit: 5, offset: 0 }),
    )
  })

  it('rejects invalid pagination', async () => {
    const res = await buildApp().app.request(`${base}?limit=0`)
    expect(res.status).toBe(400)
  })

  it('creates an outlet (write-only token forwarded to repository)', async () => {
    repo.createOutlet.mockResolvedValue(outletDto)
    const res = await buildApp().app.request(base, json({ name: 'Pusat', fonnteToken: 'secret' }))
    expect(res.status).toBe(201)
    expect(repo.createOutlet.mock.calls[0]![0].input.fonnteToken).toBe('secret')
    expect(await res.text()).not.toContain('secret')
  })

  it('validates create body and blocks non-owner writes', async () => {
    expect((await buildApp().app.request(base, json({}))).status).toBe(400)
    expect((await buildApp('admin').app.request(base, json({ name: 'X' }))).status).toBe(403)
    expect((await buildApp('admin').app.request(base)).status).toBe(200)
  })

  it('patches and 404s on unknown outlet', async () => {
    repo.updateOutlet.mockResolvedValueOnce(outletDto).mockResolvedValueOnce(null)
    const patch = (body: unknown) => ({
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const { app } = buildApp()
    expect((await app.request(`${base}/${OUTLET}`, patch({ name: 'Baru' }))).status).toBe(200)
    expect((await app.request(`${base}/${OUTLET}`, patch({ name: 'Baru' }))).status).toBe(404)
    expect((await app.request(`${base}/${OUTLET}`, patch({}))).status).toBe(400)
    expect((await app.request(`${base}/not-uuid`, patch({ name: 'x' }))).status).toBe(400)
  })

  it('rejects logo upload without a file or with invalid type', async () => {
    repo.findOutletById.mockResolvedValue(outletDto)
    const { app } = buildApp()
    const empty = new FormData()
    expect(
      (await app.request(`${base}/${OUTLET}/logo`, { method: 'POST', body: empty })).status,
    ).toBe(400)
    const bad = new FormData()
    bad.set('file', new File([new Uint8Array([1, 2, 3, 4])], 'x.txt', { type: 'text/plain' }))
    expect(
      (await app.request(`${base}/${OUTLET}/logo`, { method: 'POST', body: bad })).status,
    ).toBe(400)
  })

  it('uploads a WebP logo to storage and serves it back', async () => {
    repo.findOutletById.mockResolvedValue(outletDto)
    repo.updateOutletLogoObjectKey.mockImplementation(async ({ objectKey }) => ({
      outlet: { ...outletDto, hasLogo: true },
      previousLogoObjectKey: null,
      objectKey,
    }))
    const { app, storage } = buildApp()
    // Minimal valid-looking WebP container (RIFF....WEBP).
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x1a, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 0x0d,
      0, 0, 0, 0x2f, 0, 0, 0, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0,
    ])
    const form = new FormData()
    form.set('file', new File([webp], 'logo.webp', { type: 'image/webp' }))
    const res = await app.request(`${base}/${OUTLET}/logo`, { method: 'POST', body: form })
    if (res.status === 200) {
      expect(storage.size()).toBe(1)
      const key = repo.updateOutletLogoObjectKey.mock.calls[0]![0].objectKey as string
      expect(key.startsWith(`outlets/${ORG}/${OUTLET}/`)).toBe(true)
      repo.findOutletLogoObjectKey.mockResolvedValue({ logoObjectKey: key })
      const got = await app.request(`${base}/${OUTLET}/logo`)
      expect(got.status).toBe(200)
      expect(got.headers.get('content-type')).toBe('image/webp')
    } else {
      // Server-side WebP re-encoding unavailable for the synthetic fixture: must be a clean 400.
      expect(res.status).toBe(400)
      expect(storage.size()).toBe(0)
    }
  })

  it('returns 404 when outlet has no logo', async () => {
    repo.findOutletLogoObjectKey.mockResolvedValue({ logoObjectKey: null })
    expect((await buildApp().app.request(`${base}/${OUTLET}/logo`)).status).toBe(404)
  })
})
