import type { Database } from '../../db/client'
import { masterItems } from '../../db/schema'
import type { AuditActor, DeleteResult, Page } from '../../db/types'
import type {
  CatalogListQuery,
  CreateSimpleCatalogInput,
  MasterItemRecordDTO,
  UpdateSimpleCatalogInput,
} from './catalogTypes'
import { createSimpleCatalogOps } from './simpleCatalog'

const ops = createSimpleCatalogOps(masterItems, 'master_item', 'Item master')

export function findMasterItemList(params: {
  db: Database
  organizationId: string
  query: CatalogListQuery
}): Promise<Page<MasterItemRecordDTO>> {
  return ops.findList(params)
}

export function findMasterItemById(params: {
  db: Database
  organizationId: string
  masterItemId: string
}): Promise<MasterItemRecordDTO | null> {
  return ops.findById({
    db: params.db,
    organizationId: params.organizationId,
    id: params.masterItemId,
  })
}

export function createMasterItem(params: {
  db: Database
  organizationId: string
  input: CreateSimpleCatalogInput
  actor?: AuditActor | undefined
}): Promise<MasterItemRecordDTO> {
  return ops.create(params)
}

export function updateMasterItem(params: {
  db: Database
  organizationId: string
  masterItemId: string
  input: UpdateSimpleCatalogInput
  actor?: AuditActor | undefined
}): Promise<MasterItemRecordDTO | null> {
  return ops.update({
    db: params.db,
    organizationId: params.organizationId,
    id: params.masterItemId,
    input: params.input,
    actor: params.actor,
  })
}

export function deleteMasterItem(params: {
  db: Database
  organizationId: string
  masterItemId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  return ops.remove({
    db: params.db,
    organizationId: params.organizationId,
    id: params.masterItemId,
    actor: params.actor,
  })
}
