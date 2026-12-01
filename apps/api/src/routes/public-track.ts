import { Hono } from 'hono'
import type { ApiEnv } from '../env'
import { errorBody } from '../http/errors'
import { findPublicTracking } from '../repositories/production/findPublicTracking'

export type PublicTrackDeps = { findPublicTracking: typeof findPublicTracking }

/** Unauthenticated tracking, mounted at `/public/track`. Returns safe fields only (no customer PII). */
export function createPublicTrackRoutes(deps: PublicTrackDeps = { findPublicTracking }) {
  const routes = new Hono<ApiEnv>()

  routes.get('/:orderNumber', async (c) => {
    const orderNumber = c.req.param('orderNumber').trim()
    if (orderNumber.length === 0 || orderNumber.length > 64) {
      return c.json(errorBody('not_found', 'Pesanan tidak ditemukan'), 404)
    }
    const db = c.get('getDatabase')()?.db
    if (!db) return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)

    const tracking = await deps.findPublicTracking({ db, orderNumber })
    if (!tracking) return c.json(errorBody('not_found', 'Pesanan tidak ditemukan'), 404)
    return c.json(tracking)
  })

  return routes
}

export const publicTrackRoutes = createPublicTrackRoutes()
