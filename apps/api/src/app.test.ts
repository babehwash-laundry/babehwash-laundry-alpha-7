import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-alpha-7/shared/auth'
import type { StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { createApp } from './app'
import { createMemoryRepository } from './db/memory-repository'
import type { ApiEnv } from './env'
import { requireStaffRole, resolveActiveOutletId } from './middleware/auth'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OUTLET_A = '22222222-2222-4222-8222-222222222222'
const OUTLET_B = '22222222-2222-4222-8222-222222222223'
const ORDER_ID = '33333333-3333-4333-8333-333333333333'
const STEP_ID = '44444444-4444-4444-8444-444444444444'
const TASK_ID = '55555555-5555-4555-8555-555555555555'
const REQUEST_ID = '66666666-6666-4666-8666-666666666666'

const OWNER_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const CASHIER_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
const WORKSHOP_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'
const COURIER_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4'
const INACTIVE_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5'
const NEW_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6'

function makePrincipal(input: {
  id: string
  email: string
  fullName: string
  orgRole?: RoleDTO | null
}): MeResponseDTO {
  return {
    user: {
      id: input.id,
      email: input.email,
      fullName: input.fullName,
      avatarPreset: 'preset-01',
      hasCustomAvatar: false,
      avatarUrl: '/avatars/preset-01.webp',
    },
    memberships: input.orgRole
      ? [
          {
            organizationId: ORG_ID,
            organizationName: 'BabehWash',
            role: input.orgRole,
          },
        ]
      : [],
    activeOrganizationId: input.orgRole ? ORG_ID : null,
  }
}

const principalsByToken: Record<string, MeResponseDTO> = {
  'owner-token': makePrincipal({
    id: OWNER_USER_ID,
    email: 'owner@babehwash.test',
    fullName: 'Owner Babeh',
    orgRole: 'owner',
  }),
  'cashier-token': makePrincipal({
    id: CASHIER_USER_ID,
    email: 'cashier@babehwash.test',
    fullName: 'Kasir A',
    orgRole: 'admin',
  }),
  'workshop-token': makePrincipal({
    id: WORKSHOP_USER_ID,
    email: 'workshop@babehwash.test',
    fullName: 'Produksi A',
    orgRole: 'admin',
  }),
  'courier-token': makePrincipal({
    id: COURIER_USER_ID,
    email: 'courier@babehwash.test',
    fullName: 'Kurir A',
    orgRole: 'admin',
  }),
  'inactive-token': makePrincipal({
    id: INACTIVE_USER_ID,
    email: 'inactive@babehwash.test',
    fullName: 'Staf Nonaktif',
    orgRole: 'admin',
  }),
  'new-user-token': makePrincipal({
    id: NEW_USER_ID,
    email: 'newowner@babehwash.test',
    fullName: 'Owner Baru',
    orgRole: null,
  }),
}

function createTestApp() {
  const repository = createMemoryRepository({
    members: [
      {
        organizationId: ORG_ID,
        userId: OWNER_USER_ID,
        email: 'owner@babehwash.test',
        fullName: 'Owner Babeh',
        role: 'owner',
      },
      {
        organizationId: ORG_ID,
        userId: CASHIER_USER_ID,
        email: 'cashier@babehwash.test',
        fullName: 'Kasir A',
        role: 'admin',
      },
      {
        organizationId: ORG_ID,
        userId: WORKSHOP_USER_ID,
        email: 'workshop@babehwash.test',
        fullName: 'Produksi A',
        role: 'admin',
      },
      {
        organizationId: ORG_ID,
        userId: COURIER_USER_ID,
        email: 'courier@babehwash.test',
        fullName: 'Kurir A',
        role: 'admin',
      },
      {
        organizationId: ORG_ID,
        userId: INACTIVE_USER_ID,
        email: 'inactive@babehwash.test',
        fullName: 'Staf Nonaktif',
        role: 'admin',
      },
    ],
    outlets: [
      {
        id: OUTLET_A,
        organizationId: ORG_ID,
        code: 'OUTA',
        name: 'Outlet A',
        hasFonnteToken: true,
      },
      { id: OUTLET_B, organizationId: ORG_ID, code: 'OUTB', name: 'Outlet B', hasLogo: true },
    ],
    staffProfiles: [
      { organizationId: ORG_ID, userId: OWNER_USER_ID, outletId: null, role: 'owner' },
      { organizationId: ORG_ID, userId: CASHIER_USER_ID, outletId: OUTLET_A, role: 'cashier' },
      { organizationId: ORG_ID, userId: WORKSHOP_USER_ID, outletId: OUTLET_A, role: 'workshop' },
      { organizationId: ORG_ID, userId: COURIER_USER_ID, outletId: OUTLET_A, role: 'courier' },
      {
        organizationId: ORG_ID,
        userId: INACTIVE_USER_ID,
        outletId: OUTLET_A,
        role: 'cashier',
        isActive: false,
      },
    ],
  })

  return createApp({
    repository,
    verifyAccessToken: async (token) => principalsByToken[token] ?? null,
  })
}

const orgBase = `/organizations/${ORG_ID}`

function authHeaders(token: string, extra?: Record<string, string>) {
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  }
}

