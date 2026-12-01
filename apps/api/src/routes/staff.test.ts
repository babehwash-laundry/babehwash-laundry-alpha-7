import { Hono } from 'hono'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RoleDTO } from '@babehwash-laundry-alpha-7/shared/auth'
import { clearPrincipalCache, createDatabasePrincipalLookup, readPrincipalCache } from '../auth/jwt'
import { RepositoryError } from '../http/errors'
import type { ApiEnv } from '../env'
import { meRoutes } from './me'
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
  beforeEach(() => {
    vi.clearAllMocks()
    clearPrincipalCache()
  })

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

  it('invalidates principalCache on POST /staff/register-owner so next /me returns updated memberships', async () => {
    const cacheScope = 'staff-register-owner-test'
    let activeOrganizationId: string | null = null
    let membershipRows: Array<{
      organizationId: string
      role: 'owner' | 'admin'
      createdAt: Date
      organization: { id: string; name: string }
    }> = []

    const mockLookupDb = {
      query: {
        users: {
          findFirst: vi.fn(async () => ({
            id: USER,
            email: 'owner@example.com',
            fullName: 'Owner',
            avatarPreset: 'preset-01',
            avatarObjectKey: null,
            activeOrganizationId,
          })),
        },
        memberships: {
          findMany: vi.fn(async () => membershipRows),
        },
      },
    } as unknown as Parameters<typeof createDatabasePrincipalLookup>[0]

    const lookup = createDatabasePrincipalLookup(mockLookupDb, { cacheScope })

    repo.bootstrapOwnerOrganization.mockImplementation(async () => {
      activeOrganizationId = ORG
      membershipRows = [
        {
          organizationId: ORG,
          role: 'owner',
          createdAt: new Date('2026-01-01T00:00:00Z'),
          organization: { id: ORG, name: 'Babeh' },
        },
      ]
      return {
        organization: { id: ORG, name: 'Babeh' },
        outlet: { id: OUTLET },
        staff: staffDto,
      }
    })

    const app = new Hono<ApiEnv>()
    app.use('*', async (c, next) => {
      c.set('getDatabase', () => ({ db: {} }) as never)
      c.set('verifyAccessToken', async () => lookup({ userId: USER, email: 'owner@example.com' }))
      await next()
    })
    app.route('/', meRoutes)
    app.route('/staff', registerOwnerRoutes)

    const authHeaders = { Authorization: 'Bearer token' }

    const firstMeRes = await app.request('/me', { headers: authHeaders })
    expect(firstMeRes.status).toBe(200)
    const firstMeBody = (await firstMeRes.json()) as {
      memberships: unknown[]
      activeOrganizationId: string | null
    }
    expect(firstMeBody.memberships).toEqual([])
    expect(firstMeBody.activeOrganizationId).toBeNull()
    expect(readPrincipalCache(USER, { cacheScope })).not.toBeNull()

    const registerRes = await app.request(
      '/staff/register-owner',
      send('POST', { organizationName: 'Babeh', outletName: 'Pusat' }, authHeaders),
    )
    expect(registerRes.status).toBe(201)
    expect(readPrincipalCache(USER, { cacheScope })).toBeNull()

    const nextMeRes = await app.request('/me', { headers: authHeaders })
    expect(nextMeRes.status).toBe(200)
    const nextMeBody = (await nextMeRes.json()) as {
      memberships: Array<{ organizationId: string; organizationName: string; role: string }>
      activeOrganizationId: string | null
    }
    expect(nextMeBody.activeOrganizationId).toBe(ORG)
    expect(nextMeBody.memberships).toEqual([
      {
        organizationId: ORG,
        organizationName: 'Babeh',
        role: 'owner',
      },
    ])
  })

  it('invalidates principalCache for staff.userId after POST / and PATCH /:staffId', async () => {
    const cacheScope = 'staff-mutations-test'
    const mockLookupDb = {
      query: {
        users: {
          findFirst: vi.fn(async () => ({
            id: USER,
            email: 'kasir@example.com',
            fullName: 'Kasir',
            avatarPreset: 'preset-01',
            avatarObjectKey: null,
            activeOrganizationId: ORG,
          })),
        },
        memberships: {
          findMany: vi.fn(async () => [
            {
              organizationId: ORG,
              role: 'admin',
              createdAt: new Date('2026-01-01T00:00:00Z'),
              organization: { id: ORG, name: 'Babeh' },
            },
          ]),
        },
      },
    } as unknown as Parameters<typeof createDatabasePrincipalLookup>[0]

    const lookup = createDatabasePrincipalLookup(mockLookupDb, { cacheScope })

    await lookup({ userId: USER, email: 'kasir@example.com' })
    expect(readPrincipalCache(USER, { cacheScope })).not.toBeNull()

    repo.createStaffProfile.mockResolvedValueOnce(staffDto)
    const createRes = await buildApp().request(
      base,
      send('POST', {
        fullName: 'Kasir',
        email: 'kasir@example.com',
        password: 'password123',
        role: 'cashier',
        outletId: OUTLET,
      }),
    )
    expect(createRes.status).toBe(201)
    expect(readPrincipalCache(USER, { cacheScope })).toBeNull()

    await lookup({ userId: USER, email: 'kasir@example.com' })
    expect(readPrincipalCache(USER, { cacheScope })).not.toBeNull()

    repo.updateStaffProfile.mockResolvedValueOnce(staffDto)
    const patchRes = await buildApp().request(
      `${base}/${STAFF}`,
      send('PATCH', { role: 'courier' }),
    )
    expect(patchRes.status).toBe(200)
    expect(readPrincipalCache(USER, { cacheScope })).toBeNull()
  })
})
