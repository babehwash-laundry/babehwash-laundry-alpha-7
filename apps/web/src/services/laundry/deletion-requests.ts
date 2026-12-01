import { DeletionRequestDTOSchema } from '@babehwash-laundry-alpha-7/shared/laundry'
import { laundryCall, looseRecordDTOSchema, pageOf, type LaundryListQuery } from './client'

export const DeletionRequestPageDTOSchema = pageOf(DeletionRequestDTOSchema)

export const getDeletionRequestList = (query: LaundryListQuery & { status?: string } = {}) =>
  laundryCall({ path: '/deletion-requests', query, schema: DeletionRequestPageDTOSchema })

export const resolveDeletionRequest = (id: string, body: { status: 'approved' | 'rejected' }) =>
  laundryCall({
    path: `/deletion-requests/${id}/resolve`,
    method: 'POST',
    body,
    schema: looseRecordDTOSchema,
  })
