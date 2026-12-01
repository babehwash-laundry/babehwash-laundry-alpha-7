import type { Database } from '../../db/client'
import { fragrances } from '../../db/schema'
import type { AuditActor, DeleteResult, Page } from '../../db/types'
import type {
  CatalogListQuery,
  CreateSimpleCatalogInput,
  FragranceRecordDTO,
  UpdateSimpleCatalogInput,
} from './catalogTypes'
import { createSimpleCatalogOps } from './simpleCatalog'

const ops = createSimpleCatalogOps(fragrances, 'fragrance', 'Parfum')

export function findFragranceList(params: {
  db: Database
  organizationId: string
  query: CatalogListQuery
}): Promise<Page<FragranceRecordDTO>> {
  return ops.findList(params)
}

export function findFragranceById(params: {
  db: Database
  organizationId: string
  fragranceId: string
}): Promise<FragranceRecordDTO | null> {
  return ops.findById({
    db: params.db,
    organizationId: params.organizationId,
    id: params.fragranceId,
  })
}

export function createFragrance(params: {
  db: Database
  organizationId: string
  input: CreateSimpleCatalogInput
  actor?: AuditActor | undefined
}): Promise<FragranceRecordDTO> {
  return ops.create(params)
}

export function updateFragrance(params: {
  db: Database
  organizationId: string
  fragranceId: string
  input: UpdateSimpleCatalogInput
  actor?: AuditActor | undefined
}): Promise<FragranceRecordDTO | null> {
  return ops.update({
    db: params.db,
    organizationId: params.organizationId,
    id: params.fragranceId,
    input: params.input,
    actor: params.actor,
  })
}

export function deleteFragrance(params: {
  db: Database
  organizationId: string
  fragranceId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  return ops.remove({
    db: params.db,
    organizationId: params.organizationId,
    id: params.fragranceId,
    actor: params.actor,
  })
}
