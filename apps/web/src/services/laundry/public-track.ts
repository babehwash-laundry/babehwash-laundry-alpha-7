import { PublicTrackOrderDTOSchema } from '@babehwash-laundry-alpha-7/shared/laundry'
import { getApiBaseUrl } from '@/lib/api'
import { apiCall } from '@/services/http'

/** Public (unauthenticated) order tracking. */
export const getPublicTrackOrder = (orderNumber: string) =>
  apiCall({
    url: `${getApiBaseUrl()}/public/track/${encodeURIComponent(orderNumber)}`,
    schema: PublicTrackOrderDTOSchema,
  })
