import {
  StaffProfileDTOSchema,
  type CreateStaffBodyDTO,
  type StaffRoleDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'
import { z } from 'zod/v4-mini'
import { laundryCall, looseRecordDTOSchema, pageOf, type LaundryListQuery } from './client'

export const StaffPageDTOSchema = pageOf(StaffProfileDTOSchema)

export type StaffListQuery = LaundryListQuery & { role?: StaffRoleDTO }

export const getStaffList = (query: StaffListQuery = {}) =>
  laundryCall({ path: '/staff', query, schema: StaffPageDTOSchema })

export const createStaff = (body: CreateStaffBodyDTO) =>
  laundryCall({ path: '/staff', method: 'POST', body, schema: StaffProfileDTOSchema })

export type UpdateStaffBodyDTO = {
  fullName?: string
  role?: StaffRoleDTO
  outletId?: string | null
  isActive?: boolean
}

export const updateStaff = (staffId: string, body: UpdateStaffBodyDTO) =>
  laundryCall({ path: `/staff/${staffId}`, method: 'PATCH', body, schema: StaffProfileDTOSchema })

export const RegisterOwnerBodyDTOSchema = z.object({ organizationName: z.string() })

export const registerOwner = (body: unknown) =>
  laundryCall({
    path: '/staff/register-owner',
    method: 'POST',
    body,
    schema: looseRecordDTOSchema,
  })
