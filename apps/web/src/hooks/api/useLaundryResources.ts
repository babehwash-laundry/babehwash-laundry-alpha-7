import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSelector } from '@legendapp/state/react'
import { outletStore } from '@/stores/outlet'
import { useLaundryScope, laundryKeys } from './useLaundryMe'
import {
  getOutletList,
  createOutlet,
  updateOutlet,
  uploadOutletLogo,
} from '@/services/laundry/outlets'
import {
  getStaffList,
  createStaff,
  updateStaff,
  type StaffListQuery,
} from '@/services/laundry/staff'
import {
  serviceApi,
  fragranceApi,
  masterItemApi,
  paymentMethodApi,
  voucherApi,
  validateVoucher,
  type ValidateVoucherBodyDTO,
} from '@/services/laundry/catalog'
import {
  getInventoryItemList,
  createInventoryItem,
  updateInventoryItem,
  deleteInventoryItem,
  adjustInventoryItem,
  getInventoryMovementList,
  type AdjustInventoryBodyDTO,
  type InventoryItemBodyDTO,
} from '@/services/laundry/inventory'
import {
  getCustomerList,
  createCustomer,
  updateCustomer,
  type CreateCustomerBodyDTO,
} from '@/services/laundry/customers'
import {
  getOrderList,
  getOrder,
  getOrderSummary,
  createOrder,
  updateOrder,
  addOrderPayment,
  sendOrderWhatsapp,
  requestOrderDeletion,
  uploadOrderItemPhoto,
  type OrderListQuery,
} from '@/services/laundry/orders'
import {
  getDeletionRequestList,
  resolveDeletionRequest,
} from '@/services/laundry/deletion-requests'
import {
  getProductionQueue,
  toggleProductionStep,
  setStorageRack,
} from '@/services/laundry/production'
import {
  getCourierTaskList,
  createCourierTask,
  updateCourierTaskStatus,
  uploadCourierProof,
  type CourierTaskListQuery,
  type CreateCourierTaskBodyDTO,
} from '@/services/laundry/courier'
import type { LaundryListQuery } from '@/services/laundry/client'
import type {
  CreateOrderBodyDTO,
  CreateOutletBodyDTO,
  CreateStaffBodyDTO,
  OrderPaymentDTO,
  UpdateOrderBodyDTO,
  UpdateOutletBodyDTO,
} from '@babehwash-laundry-alpha-7/shared/laundry'

function useScopedKey(name: string, params?: unknown) {
  const organizationId = useLaundryScope()
  const outletId = useSelector(outletStore.activeOutletId)
  return {
    organizationId,
    queryKey: [...laundryKeys.resource(name, organizationId, outletId), params ?? null] as const,
  }
}

function useListQuery<T>(name: string, params: unknown, fetcher: () => Promise<T>, enabled = true) {
  const { organizationId, queryKey } = useScopedKey(name, params)
  return useQuery({ queryKey, enabled: enabled && Boolean(organizationId), queryFn: fetcher })
}

/** Invalidates every laundry query after a successful mutation. */
function useLaundryMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: laundryKeys.all })
    },
  })
}

/** Outlets */
export const useLaundryOutletList = (query: LaundryListQuery = {}) =>
  useListQuery('outlets', query, () => getOutletList(query))
export const useCreateLaundryOutlet = () =>
  useLaundryMutation((body: CreateOutletBodyDTO) => createOutlet(body))
export const useUpdateLaundryOutlet = () =>
  useLaundryMutation((input: { id: string; body: UpdateOutletBodyDTO }) =>
    updateOutlet(input.id, input.body),
  )
export const useUploadLaundryOutletLogo = () =>
  useLaundryMutation((input: { id: string; file: File }) => uploadOutletLogo(input.id, input.file))

/** Staff */
export const useLaundryStaffList = (query: StaffListQuery = {}) =>
  useListQuery('staff', query, () => getStaffList(query))
