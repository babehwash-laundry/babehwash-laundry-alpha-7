import { Hono } from 'hono'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RoleDTO } from '@babehwash-laundry-alpha-7/shared/auth'
import { RepositoryError } from '../http/errors'
import type { ApiEnv } from '../env'
import { registerOwnerRoutes, staffRoutes } from './staff'

const repo = vi.hoisted(() => ({
  findStaffList: vi.fn(),
  createStaffProfile: vi.fn(),
  updateStaffProfile: vi.fn(),
  bootstrapOwnerOrganization: vi.fn(),
}))
vi.mock('../repositories/staff/findStaffList', () => ({ findStaffList: repo.findStaffList }))
vi.mock('../repositories/staff/createStaffProfile', () => ({
  createStaffProfile: repo.createStaffProfile,
}))
vi.mock('../repositories/staff/updateStaffProfile', () => ({
  updateStaffProfile: repo.updateStaffProfile,
}))
vi.mock('../repositories/staff/bootstrapOwnerOrganization', () => ({
  bootstrapOwnerOrganization: repo.bootstrapOwnerOrganization,
}))

const ORG = '11111111-1111-4111-8111-111111111111'
const OUTLET = '22222222-2222-4222-8222-222222222222'
const STAFF = '33333333-3333-4333-8333-333333333333'
const USER = '44444444-4444-4444-8444-444444444444'
const staffDto = {
  id: STAFF,
  userId: USER,
  email: 'kasir@example.com',
  fullName: 'Kasir',
  role: 'cashier',
  outletId: OUTLET,
  isActive: true,
}

function buildApp(role: RoleDTO = 'owner') {
  const app = new Hono<ApiEnv>()
  app.use('*', async (c, next) => {
    c.set('getDatabase', () => ({ db: {} }) as never)
    c.set('organizationRole', role)
    c.set('verifyAccessToken', async () => ({
      user: {
        id: USER,
        email: 'owner@example.com',
        fullName: 'Owner',
        avatarPreset: 'preset-01',
        hasCustomAvatar: false,
        avatarUrl: null,
      },
      memberships: [],
      activeOrganizationId: null,
    }))
    await next()
  })
  app.route('/organizations/:organizationId/staff', staffRoutes)
  app.route('/staff', registerOwnerRoutes)
  return app
}
const base = `/organizations/${ORG}/staff`
const send = (method: string, body: unknown, headers: Record<string, string> = {}) => ({
  method,
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

describe('staff routes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists staff filtered by outlet and role', async () => {
    repo.findStaffList.mockResolvedValue({ items: [staffDto], limit: 20, offset: 0, total: 1 })
    const res = await buildApp().request(`${base}?outletId=${OUTLET}&role=cashier`)
    expect(res.status).toBe(200)
    expect(repo.findStaffList).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG, outletId: OUTLET, role: 'cashier' }),
    )
    expect((await buildApp().request(`${base}?role=nope`)).status).toBe(400)
    expect((await buildApp().request(`${base}?outletId=x`)).status).toBe(400)
  })

  it('creates staff, validates body, maps conflicts and enforces owner-only writes', async () => {
    const body = {
      fullName: 'Kasir',
      email: 'kasir@example.com',
      password: 'password123',
      role: 'cashier',
      outletId: OUTLET,
    }
    repo.createStaffProfile.mockResolvedValueOnce(staffDto)
    expect((await buildApp().request(base, send('POST', body))).status).toBe(201)

    repo.createStaffProfile.mockRejectedValueOnce(new RepositoryError('conflict', 'Email'))
    expect((await buildApp().request(base, send('POST', body))).status).toBe(409)

    expect((await buildApp().request(base, send('POST', { ...body, role: 'x' }))).status).toBe(400)
    expect((await buildApp('admin').request(base, send('POST', body))).status).toBe(403)
  })

  it('updates staff and 404s when missing', async () => {
    repo.updateStaffProfile.mockResolvedValueOnce(staffDto).mockResolvedValueOnce(null)
    const app = buildApp()
    expect((await app.request(`${base}/${STAFF}`, send('PATCH', { role: 'courier' }))).status).toBe(
      200,
    )
    expect((await app.request(`${base}/${STAFF}`, send('PATCH', { isActive: false }))).status).toBe(
      404,
    )
    expect((await app.request(`${base}/${STAFF}`, send('PATCH', {}))).status).toBe(400)
  })

  it('registers an owner organization for the authenticated user', async () => {
    repo.bootstrapOwnerOrganization.mockResolvedValue({
      organization: { id: ORG, name: 'Babeh' },
      outlet: { id: OUTLET },
      staff: staffDto,
    })
    const app = buildApp()
    const body = { organizationName: 'Babeh', outletName: 'Pusat' }
    expect((await app.request('/staff/register-owner', send('POST', body))).status).toBe(401)
    const res = await app.request(
      '/staff/register-owner',
      send('POST', body, { Authorization: 'Bearer token' }),
    )
    expect(res.status).toBe(201)
    expect(repo.bootstrapOwnerOrganization.mock.calls[0]![0].user.id).toBe(USER)
    const bad = await app.request(
      '/staff/register-owner',
      send('POST', {}, { Authorization: 'Bearer token' }),
    )
    expect(bad.status).toBe(400)
  })
})
