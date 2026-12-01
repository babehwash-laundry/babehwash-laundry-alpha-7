import type { CourierTaskDTO } from '@babehwash-laundry-alpha-7/shared/laundry'
import { PackageCheckIcon, PlusIcon, TruckIcon } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { RadioCardGroup, type RadioCardOption } from '@/components/ui/radio-card-group'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  useCreateLaundryCourierTask,
  useLaundryCustomerList,
  useLaundryStaffList,
} from '@/hooks/api/useLaundryResources'
import type { CourierOrderMeta } from './courier-types'

const UNASSIGNED_COURIER = '__unassigned__'

const TASK_TYPE_OPTIONS: readonly RadioCardOption<'pickup' | 'delivery'>[] = [
  {
    value: 'pickup',
    label: 'Jemput Cucian',
    description: 'Ambil cucian dari lokasi pelanggan',
    icon: PackageCheckIcon,
    iconClassName: 'bg-capital-soft text-capital',
    activeClassName: 'has-data-checked:border-ring has-data-checked:bg-capital-soft/40',
  },
  {
    value: 'delivery',
    label: 'Antar Cucian',
    description: 'Kirim cucian selesai ke pelanggan',
    icon: TruckIcon,
    iconClassName: 'bg-income-soft text-income',
    activeClassName: 'has-data-checked:border-ring has-data-checked:bg-income-soft/40',
  },
]

export type CreateCourierTaskSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  orders: readonly CourierOrderMeta[]
  onCreated: (message: string) => void
  onError: (message: string) => void
}

export function CreateCourierTaskSheet({
  open,
  onOpenChange,
  orders,
  onCreated,
  onError,
}: CreateCourierTaskSheetProps) {
  const [orderId, setOrderId] = useState('')
  const [taskType, setTaskType] = useState<'pickup' | 'delivery'>('delivery')
  const [courierUserId, setCourierUserId] = useState<string>(UNASSIGNED_COURIER)
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const customerQuery = useLaundryCustomerList({ limit: 100 })
  const courierStaffQuery = useLaundryStaffList({ role: 'courier', limit: 100 })
  const createTask = useCreateLaundryCourierTask()

  const customerAddressByName = useMemo(() => {
    const map = new Map<string, string>()
    for (const customer of customerQuery.data?.items ?? []) {
      if (customer.address) {
        map.set(customer.fullName.trim().toLowerCase(), customer.address)
      }
    }
    return map
  }, [customerQuery.data?.items])

  const orderOptions: ComboboxOption[] = useMemo(
    () =>
      orders.map((order) => ({
        value: order.id,
        label: `${order.code} - ${order.customerName}`,
        keywords: [order.code, order.customerName],
      })),
    [orders],
  )

  const courierOptions: SelectOption<string>[] = useMemo(() => {
    const list: SelectOption<string>[] = [
      { value: UNASSIGNED_COURIER, label: 'Belum ditentukan (masuk antrean)' },
    ]
    for (const staff of courierStaffQuery.data?.items ?? []) {
      if (!staff.isActive) continue
      list.push({
        value: staff.userId,
        label: staff.fullName || staff.email,
      })
    }
    return list
  }, [courierStaffQuery.data?.items])

  const resetForm = () => {
    setOrderId('')
    setTaskType('delivery')
    setCourierUserId(UNASSIGNED_COURIER)
    setAddress('')
    setNote('')
    setFormError(null)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) resetForm()
    onOpenChange(nextOpen)
  }

  const handleSelectOrder = (nextOrderId: string) => {
    setOrderId(nextOrderId)
    setFormError(null)
    const matchedOrder = orders.find((order) => order.id === nextOrderId)
    if (matchedOrder && !address.trim()) {
      const matchedAddr = customerAddressByName.get(matchedOrder.customerName.trim().toLowerCase())
      if (matchedAddr) setAddress(matchedAddr)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!orderId) {
      setFormError('Pilih pesanan terlebih dahulu.')
      return
    }
    setFormError(null)
    try {
      await createTask.mutateAsync({
        orderId,
        taskType,
        courierUserId: courierUserId === UNASSIGNED_COURIER ? null : courierUserId,
        address: address.trim() || null,
        note: note.trim() || null,
      })
      resetForm()
      onOpenChange(false)
      onCreated('Tugas kurir baru berhasil dibuat.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal membuat tugas kurir.'
      setFormError(message)
      onError(message)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={handleOpenChange}
      dismissible={!createTask.isPending}
      title="Buat Tugas Kurir"
      description="Jadwalkan penjemputan atau pengantaran cucian ke pelanggan."
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={createTask.isPending}
            onClick={() => handleOpenChange(false)}
            className="min-h-11 w-full sm:w-auto"
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="create-courier-task-form"
            loading={createTask.isPending}
            className="min-h-11 w-full sm:w-auto"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
            Simpan Tugas
          </Button>
        </div>
      }
    >
      <form
        id="create-courier-task-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
      >
        <FormErrorAlert message={formError} />

        <FormField label="Pesanan" required>
          <Combobox
            options={orderOptions}
            value={orderId}
            onValueChange={handleSelectOrder}
            placeholder="Pilih nomor order..."
            searchPlaceholder="Cari kode order atau pelanggan..."
            emptyMessage="Pesanan tidak ditemukan."
            disabled={createTask.isPending}
          />
        </FormField>

        <FormField label="Jenis Tugas" required>
          <RadioCardGroup
            options={TASK_TYPE_OPTIONS}
            value={taskType}
            onValueChange={setTaskType}
            disabled={createTask.isPending}
          />
        </FormField>

        <FormField label="Tugaskan ke Kurir">
          <SimpleSelect
            value={courierUserId}
            onValueChange={(value) => setCourierUserId(value as CourierTaskDTO['status'] | string)}
            options={courierOptions}
            placeholder="Pilih kurir"
            disabled={createTask.isPending}
          />
        </FormField>

        <FormField label="Alamat Antar / Jemput">
          <Textarea
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Masukkan alamat lengkap pelanggan"
            rows={2}
            disabled={createTask.isPending}
            className="text-base"
          />
        </FormField>

        <FormField label="Catatan Kurir">
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Patokan rumah atau jam jemput"
            disabled={createTask.isPending}
            className="text-base"
          />
        </FormField>
      </form>
    </ResponsiveModal>
  )
}