describe('API wiring, /me staff context, and outlet RBAC middleware', () => {
  it('mounts public tracking without auth and owner registration with auth', async () => {
    const app = createTestApp()

    const health = await app.request('/health')
    expect(health.status).toBe(200)

    // Public tracking does not require Authorization (returns 503 because no live DB, not 401/404)
    const publicTrack = await app.request('/public/track/BW-OUTA-20261201-0001')
    expect(publicTrack.status).toBe(503)

    // Owner registration requires Bearer token
    const unauthRegister = await app.request('/staff/register-owner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationName: 'Baru', outletName: 'Pusat' }),
    })
    expect(unauthRegister.status).toBe(401)

    // Authenticated new user without org passes auth gate (reaches handler -> 503 without DB, not 401/403/404)
    const authRegister = await app.request('/staff/register-owner', {
      method: 'POST',
      headers: authHeaders('new-user-token', { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ organizationName: 'Baru', outletName: 'Pusat' }),
    })
    expect(authRegister.status).toBe(503)
  })

  it('enriches GET /me with active staffProfiles and accessible outlets per role', async () => {
    const app = createTestApp()

    // Owner gets all outlets in their organization
    const ownerRes = await app.request('/me', { headers: authHeaders('owner-token') })
    expect(ownerRes.status).toBe(200)
    const ownerJson = (await ownerRes.json()) as {
      user: { id: string }
      memberships: unknown[]
      activeOrganizationId: string | null
      staffProfiles: Array<{ role: StaffRoleDTO; outletId: string | null }>
      outlets: Array<{ id: string; code: string; hasFonnteToken: boolean }>
    }
    expect(ownerJson.user.id).toBe(OWNER_USER_ID)
    expect(ownerJson.activeOrganizationId).toBe(ORG_ID)
    expect(ownerJson.staffProfiles).toHaveLength(1)
    expect(ownerJson.staffProfiles[0]?.role).toBe('owner')
    expect(ownerJson.outlets.map((o) => o.id)).toEqual([OUTLET_A, OUTLET_B])

    // Cashier gets only their assigned outlet
    const cashierRes = await app.request('/me', { headers: authHeaders('cashier-token') })
    expect(cashierRes.status).toBe(200)
    const cashierJson = (await cashierRes.json()) as typeof ownerJson
    expect(cashierJson.staffProfiles).toHaveLength(1)
    expect(cashierJson.staffProfiles[0]?.role).toBe('cashier')
    expect(cashierJson.staffProfiles[0]?.outletId).toBe(OUTLET_A)
    expect(cashierJson.outlets.map((o) => o.id)).toEqual([OUTLET_A])

    // New user without org gets empty arrays
    const newUserRes = await app.request('/me', { headers: authHeaders('new-user-token') })
    expect(newUserRes.status).toBe(200)
    const newUserJson = (await newUserRes.json()) as typeof ownerJson
    expect(newUserJson.staffProfiles).toEqual([])
    expect(newUserJson.outlets).toEqual([])
  })

  it('mounts every Wave 2 sub-router under /organizations/:organizationId', async () => {
    const app = createTestApp()
    const owner = { headers: authHeaders('owner-token') }

    const endpoints = [
      `${orgBase}/outlets`,
      `${orgBase}/staff`,
      `${orgBase}/catalog/services`,
      `${orgBase}/inventory/items`,
      `${orgBase}/customers`,
      `${orgBase}/orders`,
      `${orgBase}/deletion-requests`,
      `${orgBase}/production/queue`,
      `${orgBase}/courier/tasks`,
    ]

    for (const path of endpoints) {
      const res = await app.request(path, owner)
      // Route is mounted and authorized (503 because memory repo doesn't provide Drizzle DB, never 404/401/403)
      expect(res.status, `Expected mounted route for ${path}`).toBe(503)
    }
  })

  it('blocks unauthorized cross-role access with 403', async () => {
    const app = createTestApp()
    const jsonPost = (token: string, body: unknown = {}) => ({
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    })
    const jsonPatch = (token: string, body: unknown = {}) => ({
      method: 'PATCH',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    })

    // Cashier blocked from owner/workshop/courier-only endpoints
    expect(
      (await app.request(`${orgBase}/outlets`, jsonPost('cashier-token', { name: 'X' }))).status,
    ).toBe(403)
    expect((await app.request(`${orgBase}/staff`, jsonPost('cashier-token', {}))).status).toBe(403)
    expect(
      (await app.request(`${orgBase}/catalog/services`, jsonPost('cashier-token', {}))).status,
    ).toBe(403)
    expect(
      (await app.request(`${orgBase}/inventory/items`, jsonPost('cashier-token', {}))).status,
    ).toBe(403)
    expect(
      (await app.request(`${orgBase}/deletion-requests`, { headers: authHeaders('cashier-token') }))
        .status,
    ).toBe(403)
    expect(
      (
        await app.request(
          `${orgBase}/deletion-requests/${REQUEST_ID}/resolve`,
          jsonPost('cashier-token', { status: 'approved' }),
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await app.request(
          `${orgBase}/production/orders/${ORDER_ID}/steps/${STEP_ID}`,
          jsonPatch('cashier-token', { isDone: true }),
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await app.request(
          `${orgBase}/courier/tasks/${TASK_ID}/status`,
          jsonPatch('cashier-token', { status: 'on_the_way' }),
        )
      ).status,
    ).toBe(403)

    // Cashier allowed on POS & dispatch endpoints (passes RBAC -> 503 no DB, not 403)
    expect(
      (await app.request(`${orgBase}/customers`, { headers: authHeaders('cashier-token') })).status,
    ).toBe(503)
    expect(
      (
        await app.request(
          `${orgBase}/catalog/vouchers/validate`,
          jsonPost('cashier-token', { code: 'PROMO', subtotal: 10000 }),
        )
      ).status,
    ).toBe(503)
    expect(
      (
        await app.request(
          `${orgBase}/courier/tasks`,
          jsonPost('cashier-token', { orderId: ORDER_ID, taskType: 'delivery' }),
        )
      ).status,
    ).toBe(503)

    // Workshop blocked from POS, courier, deletion requests
    expect(
      (await app.request(`${orgBase}/customers`, { headers: authHeaders('workshop-token') }))
        .status,
    ).toBe(403)
    expect((await app.request(`${orgBase}/orders`, jsonPost('workshop-token', {}))).status).toBe(
      403,
    )
    expect(
      (await app.request(`${orgBase}/courier/tasks`, { headers: authHeaders('workshop-token') }))
        .status,
    ).toBe(403)
    // Workshop allowed on production & inventory
    expect(
      (await app.request(`${orgBase}/production/queue`, { headers: authHeaders('workshop-token') }))
        .status,
    ).toBe(503)
    expect(
      (
        await app.request(
          `${orgBase}/production/orders/${ORDER_ID}/steps/${STEP_ID}`,
          jsonPatch('workshop-token', { isDone: true }),
        )
      ).status,
    ).toBe(503)
    expect(
      (await app.request(`${orgBase}/inventory/items`, { headers: authHeaders('workshop-token') }))
        .status,
    ).toBe(503)

    // Courier blocked from POS, production, inventory, task creation
    expect(
      (await app.request(`${orgBase}/customers`, { headers: authHeaders('courier-token') })).status,
    ).toBe(403)
    expect(
      (await app.request(`${orgBase}/production/queue`, { headers: authHeaders('courier-token') }))
        .status,
    ).toBe(403)
    expect(
      (await app.request(`${orgBase}/inventory/items`, { headers: authHeaders('courier-token') }))
        .status,
    ).toBe(403)
    expect(
      (await app.request(`${orgBase}/courier/tasks`, jsonPost('courier-token', {}))).status,
    ).toBe(403)
    // Courier allowed on courier task list & status update
    expect(
      (await app.request(`${orgBase}/courier/tasks`, { headers: authHeaders('courier-token') }))
        .status,
    ).toBe(503)
    expect(
      (
        await app.request(
          `${orgBase}/courier/tasks/${TASK_ID}/status`,
          jsonPatch('courier-token', { status: 'done' }),
        )
      ).status,
    ).toBe(503)

    // Inactive staff blocked everywhere
    expect(
      (await app.request(`${orgBase}/orders`, { headers: authHeaders('inactive-token') })).status,
    ).toBe(403)
  })

  it('blocks cross-outlet access for outlet-scoped staff while allowing owner override', async () => {
    const app = createTestApp()

    // Cashier assigned to OUTLET_A trying to access OUTLET_B via header, query, param, or body -> 403
    expect(
      (
        await app.request(`${orgBase}/orders`, {
          headers: authHeaders('cashier-token', { 'X-Outlet-Id': OUTLET_B }),
        })
      ).status,
    ).toBe(403)

    expect(
      (
        await app.request(`${orgBase}/orders?outletId=${OUTLET_B}`, {
          headers: authHeaders('cashier-token'),
        })
      ).status,
    ).toBe(403)

    expect(
      (
        await app.request(`${orgBase}/outlets/${OUTLET_B}/logo`, {
          headers: authHeaders('cashier-token'),
        })
      ).status,
    ).toBe(403)

    expect(
      (
        await app.request(`${orgBase}/orders`, {
          method: 'POST',
          headers: authHeaders('cashier-token', { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ outletId: OUTLET_B }),
        })
      ).status,
    ).toBe(403)

    // Same cashier accessing their own assigned OUTLET_A passes outlet guard (reaches handler -> 503 no DB)
    expect(
      (
        await app.request(`${orgBase}/orders?outletId=${OUTLET_A}`, {
          headers: authHeaders('cashier-token', { 'X-Outlet-Id': OUTLET_A }),
        })
      ).status,
    ).toBe(503)

    // Owner can access OUTLET_B via header or query
    expect(
      (
        await app.request(`${orgBase}/orders?outletId=${OUTLET_B}`, {
          headers: authHeaders('owner-token', { 'X-Outlet-Id': OUTLET_B }),
        })
      ).status,
    ).toBe(503)
  })

  it('resolveActiveOutletId locks staff to assigned outlet and lets owner switch via header/query', async () => {
    const repository = createMemoryRepository({
      staffProfiles: [
        { organizationId: ORG_ID, userId: OWNER_USER_ID, outletId: null, role: 'owner' },
        { organizationId: ORG_ID, userId: CASHIER_USER_ID, outletId: OUTLET_A, role: 'cashier' },
      ],
    })

    function buildProbeApp(principal: MeResponseDTO, orgRole: RoleDTO) {
      const probe = new Hono<ApiEnv>()
      probe.use('/organizations/:organizationId/*', async (c, next) => {
        c.set('principal', principal)
        c.set('organizationRole', orgRole)
        c.set('repository', repository)
        await next()
      })
      probe.get(
        '/organizations/:organizationId/active-outlet',
        requireStaffRole(['owner', 'cashier']),
        (c) => c.json({ activeOutletId: resolveActiveOutletId(c) }),
      )
      return probe
    }

    const ownerProbe = buildProbeApp(principalsByToken['owner-token']!, 'owner')
    expect(await (await ownerProbe.request(`${orgBase}/active-outlet`)).json()).toEqual({
      activeOutletId: null,
    })
    expect(
      await (
        await ownerProbe.request(`${orgBase}/active-outlet`, {
          headers: { 'X-Outlet-Id': OUTLET_B },
        })
      ).json(),
    ).toEqual({ activeOutletId: OUTLET_B })
    expect(
      await (await ownerProbe.request(`${orgBase}/active-outlet?outletId=${OUTLET_A}`)).json(),
    ).toEqual({ activeOutletId: OUTLET_A })

    const cashierProbe = buildProbeApp(principalsByToken['cashier-token']!, 'admin')
    expect(await (await cashierProbe.request(`${orgBase}/active-outlet`)).json()).toEqual({
      activeOutletId: OUTLET_A,
    })
  })
})
