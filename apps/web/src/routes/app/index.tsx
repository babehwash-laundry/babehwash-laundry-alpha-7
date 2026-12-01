import { useSelector } from '@legendapp/state/react'
import { createFileRoute } from '@tanstack/react-router'
import { DashboardSkeleton } from '@/components/dashboard/dashboard-skeleton'
import { OwnerDashboard } from '@/components/dashboard/owner-dashboard'
import {
  CashierDashboard,
  CourierDashboard,
  WorkshopDashboard,
} from '@/components/dashboard/role-dashboards'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import { activeRole, activeStaffRole } from '@/lib/access'
import { useAppProfile } from '@/lib/use-app-profile'
import { outletStore } from '@/stores/outlet'

export const Route = createFileRoute('/app/')({
  head: () => ({
    meta: [{ title: 'Beranda · Babehwash Laundry Alpha 7' }],
  }),
  component: AdaptiveDashboardPage,
})

function AdaptiveDashboardPage() {
  const { me } = useAppProfile()
  const { data: laundryMe, isPending: isLoadingLaundryMe } = useLaundryMe()
  const activeOutletId = useSelector(outletStore.activeOutletId)

  const orgName =
    me?.memberships.find((m) => m.organizationId === me.activeOrganizationId)?.organizationName ??
    'BabehWash Laundry'
  const activeOutletName =
    laundryMe?.outlets.find((outlet) => outlet.id === activeOutletId)?.name ?? orgName

  if (isLoadingLaundryMe) {
    return <DashboardSkeleton />
  }

  const orgRole = activeRole(me)
  const staffRole = activeStaffRole(laundryMe?.staffProfiles, orgRole)

  if (staffRole === 'cashier') {
    return <CashierDashboard outletName={activeOutletName} />
  }
  if (staffRole === 'workshop') {
    return <WorkshopDashboard outletName={activeOutletName} />
  }
  if (staffRole === 'courier') {
    return <CourierDashboard outletName={activeOutletName} />
  }

  return <OwnerDashboard outletName={activeOutletName} />
}
