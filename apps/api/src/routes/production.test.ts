import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import type { ApiEnv } from '../env'
import { resolveOrderStatusAfterSteps } from '../repositories/production/resolveOrderStatus'
import { toPublicTrackingDTO } from '../repositories/production/findPublicTracking'
import { isCourierStatusTransitionAllowed } from '../repositories/courier/updateCourierTaskStatus'
import { createPublicTrackRoutes } from './public-track'
import { createProductionRoutes, type ProductionRouteDeps } from './production'

const stepList = (done: boolean[]) => done.map((isDone) => ({ isRequired: true, isDone }))

describe('resolveOrderStatusAfterSteps', () => {
  it('moves to in_production when first step is done', () => {
    expect(
      resolveOrderStatusAfterSteps({
        currentStatus: 'received',
        stepList: stepList([true, false]),
        hasDeliveryTask: false,
      }),
    ).toBe('in_production')
  })
  it('goes ready_for_pickup when all required done', () => {
    expect(
      resolveOrderStatusAfterSteps({
        currentStatus: 'in_production',
        stepList: [...stepList([true, true]), { isRequired: false, isDone: false }],
        hasDeliveryTask: false,
      }),
    ).toBe('ready_for_pickup')
  })
  it('goes ready_for_delivery when delivery task exists', () => {
    expect(
      resolveOrderStatusAfterSteps({
        currentStatus: 'in_production',
        stepList: stepList([true]),
        hasDeliveryTask: true,
      }),
    ).toBe('ready_for_delivery')
  })
  it('reverts when a step is undone and keeps later statuses', () => {
    expect(
      resolveOrderStatusAfterSteps({
        currentStatus: 'ready_for_pickup',
        stepList: stepList([true, false]),
        hasDeliveryTask: false,
      }),
    ).toBe('in_production')
    expect(
      resolveOrderStatusAfterSteps({
        currentStatus: 'completed',
        stepList: stepList([false]),
        hasDeliveryTask: false,
      }),
    ).toBe('completed')
  })
})

describe('courier transitions', () => {
  it('blocks leaving terminal statuses', () => {
    expect(isCourierStatusTransitionAllowed('done', 'on_the_way')).toBe(false)
    expect(isCourierStatusTransitionAllowed('assigned', 'on_the_way')).toBe(true)
  })
})

describe('public tracking', () => {
  const dto = toPublicTrackingDTO({
    order: {
      orderNumber: 'BW-001',
      outletName: 'Outlet A',
      status: 'in_production',
      paymentStatus: 'paid',
      estimatedReadyAt: null,
    },
    serviceNameList: ['Cuci', 'Cuci'],
    stepRowList: [{ stepKey: 'wash', isDone: true, completedAt: new Date(0) }],
  })

  it('exposes only safe fields', () => {
    expect(Object.keys(dto).sort()).toEqual([
      'estimatedReadyAt',
      'orderNumber',
      'outletName',
      'paymentStatus',
      'serviceNameList',
      'status',
      'stepList',
    ])
    expect(JSON.stringify(dto)).not.toMatch(/phone|email|address|customer/i)
    expect(dto.serviceNameList).toEqual(['Cuci'])
  })

  it('serves it without auth and 404s unknown orders', async () => {
    const routes = createPublicTrackRoutes({
      findPublicTracking: async ({ orderNumber }) => (orderNumber === 'BW-001' ? dto : null),
    })
    const app = new Hono<ApiEnv>()
    app.use('*', async (c, next) => {
      c.set('getDatabase', () => ({ db: {} }) as never)
      await next()
    })
    app.route('/public/track', routes)
    const ok = await app.request('/public/track/BW-001')
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual(JSON.parse(JSON.stringify(dto)))
    expect((await app.request('/public/track/NOPE')).status).toBe(404)
  })
})

describe('production routes', () => {
  const deps = {
    toggleProductionStep: async (input: { isDone: boolean }) => ({
      step: { isDone: input.isDone },
      orderStatus: 'ready_for_pickup',
      previousOrderStatus: 'in_production',
    }),
  } as unknown as ProductionRouteDeps
  const app = new Hono<ApiEnv>()
  app.use('*', async (c, next) => {
    c.set('getDatabase', () => ({ db: {} }) as never)
    c.set('organizationRole', 'admin')
    c.set('principal', { user: { id: 'u', email: 'a@b.c', fullName: 'A' } } as never)
    await next()
  })
  app.route('/organizations/:organizationId/production', createProductionRoutes(deps))
  const id = '11111111-1111-4111-8111-111111111111'

  it('toggles a step and reports order status', async () => {
    const res = await app.request(`/organizations/${id}/production/orders/${id}/steps/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isDone: true }),
    })
    expect(res.status).toBe(200)
    expect((await res.json()) as { orderStatus: string }).toMatchObject({
      orderStatus: 'ready_for_pickup',
    })
  })
  it('rejects invalid body', async () => {
    const res = await app.request(`/organizations/${id}/production/orders/${id}/steps/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    })
    expect(res.status).toBe(400)
  })
})
