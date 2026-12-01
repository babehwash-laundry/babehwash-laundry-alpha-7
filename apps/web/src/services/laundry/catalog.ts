import {
  FragranceDTOSchema,
  MasterItemDTOSchema,
  ServiceDTOSchema,
  VoucherDTOSchema,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { z, type ZodMiniType } from 'zod/v4-mini'
import { laundryCall, looseRecordDTOSchema, pageOf, type LaundryListQuery } from './client'

function crud<TSchema extends ZodMiniType>(basePath: string, schema: TSchema) {
  const pageDTOSchema = pageOf(schema)
  return {
    pageDTOSchema,
    list: (query: LaundryListQuery = {}) =>
      laundryCall({ path: basePath, query, schema: pageDTOSchema }),
    get: (id: string) => laundryCall({ path: `${basePath}/${id}`, schema }),
    create: (body: unknown) => laundryCall({ path: basePath, method: 'POST', body, schema }),
    update: (id: string, body: unknown) =>
      laundryCall({ path: `${basePath}/${id}`, method: 'PATCH', body, schema }),
    remove: (id: string) =>
      laundryCall({
        path: `${basePath}/${id}`,
        method: 'DELETE',
        schema: z.optional(z.nullable(z.unknown())),
      }),
  }
}

export const serviceApi = crud('/catalog/services', ServiceDTOSchema)
export const fragranceApi = crud('/catalog/fragrances', FragranceDTOSchema)
export const masterItemApi = crud('/catalog/master-items', MasterItemDTOSchema)
export const paymentMethodApi = crud('/catalog/payment-methods', looseRecordDTOSchema)
export const voucherApi = crud('/catalog/vouchers', VoucherDTOSchema)

export type ValidateVoucherBodyDTO = {
  code: string
  subtotal: number
  outletId?: string | null
}

export const validateVoucher = (body: ValidateVoucherBodyDTO) =>
  laundryCall({
    path: '/catalog/vouchers/validate',
    method: 'POST',
    body,
    schema: looseRecordDTOSchema,
  })
