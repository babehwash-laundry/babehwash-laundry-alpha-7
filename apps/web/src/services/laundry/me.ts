import { MeResponseDTOSchema, mePath } from '@babehwash-laundry-alpha-7/shared/auth'
import { StaffRoleDTOSchema } from '@babehwash-laundry-alpha-7/shared/laundry'
import { z } from 'zod/v4-mini'
import { getApiBaseUrl } from '@/lib/api'
import { apiCall } from '@/services/http'

export const MeStaffProfileDTOSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  userId: z.string(),
  outletId: z.nullable(z.string()),
  role: StaffRoleDTOSchema,
  isActive: z.boolean(),
})

export const MeOutletDTOSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  code: z.string(),
  name: z.string(),
  address: z.nullable(z.string()),
  phone: z.nullable(z.string()),
  isActive: z.boolean(),
})

/** `/me` extended with operational staff profiles and accessible outlets. */
export const LaundryMeResponseDTOSchema = z.extend(MeResponseDTOSchema, {
  staffProfiles: z._default(z.array(MeStaffProfileDTOSchema), []),
  outlets: z._default(z.array(MeOutletDTOSchema), []),
})

export type MeStaffProfileDTO = z.infer<typeof MeStaffProfileDTOSchema>
export type MeOutletDTO = z.infer<typeof MeOutletDTOSchema>
export type LaundryMeResponseDTO = z.infer<typeof LaundryMeResponseDTOSchema>

export async function getLaundryMe(): Promise<LaundryMeResponseDTO> {
  return await apiCall({ url: `${getApiBaseUrl()}${mePath}`, schema: LaundryMeResponseDTOSchema })
}
