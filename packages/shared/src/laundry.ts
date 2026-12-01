import { z } from 'zod/v4-mini'

/** Helpers */
function enumSchema<const T extends readonly [string, ...string[]]>(list: T) {
  return Object.assign(z.enum(list), { options: list })
}
const idr = () => z.number().check(z.int(), z.minimum(0))
const qty = () => z.number().check(z.minimum(0))
const text = (max = 255) => z.string().check(z.trim(), z.minLength(1), z.maxLength(max))
const optText = (max = 255) => z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(max))))
const isoDateTime = () => z.string()
const whatsappNumber = () =>
  z.string().check(z.trim(), z.regex(/^(\+?62|0)8\d{7,12}$/, 'Masukkan nomor WhatsApp yang valid'))

/** Enums */
export const STAFF_ROLE_LIST = ['owner', 'cashier', 'workshop', 'courier'] as const
export const StaffRoleDTOSchema = enumSchema(STAFF_ROLE_LIST)
export type StaffRoleDTO = z.infer<typeof StaffRoleDTOSchema>

export const PAYMENT_TIMING_LIST = ['full_now', 'pay_on_pickup', 'down_payment'] as const
export const PaymentTimingDTOSchema = enumSchema(PAYMENT_TIMING_LIST)
export type PaymentTimingDTO = z.infer<typeof PaymentTimingDTOSchema>

export const PAYMENT_METHOD_LIST = ['cash', 'transfer', 'qris'] as const
export const PaymentMethodDTOSchema = enumSchema(PAYMENT_METHOD_LIST)
export type PaymentMethodDTO = z.infer<typeof PaymentMethodDTOSchema>

export const PRODUCTION_STEP_KEY_LIST = [
  'label',
  'sortir',
  'cleaning',
  'spotting',
  'detailing',
  'cuci',
  'kering',
  'setrika',
  'lipat',
  'pengemasan',
  'rak_penyimpanan',
] as const
export const ProductionStepKeyDTOSchema = enumSchema(PRODUCTION_STEP_KEY_LIST)
export type ProductionStepKeyDTO = z.infer<typeof ProductionStepKeyDTOSchema>

export const ORDER_STATUS_LIST = [
  'received',
  'in_production',
  'ready',
  'out_for_delivery',
  'completed',
  'cancelled',
] as const
export const OrderStatusDTOSchema = enumSchema(ORDER_STATUS_LIST)
export type OrderStatusDTO = z.infer<typeof OrderStatusDTOSchema>

export const PAYMENT_STATUS_LIST = ['unpaid', 'partial', 'paid'] as const
export const PaymentStatusDTOSchema = enumSchema(PAYMENT_STATUS_LIST)
export type PaymentStatusDTO = z.infer<typeof PaymentStatusDTOSchema>

export const COURIER_TASK_TYPE_LIST = ['pickup', 'delivery'] as const
export const CourierTaskTypeDTOSchema = enumSchema(COURIER_TASK_TYPE_LIST)
export const COURIER_TASK_STATUS_LIST = ['pending', 'on_the_way', 'done', 'failed'] as const
export const CourierTaskStatusDTOSchema = enumSchema(COURIER_TASK_STATUS_LIST)

export const INVENTORY_MOVEMENT_TYPE_LIST = ['in', 'out', 'adjustment'] as const
export const InventoryMovementTypeDTOSchema = enumSchema(INVENTORY_MOVEMENT_TYPE_LIST)

export const DELETION_REQUEST_STATUS_LIST = ['pending', 'approved', 'rejected'] as const
export const DeletionRequestStatusDTOSchema = enumSchema(DELETION_REQUEST_STATUS_LIST)

/** Outlets & staff */
const OutletFields = {
  name: text(120),
  address: optText(500),
  phone: optText(30),
  isActive: z._default(z.boolean(), true),
}
export const OutletDTOSchema = z.object({
  id: z.uuid(),
  ...OutletFields,
  createdAt: isoDateTime(),
})
export const CreateOutletBodyDTOSchema = z.object(OutletFields)
export const UpdateOutletBodyDTOSchema = z
  .partial(z.object(OutletFields))
  .check(z.refine((v) => Object.values(v).some((x) => x !== undefined), 'minimal satu field'))

export const StaffProfileDTOSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  email: z.email(),
  fullName: z.string(),
  role: StaffRoleDTOSchema,
  outletId: z.nullable(z.uuid()),
  isActive: z.boolean(),
})
export const CreateStaffBodyDTOSchema = z.object({
  fullName: text(120),
  email: z.email(),
  password: z.string().check(z.minLength(8), z.maxLength(128)),
  role: StaffRoleDTOSchema,
  outletId: z.optional(z.nullable(z.uuid())),
})

/** Catalog */
export const ServiceWorkflowStepDTOSchema = z.object({
  stepKey: ProductionStepKeyDTOSchema,
  sortOrder: z.number().check(z.int(), z.minimum(0)),
  isRequired: z._default(z.boolean(), true),
})

export const ServiceInventoryUsageDTOSchema = z.object({
  inventoryItemId: z.uuid(),
  quantityPerUnit: qty(),
})

