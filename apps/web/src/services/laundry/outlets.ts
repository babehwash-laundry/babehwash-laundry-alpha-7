import {
  OutletDTOSchema,
  type CreateOutletBodyDTO,
  type UpdateOutletBodyDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { apiBlobCall, apiCall, resolveOrganizationEndpoint } from '@/services/http'
import { laundryCall, pageOf, type LaundryListQuery } from './client'

export const OutletPageDTOSchema = pageOf(OutletDTOSchema)

export const getOutletList = (query: LaundryListQuery = {}) =>
  laundryCall({ path: '/outlets', query, schema: OutletPageDTOSchema, skipOutletHeader: true })

export const createOutlet = (body: CreateOutletBodyDTO) =>
  laundryCall({ path: '/outlets', method: 'POST', body, schema: OutletDTOSchema })

export const updateOutlet = (outletId: string, body: UpdateOutletBodyDTO) =>
  laundryCall({ path: `/outlets/${outletId}`, method: 'PATCH', body, schema: OutletDTOSchema })

export async function uploadOutletLogo(outletId: string, file: File) {
  const body = new FormData()
  body.set('file', file)
  return await apiCall({
    url: resolveOrganizationEndpoint({ path: `/outlets/${outletId}/logo` }),
    schema: OutletDTOSchema,
    init: { method: 'POST', body },
  })
}

export async function getOutletLogoBlob(outletId: string) {
  return await apiBlobCall({
    url: resolveOrganizationEndpoint({ path: `/outlets/${outletId}/logo` }),
  })
}
