import { useSelector } from '@legendapp/state/react'
import { useQuery } from '@tanstack/react-query'
import { getLaundryMe } from '@/services/laundry/me'
import { profileStore } from '@/stores/profile'

export const laundryKeys = {
  all: ['laundry'] as const,
  me: (userId: string | null) => ['laundry', 'me', userId] as const,
  resource: (name: string, organizationId: string | null, outletId: string | null) =>
    ['laundry', name, organizationId, outletId] as const,
}

/** `/me` with operational staff profiles and accessible outlets. */
export function useLaundryMe() {
  const profile = useSelector(profileStore.current)
  const userId = profile?.me.user.id ?? null
  return useQuery({
    queryKey: laundryKeys.me(userId),
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: getLaundryMe,
  })
}

/** Organization + outlet scope shared by all laundry queries. */
export function useLaundryScope() {
  const profile = useSelector(profileStore.current)
  return profile?.me.activeOrganizationId ?? null
}
