import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { laundryKeys, useLaundryScope } from '@/hooks/api/useLaundryMe'
import { laundryCall, type LaundryListQuery } from '@/services/laundry/client'
import { outletStore } from '@/stores/outlet'
import {
  ExtendedDeletionRequestPageSchema,
  ExtendedOrderDetailSchema,
  ExtendedOrderPageSchema,
  type AllOrderStatus,
  type DeletionRequestStatus,
  type PaymentStatus,
} from './orders-types'

export type ExtendedOrderListQuery = LaundryListQuery & {
  status?: AllOrderStatus
  paymentStatus?: PaymentStatus
  customerId?: string
  from?: string
  to?: string
}

/** Fetches paginated order summaries including extended status and balance fields. */
export function useExtendedOrderList(query: ExtendedOrderListQuery = {}) {
  const organizationId = useLaundryScope()
  const activeOutletId = useSelector(outletStore.activeOutletId)

  return useQuery({
    queryKey: [...laundryKeys.resource('orders', organizationId, activeOutletId), query] as const,
    enabled: Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () =>
      laundryCall({
        path: '/orders',
        query,
        schema: ExtendedOrderPageSchema,
      }),
  })
}

/** Fetches full order detail including item photo flags, payment history, and workflow steps. */
export function useExtendedOrderDetail(orderId: string | null | undefined) {
  const organizationId = useLaundryScope()
  const activeOutletId = useSelector(outletStore.activeOutletId)

  return useQuery({
    queryKey: [
      ...laundryKeys.resource('order', organizationId, activeOutletId),
      orderId ?? null,
    ] as const,
    enabled: Boolean(organizationId && orderId),
    queryFn: () =>
      laundryCall({
        path: `/orders/${orderId}`,
        schema: ExtendedOrderDetailSchema,
      }),
  })
}

export type ExtendedDeletionListQuery = LaundryListQuery & {
  status?: DeletionRequestStatus
}

/** Fetches paginated deletion requests for Owner/Admin review. */
export function useExtendedDeletionRequestList(
  query: ExtendedDeletionListQuery = {},
  enabled = true,
) {
  const organizationId = useLaundryScope()
  const activeOutletId = useSelector(outletStore.activeOutletId)

  return useQuery({
    queryKey: [
      ...laundryKeys.resource('deletion-requests', organizationId, activeOutletId),
      query,
    ] as const,
    enabled: enabled && Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () =>
      laundryCall({
        path: '/deletion-requests',
        query,
        schema: ExtendedDeletionRequestPageSchema,
      }),
  })
}

/** Fetches total pending deletion requests for Owner/Admin badge & KPI strip. */
export function usePendingDeletionCount(outletId?: string, enabled = true) {
  const organizationId = useLaundryScope()
  const activeOutletId = useSelector(outletStore.activeOutletId)

  return useQuery({
    queryKey: [
      ...laundryKeys.resource('deletion-requests-count', organizationId, activeOutletId),
      outletId ?? null,
    ] as const,
    enabled: enabled && Boolean(organizationId),
    queryFn: () =>
      laundryCall({
        path: '/deletion-requests',
        query: { status: 'pending', limit: 1, offset: 0, outletId },
        schema: ExtendedDeletionRequestPageSchema,
      }),
    select: (page) => page.total,
  })
}