export const ServiceDTOSchema = z.object({
  id: z.uuid(),
  name: text(120),
  unit: text(20),
  price: idr(),
  estimatedHours: z.number().check(z.int(), z.minimum(0)),
  isActive: z._default(z.boolean(), true),
  steps: z.array(ServiceWorkflowStepDTOSchema),
  inventoryUsage: z._default(z.array(ServiceInventoryUsageDTOSchema), []),
})

export const FragranceDTOSchema = z.object({
  id: z.uuid(),
  name: text(120),
  isActive: z._default(z.boolean(), true),
})

export const MasterItemDTOSchema = z.object({
  id: z.uuid(),
  name: text(120),
  isActive: z._default(z.boolean(), true),
})

export const VoucherDTOSchema = z.object({
  id: z.uuid(),
  code: text(40),
  discountType: enumSchema(['fixed', 'percent'] as const),
  value: idr(),
  minSubtotal: z._default(idr(), 0),
  validFrom: z.optional(z.nullable(isoDateTime())),
  validUntil: z.optional(z.nullable(isoDateTime())),
  isActive: z._default(z.boolean(), true),
})

export const InventoryItemDTOSchema = z.object({
  id: z.uuid(),
  outletId: z.uuid(),
  name: text(120),
  unit: text(20),
  stock: qty(),
  minStock: z._default(qty(), 0),
})

export const InventoryMovementDTOSchema = z.object({
  id: z.uuid(),
  inventoryItemId: z.uuid(),
  type: InventoryMovementTypeDTOSchema,
  quantity: z.number(),
  orderId: z.optional(z.nullable(z.uuid())),
  note: optText(500),
  createdAt: isoDateTime(),
})

/** Customers */
const CustomerFields = {
  fullName: text(120),
  whatsappNumber: whatsappNumber(),
  gender: z.optional(z.nullable(enumSchema(['male', 'female'] as const))),
  address: optText(500),
  salutation: optText(30),
  birthDayMonth: z.optional(
    z.nullable(
      z.string().check(z.regex(/^(0[1-9]|[12]\d|3[01])-(0[1-9]|1[0-2])$/, 'format DD-MM')),
    ),
  ),
  institution: optText(120),
  email: z.optional(z.nullable(z.email())),
  religion: optText(30),
}
export const CustomerDTOSchema = z.object({ id: z.uuid(), ...CustomerFields })
export const CreateCustomerBodyDTOSchema = z.object(CustomerFields)
export type CustomerDTO = z.infer<typeof CustomerDTOSchema>

/** Orders */
export const OrderItemDTOSchema = z.object({
  masterItemId: z.optional(z.nullable(z.uuid())),
  name: text(120),
  quantity: z.number().check(z.int(), z.minimum(1)),
  note: optText(500),
})

export const OrderLineDTOSchema = z.object({
  serviceId: z.uuid(),
  quantity: z.number().check(z.gt(0)),
  unitPrice: idr(),
  subtotal: idr(),
  fragranceId: z.optional(z.nullable(z.uuid())),
  items: z._default(z.array(OrderItemDTOSchema), []),
})

export const OrderPaymentDTOSchema = z.object({
  method: PaymentMethodDTOSchema,
  amount: z.number().check(z.int(), z.minimum(1)),
  paidAt: z.optional(isoDateTime()),
})

const OrderLineInputDTOSchema = z.object({
  serviceId: z.uuid(),
  quantity: z.number().check(z.gt(0)),
  fragranceId: z.optional(z.nullable(z.uuid())),
  items: z._default(z.array(OrderItemDTOSchema), []),
})

export const CreateOrderBodyDTOSchema = z
  .object({
    outletId: z.uuid(),
    customerId: z.uuid(),
    lines: z.array(OrderLineInputDTOSchema).check(z.minLength(1, 'minimal satu layanan')),
    voucherCode: z.optional(z.nullable(z.string())),
    paymentTiming: PaymentTimingDTOSchema,
    payments: z._default(z.array(OrderPaymentDTOSchema), []),
    needsPickup: z._default(z.boolean(), false),
    needsDelivery: z._default(z.boolean(), false),
    note: optText(1000),
  })
  .check(
    z.superRefine((value, ctx) => {
      if (value.paymentTiming !== 'pay_on_pickup' && value.payments.length === 0) {
        ctx.issues.push({
          code: 'custom',
          path: ['payments'],
          message: 'pembayaran wajib diisi',
          input: value.payments,
        })
      }
    }),
  )

export const UpdateOrderBodyDTOSchema = z
  .object({
    status: z.optional(OrderStatusDTOSchema),
    note: optText(1000),
    payments: z.optional(z.array(OrderPaymentDTOSchema)),
  })
  .check(z.refine((v) => Object.values(v).some((x) => x !== undefined), 'minimal satu field'))