export const useCreateLaundryStaff = () =>
  useLaundryMutation((body: CreateStaffBodyDTO) => createStaff(body))
export const useUpdateLaundryStaff = () =>
  useLaundryMutation((input: { id: string; body: Parameters<typeof updateStaff>[1] }) =>
    updateStaff(input.id, input.body),
  )

/** Catalog */
export const useLaundryServiceList = (query: LaundryListQuery = {}) =>
  useListQuery('services', query, () => serviceApi.list(query))
export const useLaundryFragranceList = (query: LaundryListQuery = {}) =>
  useListQuery('fragrances', query, () => fragranceApi.list(query))
export const useLaundryMasterItemList = (query: LaundryListQuery = {}) =>
  useListQuery('master-items', query, () => masterItemApi.list(query))
export const useLaundryPaymentMethodList = (query: LaundryListQuery = {}) =>
  useListQuery('payment-methods', query, () => paymentMethodApi.list(query))
export const useLaundryVoucherList = (query: LaundryListQuery = {}) =>
  useListQuery('vouchers', query, () => voucherApi.list(query))

export const useSaveLaundryService = () =>
  useLaundryMutation((input: { id?: string; body: unknown }) =>
    input.id ? serviceApi.update(input.id, input.body) : serviceApi.create(input.body),
  )
export const useDeleteLaundryService = () =>
  useLaundryMutation((id: string) => serviceApi.remove(id))
export const useSaveLaundryFragrance = () =>
  useLaundryMutation((input: { id?: string; body: unknown }) =>
    input.id ? fragranceApi.update(input.id, input.body) : fragranceApi.create(input.body),
  )
export const useDeleteLaundryFragrance = () =>
  useLaundryMutation((id: string) => fragranceApi.remove(id))
export const useSaveLaundryMasterItem = () =>
  useLaundryMutation((input: { id?: string; body: unknown }) =>
    input.id ? masterItemApi.update(input.id, input.body) : masterItemApi.create(input.body),
  )
export const useDeleteLaundryMasterItem = () =>
  useLaundryMutation((id: string) => masterItemApi.remove(id))
export const useSaveLaundryPaymentMethod = () =>
  useLaundryMutation((input: { id?: string; body: unknown }) =>
    input.id ? paymentMethodApi.update(input.id, input.body) : paymentMethodApi.create(input.body),
  )
export const useDeleteLaundryPaymentMethod = () =>
  useLaundryMutation((id: string) => paymentMethodApi.remove(id))
export const useSaveLaundryVoucher = () =>
  useLaundryMutation((input: { id?: string; body: unknown }) =>
    input.id ? voucherApi.update(input.id, input.body) : voucherApi.create(input.body),
  )
export const useDeleteLaundryVoucher = () =>
  useLaundryMutation((id: string) => voucherApi.remove(id))
export const useValidateLaundryVoucher = () =>
  useMutation({ mutationFn: (body: ValidateVoucherBodyDTO) => validateVoucher(body) })

/** Inventory */
export const useLaundryInventoryList = (query: LaundryListQuery = {}) =>
  useListQuery('inventory', query, () => getInventoryItemList(query))
export const useLaundryInventoryMovementList = (query: LaundryListQuery = {}) =>
  useListQuery('inventory-movements', query, () => getInventoryMovementList(query))
export const useCreateLaundryInventoryItem = () =>
  useLaundryMutation((body: InventoryItemBodyDTO) => createInventoryItem(body))
export const useUpdateLaundryInventoryItem = () =>
  useLaundryMutation((input: { id: string; body: InventoryItemBodyDTO }) =>
    updateInventoryItem(input.id, input.body),
  )
export const useDeleteLaundryInventoryItem = () =>
  useLaundryMutation((id: string) => deleteInventoryItem(id))
export const useAdjustLaundryInventoryItem = () =>
  useLaundryMutation((input: { id: string; body: AdjustInventoryBodyDTO }) =>
    adjustInventoryItem(input.id, input.body),
  )

