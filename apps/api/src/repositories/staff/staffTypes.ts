import type { StaffProfileDTO, StaffRoleDTO } from '@babehwash-laundry-alpha-7/shared/laundry'

export type StaffPageDTO = {
  items: StaffProfileDTO[]
  limit: number
  offset: number
  total: number
}

/** Membership (app) role granted for each staff role. Only owners get `owner`; staff can write. */
export function membershipRoleForStaff(role: StaffRoleDTO): 'owner' | 'admin' {
  return role === 'owner' ? 'owner' : 'admin'
}

export function staffSnapshot(staff: StaffProfileDTO): Record<string, unknown> {
  return { ...staff }
}
