import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import { Forbidden } from '@/components/auth/access'
import {
  FragrancesPanel,
  MasterItemsPanel,
  PaymentMethodsPanel,
  VouchersPanel,
} from '@/components/core-data/catalog-panels'
import {
  CoreDataTabBar,
  CoreDataToast,
  type CoreDataTabId,
  type CoreDataToastState,
} from '@/components/core-data/core-data-shared'
import { InventoryPanel } from '@/components/core-data/inventory-panel'
import { OutletsPanel } from '@/components/core-data/outlets-panel'
import { ServicesPanel } from '@/components/core-data/services-panel'
import { StaffPanel } from '@/components/core-data/staff-panel'
import { PageHeader } from '@/components/layout/page-header'
import { useLaundryMe } from '@/hooks/api/useLaundryMe'
import { activeStaffRole, canManageCoreData } from '@/lib/access'
import { useAppProfile } from '@/lib/use-app-profile'

export const Route = createFileRoute('/app/core-data')({
  head: () => ({ meta: [{ title: 'Data Inti · Babehwash Laundry Alpha 7' }] }),
  component: CoreDataPage,
})

function CoreDataPage() {
  const { role } = useAppProfile()
  const { data: laundryMe } = useLaundryMe()
  const staffRole = activeStaffRole(laundryMe?.staffProfiles, role)

  const [activeTab, setActiveTab] = useState<CoreDataTabId>('outlets')
  const [toast, setToast] = useState<CoreDataToastState | null>(null)

  const showToast = useCallback((tone: 'ok' | 'error', text: string) => {
    setToast({ id: Date.now(), tone, text })
  }, [])

  const dismissToast = useCallback(() => {
    setToast(null)
  }, [])

  const isAllowed = canManageCoreData(staffRole) || role === 'owner' || role === 'admin'
  if (!isAllowed) {
    return <Forbidden />
  }

  let activePanel
  switch (activeTab) {
    case 'outlets':
      activePanel = <OutletsPanel onToast={showToast} />
      break
    case 'services':
      activePanel = <ServicesPanel onToast={showToast} />
      break
    case 'fragrances':
      activePanel = <FragrancesPanel onToast={showToast} />
      break
    case 'master-items':
      activePanel = <MasterItemsPanel onToast={showToast} />
      break
    case 'inventory':
      activePanel = <InventoryPanel onToast={showToast} />
      break
    case 'payment-methods':
      activePanel = <PaymentMethodsPanel onToast={showToast} />
      break
    case 'vouchers':
      activePanel = <VouchersPanel onToast={showToast} />
      break
    case 'staff':
      activePanel = <StaffPanel onToast={showToast} />
      break
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <PageHeader
        title="Data Inti"
        description="Kelola outlet, layanan, parfum, item pakaian, stok bahan, metode pembayaran, voucher, dan akun karyawan."
      />

      <CoreDataTabBar activeTab={activeTab} onSelectTab={setActiveTab} />

      <section role="tabpanel" aria-label={`Tab ${activeTab}`} className="min-w-0">
        {activePanel}
      </section>

      <CoreDataToast toast={toast} onDismiss={dismissToast} />
    </div>
  )
}