export const OrderDTOSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  outletId: z.uuid(),
  customerId: z.uuid(),
  status: OrderStatusDTOSchema,
  paymentStatus: PaymentStatusDTOSchema,
  paymentTiming: PaymentTimingDTOSchema,
  lines: z.array(OrderLineDTOSchema),
  payments: z.array(OrderPaymentDTOSchema),
  subtotal: idr(),
  discount: idr(),
  total: idr(),
  paidAmount: idr(),
  voucherCode: z.nullable(z.string()),
  note: z.nullable(z.string()),
  createdAt: isoDateTime(),
})

export const OrderSummaryDTOSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  customerName: z.string(),
  status: OrderStatusDTOSchema,
  paymentStatus: PaymentStatusDTOSchema,
  total: idr(),
  createdAt: isoDateTime(),
})

export const DeletionRequestDTOSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  requestedBy: z.uuid(),
  reason: text(500),
  status: DeletionRequestStatusDTOSchema,
  createdAt: isoDateTime(),
})

/** Production & courier */
export const ProductionStepStateDTOSchema = z.object({
  stepKey: ProductionStepKeyDTOSchema,
  sortOrder: z.number().check(z.int(), z.minimum(0)),
  isDone: z.boolean(),
  doneAt: z.optional(z.nullable(isoDateTime())),
  doneBy: z.optional(z.nullable(z.uuid())),
})
export const ProductionOrderDTOSchema = z.object({
  orderId: z.uuid(),
  code: z.string(),
  customerName: z.string(),
  status: OrderStatusDTOSchema,
  steps: z.array(ProductionStepStateDTOSchema),
})
export const ToggleProductionStepBodyDTOSchema = z.object({
  stepKey: ProductionStepKeyDTOSchema,
  isDone: z.boolean(),
})

export const CourierTaskDTOSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  type: CourierTaskTypeDTOSchema,
  status: CourierTaskStatusDTOSchema,
  courierId: z.nullable(z.uuid()),
  address: z.nullable(z.string()),
  note: z.nullable(z.string()),
})
export const UpdateCourierTaskBodyDTOSchema = z
  .object({
    status: z.optional(CourierTaskStatusDTOSchema),
    note: optText(500),
  })
  .check(z.refine((v) => Object.values(v).some((x) => x !== undefined), 'minimal satu field'))

/** Public tracking & Fonnte */
export const PublicTrackOrderDTOSchema = z.object({
  code: z.string(),
  status: OrderStatusDTOSchema,
  paymentStatus: PaymentStatusDTOSchema,
  customerName: z.string(),
  steps: z.array(z.object({ stepKey: ProductionStepKeyDTOSchema, isDone: z.boolean() })),
  createdAt: isoDateTime(),
})
export const SendWaResponseDTOSchema = z.object({
  success: z.boolean(),
  messageId: z.optional(z.nullable(z.string())),
  error: z.optional(z.nullable(z.string())),
})

export type OutletDTO = z.infer<typeof OutletDTOSchema>
export type CreateOutletBodyDTO = z.infer<typeof CreateOutletBodyDTOSchema>
export type UpdateOutletBodyDTO = z.infer<typeof UpdateOutletBodyDTOSchema>
export type StaffProfileDTO = z.infer<typeof StaffProfileDTOSchema>
export type CreateStaffBodyDTO = z.infer<typeof CreateStaffBodyDTOSchema>
export type ServiceWorkflowStepDTO = z.infer<typeof ServiceWorkflowStepDTOSchema>
export type ServiceDTO = z.infer<typeof ServiceDTOSchema>
export type FragranceDTO = z.infer<typeof FragranceDTOSchema>
export type MasterItemDTO = z.infer<typeof MasterItemDTOSchema>
export type VoucherDTO = z.infer<typeof VoucherDTOSchema>
export type InventoryItemDTO = z.infer<typeof InventoryItemDTOSchema>
export type ServiceInventoryUsageDTO = z.infer<typeof ServiceInventoryUsageDTOSchema>
export type InventoryMovementDTO = z.infer<typeof InventoryMovementDTOSchema>
export type OrderDTO = z.infer<typeof OrderDTOSchema>
export type CreateOrderBodyDTO = z.infer<typeof CreateOrderBodyDTOSchema>
export type UpdateOrderBodyDTO = z.infer<typeof UpdateOrderBodyDTOSchema>
export type OrderLineDTO = z.infer<typeof OrderLineDTOSchema>
export type OrderItemDTO = z.infer<typeof OrderItemDTOSchema>
export type OrderPaymentDTO = z.infer<typeof OrderPaymentDTOSchema>
export type DeletionRequestDTO = z.infer<typeof DeletionRequestDTOSchema>
export type OrderSummaryDTO = z.infer<typeof OrderSummaryDTOSchema>
export type ProductionOrderDTO = z.infer<typeof ProductionOrderDTOSchema>
export type ToggleProductionStepBodyDTO = z.infer<typeof ToggleProductionStepBodyDTOSchema>
export type CourierTaskDTO = z.infer<typeof CourierTaskDTOSchema>
export type UpdateCourierTaskBodyDTO = z.infer<typeof UpdateCourierTaskBodyDTOSchema>
export type PublicTrackOrderDTO = z.infer<typeof PublicTrackOrderDTOSchema>
export type SendWaResponseDTO = z.infer<typeof SendWaResponseDTOSchema>