/** Customers */
export const useLaundryCustomerList = (query: LaundryListQuery = {}) =>
  useListQuery('customers', query, () => getCustomerList(query))
export const useCreateLaundryCustomer = () =>
  useLaundryMutation((body: CreateCustomerBodyDTO) => createCustomer(body))
export const useUpdateLaundryCustomer = () =>
  useLaundryMutation((input: { id: string; body: Partial<CreateCustomerBodyDTO> }) =>
    updateCustomer(input.id, input.body),
  )

/** Orders */
export const useLaundryOrderList = (query: OrderListQuery = {}) =>
  useListQuery('orders', query, () => getOrderList(query))
export const useLaundryOrderSummary = (query: LaundryListQuery = {}) =>
  useListQuery('order-summary', query, () => getOrderSummary(query))
export const useLaundryOrder = (id: string | null | undefined) =>
  useListQuery('order', id, () => getOrder(id!), Boolean(id))
export const useCreateLaundryOrder = () =>
  useLaundryMutation((body: CreateOrderBodyDTO) => createOrder(body))
export const useUpdateLaundryOrder = () =>
  useLaundryMutation((input: { id: string; body: UpdateOrderBodyDTO }) =>
    updateOrder(input.id, input.body),
  )
export const useAddLaundryOrderPayment = () =>
  useLaundryMutation((input: { id: string; body: OrderPaymentDTO }) =>
    addOrderPayment(input.id, input.body),
  )
export const useSendLaundryOrderWhatsapp = () =>
  useLaundryMutation((id: string) => sendOrderWhatsapp(id))
export const useRequestLaundryOrderDeletion = () =>
  useLaundryMutation((input: { id: string; reason: string }) =>
    requestOrderDeletion(input.id, { reason: input.reason }),
  )
export const useUploadLaundryOrderItemPhoto = () =>
  useLaundryMutation((input: { orderId: string; itemId: string; file: File }) =>
    uploadOrderItemPhoto(input.orderId, input.itemId, input.file),
  )

/** Deletion requests */
export const useLaundryDeletionRequestList = (query: LaundryListQuery & { status?: string } = {}) =>
  useListQuery('deletion-requests', query, () => getDeletionRequestList(query))
export const useResolveLaundryDeletionRequest = () =>
  useLaundryMutation((input: { id: string; status: 'approved' | 'rejected' }) =>
    resolveDeletionRequest(input.id, { status: input.status }),
  )

/** Production */
export const useLaundryProductionQueue = (query: Parameters<typeof getProductionQueue>[0] = {}) =>
  useListQuery('production-queue', query, () => getProductionQueue(query))
export const useToggleLaundryProductionStep = () =>
  useLaundryMutation((input: { orderId: string; stepId: string; isDone: boolean }) =>
    toggleProductionStep(input.orderId, input.stepId, input.isDone),
  )
export const useSetLaundryStorageRack = () =>
  useLaundryMutation((input: { orderId: string; storageRack: string | null }) =>
    setStorageRack(input.orderId, input.storageRack),
  )

/** Courier */
export const useLaundryCourierTaskList = (query: CourierTaskListQuery = {}) =>
  useListQuery('courier-tasks', query, () => getCourierTaskList(query))
export const useCreateLaundryCourierTask = () =>
  useLaundryMutation((body: CreateCourierTaskBodyDTO) => createCourierTask(body))
export const useUpdateLaundryCourierTaskStatus = () =>
  useLaundryMutation(
    (input: {
      id: string
      status: 'pending' | 'on_the_way' | 'done' | 'failed'
      note?: string | null
    }) => updateCourierTaskStatus(input.id, { status: input.status, note: input.note }),
  )
export const useUploadLaundryCourierProof = () =>
  useLaundryMutation((input: { taskId: string; file: File }) =>
    uploadCourierProof(input.taskId, input.file),
  )
