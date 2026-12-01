import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { outlets } from '../../db/schema'
import { toOutletDTO, type OutletResponseDTO } from './outletTypes'

export async function findOutletById({
  db,
  organizationId,
  outletId,
}: {
  db: Database
  organizationId: string
  outletId: string
}): Promise<OutletResponseDTO | null> {
  const row = await db.query.outlets.findFirst({
    where: and(eq(outlets.id, outletId), eq(outlets.organizationId, organizationId)),
  })
  return row ? toOutletDTO(row) : null
}

/** Returns the stored R2 logo object key (internal only, never exposed in JSON). */
export async function findOutletLogoObjectKey({
  db,
  organizationId,
  outletId,
}: {
  db: Database
  organizationId: string
  outletId: string
}): Promise<{ logoObjectKey: string | null } | null> {
  const row = await db.query.outlets.findFirst({
    where: and(eq(outlets.id, outletId), eq(outlets.organizationId, organizationId)),
    columns: { logoObjectKey: true },
  })
  return row ?? null
}
