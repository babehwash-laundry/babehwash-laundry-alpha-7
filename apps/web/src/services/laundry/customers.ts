import {
  CreateCustomerBodyDTOSchema,
  CustomerDTOSchema,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { z } from 'zod/v4-mini'
import { laundryCall, pageOf, type LaundryListQuery } from './client'

export type CreateCustomerBodyDTO = z.infer<typeof CreateCustomerBodyDTOSchema>

export const CustomerPageDTOSchema = pageOf(CustomerDTOSchema)

export const getCustomerList = (query: LaundryListQuery = {}) =>
  laundryCall({ path: '/customers', query, schema: CustomerPageDTOSchema })

export const createCustomer = (body: CreateCustomerBodyDTO) =>
  laundryCall({ path: '/customers', method: 'POST', body, schema: CustomerDTOSchema })

export const updateCustomer = (id: string, body: Partial<CreateCustomerBodyDTO>) =>
  laundryCall({ path: `/customers/${id}`, method: 'PATCH', body, schema: CustomerDTOSchema })

export { CreateCustomerBodyDTOSchema }
export const CustomerListDTOSchema = z.array(CustomerDTOSchema)
