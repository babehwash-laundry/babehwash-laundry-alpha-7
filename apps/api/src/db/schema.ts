import { relations, sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

export const appRole = pgEnum('app_role', ['owner', 'admin', 'viewer'])
export const auditAction = pgEnum('audit_action', ['create', 'update', 'delete'])

export const staffRole = pgEnum('staff_role', ['owner', 'cashier', 'workshop', 'courier'])
export const serviceUnit = pgEnum('service_unit', [
  'kg',
  'pcs',
  'm2',
  'pair',
  'pasang',
  'set',
  'unit',
])
export const paymentTiming = pgEnum('payment_timing', ['full_now', 'pay_on_pickup', 'down_payment'])
export const paymentChannel = pgEnum('payment_channel', ['cash', 'transfer', 'qris'])
export const paymentStatus = pgEnum('payment_status', ['unpaid', 'partial', 'paid'])
export const orderStatus = pgEnum('order_status', [
  'received',
  'in_production',
  'ready',
  'ready_for_pickup',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
  'cancelled',
])
export const deletionStatus = pgEnum('deletion_status', ['pending', 'approved', 'rejected'])
export const courierTaskType = pgEnum('courier_task_type', ['pickup', 'delivery'])
export const courierTaskStatus = pgEnum('courier_task_status', [
  'pending',
  'assigned',
  'on_the_way',
  'done',
  'failed',
  'cancelled',
])
export const inventoryMovementType = pgEnum('inventory_movement_type', [
  'in',
  'out',
  'auto_deduct',
  'restore',
  'adjustment',
])

export type ServiceWorkflowStepJson = {
  stepKey: string
  sortOrder: number
  isRequired: boolean
}

function createdAt() {
  return timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}

function updatedAt() {
  return timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    currency: text('currency').notNull().default('IDR'),
    currencyScale: smallint('currency_scale').notNull().default(0),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check('organizations_currency_code', sql`char_length(${table.currency}) = 3`),
    check(
      'organizations_currency_scale',
      sql`${table.currencyScale} >= 0 and ${table.currencyScale} <= 4`,
    ),
  ],
)

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    fullName: text('full_name'),
    avatarPreset: text('avatar_preset').notNull().default('preset-01'),
    avatarObjectKey: text('avatar_object_key'),
    activeOrganizationId: uuid('active_organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      'users_avatar_preset_valid',
      sql`${table.avatarPreset} in ('preset-01', 'preset-02', 'preset-03', 'preset-04', 'preset-05', 'preset-06', 'preset-07', 'preset-08', 'preset-09', 'preset-10', 'preset-11', 'preset-12', 'preset-13', 'preset-14', 'preset-15')`,
    ),
  ],
)

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: appRole('role').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('memberships_org_user_unique').on(table.organizationId, table.userId),
    index('memberships_user_idx').on(table.userId),
  ],
)

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email'),
    actorFullName: text('actor_full_name'),
    action: auditAction('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    beforeData: jsonb('before_data').$type<Record<string, unknown> | null>(),
    afterData: jsonb('after_data').$type<Record<string, unknown> | null>(),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    createdAt: createdAt(),
  },
  (table) => [
    index('audit_logs_org_created_idx').on(table.organizationId, table.createdAt),
    index('audit_logs_org_entity_idx').on(table.organizationId, table.entityType, table.entityId),
    index('audit_logs_actor_idx').on(table.actorUserId, table.createdAt),
  ],
)

export const outlets = pgTable(
  'outlets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    address: text('address'),
    phone: text('phone'),
    logoObjectKey: text('logo_object_key'),
    fonnteToken: text('fonnte_token'),
    taxRateBps: integer('tax_rate_bps').notNull().default(0),
    serviceFee: integer('service_fee').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('outlets_org_code_unique').on(table.organizationId, table.code),
    index('outlets_org_created_idx').on(table.organizationId, table.createdAt),
    check(
      'outlets_tax_rate_bps_valid',
      sql`${table.taxRateBps} >= 0 and ${table.taxRateBps} <= 10000`,
    ),
    check('outlets_service_fee_non_negative', sql`${table.serviceFee} >= 0`),
  ],
)

export const staffProfiles = pgTable(
  'staff_profiles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    role: staffRole('role').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('staff_profiles_org_user_unique').on(table.organizationId, table.userId),
    index('staff_profiles_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    index('staff_profiles_user_idx').on(table.userId),
  ],
)

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    whatsappNumber: text('whatsapp_number').notNull(),
    gender: text('gender'),
    address: text('address'),
    salutation: text('salutation'),
    birthDayMonth: text('birth_day_month'),
    institution: text('institution'),
    email: text('email'),
    religion: text('religion'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('customers_whatsapp_idx').on(table.whatsappNumber),
    index('customers_org_whatsapp_idx').on(table.organizationId, table.whatsappNumber),
    index('customers_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    check(
      'customers_gender_valid',
      sql`${table.gender} is null or ${table.gender} in ('male', 'female')`,
    ),
  ],
)

export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    description: text('description'),
    unit: serviceUnit('unit').notNull().default('kg'),
    price: integer('price').notNull().default(0),
    estimatedHours: integer('estimated_hours').notNull().default(24),
    workflowSteps: jsonb('workflow_steps')
      .$type<ServiceWorkflowStepJson[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('services_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    check('services_price_non_negative', sql`${table.price} >= 0`),
    check('services_estimated_hours_non_negative', sql`${table.estimatedHours} >= 0`),
  ],
)

export const fragrances = pgTable(
  'fragrances',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('fragrances_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
  ],
)

export const masterItems = pgTable(
  'master_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('master_items_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
  ],
)

export const paymentMethods = pgTable(
  'payment_methods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    channel: paymentChannel('channel').notNull(),
    accountNumber: text('account_number'),
    accountHolder: text('account_holder'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('payment_methods_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
  ],
)

export const vouchers = pgTable(
  'vouchers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id').references(() => outlets.id, { onDelete: 'set null' }),
    code: text('code').notNull(),
    discountType: text('discount_type').notNull().default('fixed'),
    value: integer('value').notNull().default(0),
    minSubtotal: integer('min_subtotal').notNull().default(0),
    maxDiscount: integer('max_discount'),
    usageLimit: integer('usage_limit'),
    usedCount: integer('used_count').notNull().default(0),
    validFrom: timestamp('valid_from', { withTimezone: true }),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('vouchers_org_code_unique').on(table.organizationId, table.code),
    index('vouchers_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    check('vouchers_discount_type_valid', sql`${table.discountType} in ('fixed', 'percent')`),
    check('vouchers_value_non_negative', sql`${table.value} >= 0`),
    check('vouchers_min_subtotal_non_negative', sql`${table.minSubtotal} >= 0`),
    check(
      'vouchers_max_discount_non_negative',
      sql`${table.maxDiscount} is null or ${table.maxDiscount} >= 0`,
    ),
    check('vouchers_used_count_non_negative', sql`${table.usedCount} >= 0`),
  ],
)

export const inventoryItems = pgTable(
  'inventory_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    unit: text('unit').notNull().default('ml'),
    stockQty: numeric('stock_qty', { precision: 12, scale: 3 }).notNull().default('0'),
    minStockQty: numeric('min_stock_qty', { precision: 12, scale: 3 }).notNull().default('0'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('inventory_items_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
  ],
)

export const serviceInventoryUsages = pgTable(
  'service_inventory_usages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    inventoryItemId: uuid('inventory_item_id')
      .notNull()
      .references(() => inventoryItems.id, { onDelete: 'cascade' }),
    qtyPerServiceUnit: numeric('qty_per_service_unit', { precision: 12, scale: 3 })
      .notNull()
      .default('0'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('service_inventory_usages_service_item_unique').on(
      table.serviceId,
      table.inventoryItemId,
    ),
    index('service_inventory_usages_org_idx').on(table.organizationId),
    index('service_inventory_usages_item_idx').on(table.inventoryItemId),
    check('service_inventory_usages_qty_non_negative', sql`${table.qtyPerServiceUnit} >= 0`),
  ],
)

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    orderNumber: text('order_number').notNull(),
    qrToken: text('qr_token').notNull(),
    orderDate: timestamp('order_date', { withTimezone: true }).notNull().defaultNow(),
    estimatedReadyAt: timestamp('estimated_ready_at', { withTimezone: true }),
    status: orderStatus('status').notNull().default('received'),
    paymentTiming: paymentTiming('payment_timing').notNull().default('full_now'),
    paymentStatus: paymentStatus('payment_status').notNull().default('unpaid'),
    voucherId: uuid('voucher_id').references(() => vouchers.id, { onDelete: 'set null' }),
    voucherCode: text('voucher_code'),
    subtotal: integer('subtotal').notNull().default(0),
    discountAmount: integer('discount_amount').notNull().default(0),
    taxAmount: integer('tax_amount').notNull().default(0),
    serviceFee: integer('service_fee').notNull().default(0),
    totalAmount: integer('total_amount').notNull().default(0),
    paidAmount: integer('paid_amount').notNull().default(0),
    storageRack: text('storage_rack'),
    needsPickup: boolean('needs_pickup').notNull().default(false),
    needsDelivery: boolean('needs_delivery').notNull().default(false),
    note: text('note'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('orders_org_order_number_unique').on(table.organizationId, table.orderNumber),
    uniqueIndex('orders_org_qr_token_unique').on(table.organizationId, table.qrToken),
    index('orders_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    index('orders_customer_idx').on(table.customerId),
    index('orders_org_outlet_status_idx').on(table.organizationId, table.outletId, table.status),
    check('orders_subtotal_non_negative', sql`${table.subtotal} >= 0`),
    check('orders_discount_non_negative', sql`${table.discountAmount} >= 0`),
    check('orders_tax_non_negative', sql`${table.taxAmount} >= 0`),
    check('orders_service_fee_non_negative', sql`${table.serviceFee} >= 0`),
    check('orders_total_non_negative', sql`${table.totalAmount} >= 0`),
    check('orders_paid_non_negative', sql`${table.paidAmount} >= 0`),
  ],
)

export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'cascade' }),
    inventoryItemId: uuid('inventory_item_id')
      .notNull()
      .references(() => inventoryItems.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    movementType: inventoryMovementType('movement_type').notNull(),
    quantityDelta: numeric('quantity_delta', { precision: 12, scale: 3 }).notNull(),
    balanceAfter: numeric('balance_after', { precision: 12, scale: 3 }).notNull(),
    note: text('note'),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    index('inventory_movements_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    index('inventory_movements_item_created_idx').on(table.inventoryItemId, table.createdAt),
    index('inventory_movements_order_idx').on(table.orderId),
  ],
)

export const orderLines = pgTable(
  'order_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'restrict' }),
    serviceNameSnapshot: text('service_name_snapshot').notNull(),
    serviceUnitSnapshot: serviceUnit('service_unit_snapshot').notNull(),
    fragranceId: uuid('fragrance_id').references(() => fragrances.id, { onDelete: 'set null' }),
    fragranceNameSnapshot: text('fragrance_name_snapshot'),
    quantity: numeric('quantity', { precision: 10, scale: 3 }).notNull(),
    unitPrice: integer('unit_price').notNull(),
    subtotal: integer('subtotal').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('order_lines_order_idx').on(table.orderId),
    index('order_lines_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    check('order_lines_quantity_positive', sql`${table.quantity} > 0`),
    check('order_lines_unit_price_non_negative', sql`${table.unitPrice} >= 0`),
    check('order_lines_subtotal_non_negative', sql`${table.subtotal} >= 0`),
  ],
)

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    orderLineId: uuid('order_line_id').references(() => orderLines.id, { onDelete: 'cascade' }),
    masterItemId: uuid('master_item_id').references(() => masterItems.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    quantity: integer('quantity').notNull().default(1),
    note: text('note'),
    photoObjectKey: text('photo_object_key'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('order_items_order_idx').on(table.orderId),
    index('order_items_order_line_idx').on(table.orderLineId),
    index('order_items_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    check('order_items_quantity_positive', sql`${table.quantity} >= 1`),
  ],
)

export const orderPayments = pgTable(
  'order_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    paymentMethodId: uuid('payment_method_id').references(() => paymentMethods.id, {
      onDelete: 'set null',
    }),
    channel: paymentChannel('channel').notNull(),
    amount: integer('amount').notNull(),
    referenceCode: text('reference_code'),
    paidAt: timestamp('paid_at', { withTimezone: true }).notNull().defaultNow(),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    note: text('note'),
    createdAt: createdAt(),
  },
  (table) => [
    index('order_payments_order_idx').on(table.orderId),
    index('order_payments_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    check('order_payments_amount_positive', sql`${table.amount} > 0`),
  ],
)

export const orderProductionSteps = pgTable(
  'order_production_steps',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    orderLineId: uuid('order_line_id').references(() => orderLines.id, { onDelete: 'cascade' }),
    stepKey: text('step_key').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isRequired: boolean('is_required').notNull().default(true),
    isDone: boolean('is_done').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    completedByUserId: uuid('completed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    completedByName: text('completed_by_name'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('order_production_steps_order_idx').on(table.orderId, table.sortOrder),
    index('order_production_steps_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
  ],
)

export const orderDeletionRequests = pgTable(
  'order_deletion_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: text('reason').notNull(),
    status: deletionStatus('status').notNull().default('pending'),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolutionNote: text('resolution_note'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('order_deletion_requests_order_idx').on(table.orderId),
    index('order_deletion_requests_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
    index('order_deletion_requests_org_status_idx').on(table.organizationId, table.status),
  ],
)

export const courierTasks = pgTable(
  'courier_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    taskType: courierTaskType('task_type').notNull(),
    status: courierTaskStatus('status').notNull().default('pending'),
    courierUserId: uuid('courier_user_id').references(() => users.id, { onDelete: 'set null' }),
    address: text('address'),
    note: text('note'),
    proofObjectKey: text('proof_object_key'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('courier_tasks_order_idx').on(table.orderId),
    index('courier_tasks_courier_status_idx').on(table.courierUserId, table.status),
    index('courier_tasks_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
  ],
)

export const waNotificationLogs = pgTable(
  'wa_notification_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    outletId: uuid('outlet_id')
      .notNull()
      .references(() => outlets.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    recipientPhone: text('recipient_phone').notNull(),
    messageBody: text('message_body').notNull(),
    status: text('status').notNull().default('pending'),
    providerMessageId: text('provider_message_id'),
    providerResponse: jsonb('provider_response').$type<Record<string, unknown> | null>(),
    errorMessage: text('error_message'),
    sentByUserId: uuid('sent_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    index('wa_notification_logs_order_idx').on(table.orderId),
    index('wa_notification_logs_org_outlet_created_idx').on(
      table.organizationId,
      table.outletId,
      table.createdAt,
    ),
  ],
)

/* Relations */

export const organizationsRelations = relations(organizations, ({ one, many }) => ({
  updatedByUser: one(users, {
    fields: [organizations.updatedBy],
    references: [users.id],
    relationName: 'organizations_updated_by',
  }),
  memberships: many(memberships),
  auditLogs: many(auditLogs),
  outlets: many(outlets),
  staffProfiles: many(staffProfiles),
  customers: many(customers),
  services: many(services),
  fragrances: many(fragrances),
  masterItems: many(masterItems),
  paymentMethods: many(paymentMethods),
  vouchers: many(vouchers),
  inventoryItems: many(inventoryItems),
  inventoryMovements: many(inventoryMovements),
  orders: many(orders),
  courierTasks: many(courierTasks),
  waNotificationLogs: many(waNotificationLogs),
}))

export const usersRelations = relations(users, ({ one, many }) => ({
  activeOrganization: one(organizations, {
    fields: [users.activeOrganizationId],
    references: [organizations.id],
  }),
  updatedByUser: one(users, {
    fields: [users.updatedBy],
    references: [users.id],
    relationName: 'users_updated_by',
  }),
  memberships: many(memberships),
  auditLogs: many(auditLogs, { relationName: 'audit_logs_actor' }),
  staffProfiles: many(staffProfiles, { relationName: 'staff_profiles_user' }),
  assignedCourierTasks: many(courierTasks, { relationName: 'courier_tasks_assignee' }),
}))

export const membershipsRelations = relations(memberships, ({ one }) => ({
  organization: one(organizations, {
    fields: [memberships.organizationId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [memberships.userId],
    references: [users.id],
  }),
  createdByUser: one(users, {
    fields: [memberships.createdBy],
    references: [users.id],
    relationName: 'memberships_created_by',
  }),
  updatedByUser: one(users, {
    fields: [memberships.updatedBy],
    references: [users.id],
    relationName: 'memberships_updated_by',
  }),
}))

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  organization: one(organizations, {
    fields: [auditLogs.organizationId],
    references: [organizations.id],
  }),
  actor: one(users, {
    fields: [auditLogs.actorUserId],
    references: [users.id],
    relationName: 'audit_logs_actor',
  }),
}))

export const outletsRelations = relations(outlets, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [outlets.organizationId],
    references: [organizations.id],
  }),
  staffProfiles: many(staffProfiles),
  customers: many(customers),
  services: many(services),
  fragrances: many(fragrances),
  masterItems: many(masterItems),
  paymentMethods: many(paymentMethods),
  vouchers: many(vouchers),
  inventoryItems: many(inventoryItems),
  inventoryMovements: many(inventoryMovements),
  orders: many(orders),
  courierTasks: many(courierTasks),
  waNotificationLogs: many(waNotificationLogs),
}))

export const staffProfilesRelations = relations(staffProfiles, ({ one }) => ({
  organization: one(organizations, {
    fields: [staffProfiles.organizationId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [staffProfiles.userId],
    references: [users.id],
    relationName: 'staff_profiles_user',
  }),
  outlet: one(outlets, {
    fields: [staffProfiles.outletId],
    references: [outlets.id],
  }),
}))

export const customersRelations = relations(customers, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [customers.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [customers.outletId],
    references: [outlets.id],
  }),
  orders: many(orders),
}))

export const servicesRelations = relations(services, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [services.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [services.outletId],
    references: [outlets.id],
  }),
  inventoryUsages: many(serviceInventoryUsages),
  orderLines: many(orderLines),
}))

export const fragrancesRelations = relations(fragrances, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [fragrances.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [fragrances.outletId],
    references: [outlets.id],
  }),
  orderLines: many(orderLines),
}))

export const masterItemsRelations = relations(masterItems, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [masterItems.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [masterItems.outletId],
    references: [outlets.id],
  }),
  orderItems: many(orderItems),
}))

export const paymentMethodsRelations = relations(paymentMethods, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [paymentMethods.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [paymentMethods.outletId],
    references: [outlets.id],
  }),
  orderPayments: many(orderPayments),
}))

export const vouchersRelations = relations(vouchers, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [vouchers.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [vouchers.outletId],
    references: [outlets.id],
  }),
  orders: many(orders),
}))

export const inventoryItemsRelations = relations(inventoryItems, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [inventoryItems.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [inventoryItems.outletId],
    references: [outlets.id],
  }),
  serviceUsages: many(serviceInventoryUsages),
  movements: many(inventoryMovements),
}))

export const serviceInventoryUsagesRelations = relations(serviceInventoryUsages, ({ one }) => ({
  organization: one(organizations, {
    fields: [serviceInventoryUsages.organizationId],
    references: [organizations.id],
  }),
  service: one(services, {
    fields: [serviceInventoryUsages.serviceId],
    references: [services.id],
  }),
  inventoryItem: one(inventoryItems, {
    fields: [serviceInventoryUsages.inventoryItemId],
    references: [inventoryItems.id],
  }),
}))

export const inventoryMovementsRelations = relations(inventoryMovements, ({ one }) => ({
  organization: one(organizations, {
    fields: [inventoryMovements.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [inventoryMovements.outletId],
    references: [outlets.id],
  }),
  inventoryItem: one(inventoryItems, {
    fields: [inventoryMovements.inventoryItemId],
    references: [inventoryItems.id],
  }),
  order: one(orders, {
    fields: [inventoryMovements.orderId],
    references: [orders.id],
  }),
  actor: one(users, {
    fields: [inventoryMovements.actorUserId],
    references: [users.id],
  }),
}))

export const ordersRelations = relations(orders, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [orders.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [orders.outletId],
    references: [outlets.id],
  }),
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  voucher: one(vouchers, {
    fields: [orders.voucherId],
    references: [vouchers.id],
  }),
  lines: many(orderLines),
  items: many(orderItems),
  payments: many(orderPayments),
  productionSteps: many(orderProductionSteps),
  deletionRequests: many(orderDeletionRequests),
  courierTasks: many(courierTasks),
  inventoryMovements: many(inventoryMovements),
  waNotificationLogs: many(waNotificationLogs),
}))

export const orderLinesRelations = relations(orderLines, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [orderLines.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [orderLines.outletId],
    references: [outlets.id],
  }),
  order: one(orders, {
    fields: [orderLines.orderId],
    references: [orders.id],
  }),
  service: one(services, {
    fields: [orderLines.serviceId],
    references: [services.id],
  }),
  fragrance: one(fragrances, {
    fields: [orderLines.fragranceId],
    references: [fragrances.id],
  }),
  items: many(orderItems),
  productionSteps: many(orderProductionSteps),
}))

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  organization: one(organizations, {
    fields: [orderItems.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [orderItems.outletId],
    references: [outlets.id],
  }),
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  orderLine: one(orderLines, {
    fields: [orderItems.orderLineId],
    references: [orderLines.id],
  }),
  masterItem: one(masterItems, {
    fields: [orderItems.masterItemId],
    references: [masterItems.id],
  }),
}))

export const orderPaymentsRelations = relations(orderPayments, ({ one }) => ({
  organization: one(organizations, {
    fields: [orderPayments.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [orderPayments.outletId],
    references: [outlets.id],
  }),
  order: one(orders, {
    fields: [orderPayments.orderId],
    references: [orders.id],
  }),
  paymentMethod: one(paymentMethods, {
    fields: [orderPayments.paymentMethodId],
    references: [paymentMethods.id],
  }),
  recordedByUser: one(users, {
    fields: [orderPayments.recordedBy],
    references: [users.id],
  }),
}))

export const orderProductionStepsRelations = relations(orderProductionSteps, ({ one }) => ({
  organization: one(organizations, {
    fields: [orderProductionSteps.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [orderProductionSteps.outletId],
    references: [outlets.id],
  }),
  order: one(orders, {
    fields: [orderProductionSteps.orderId],
    references: [orders.id],
  }),
  orderLine: one(orderLines, {
    fields: [orderProductionSteps.orderLineId],
    references: [orderLines.id],
  }),
  completedByUser: one(users, {
    fields: [orderProductionSteps.completedByUserId],
    references: [users.id],
  }),
}))

export const orderDeletionRequestsRelations = relations(orderDeletionRequests, ({ one }) => ({
  organization: one(organizations, {
    fields: [orderDeletionRequests.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [orderDeletionRequests.outletId],
    references: [outlets.id],
  }),
  order: one(orders, {
    fields: [orderDeletionRequests.orderId],
    references: [orders.id],
  }),
  requestedByUser: one(users, {
    fields: [orderDeletionRequests.requestedByUserId],
    references: [users.id],
    relationName: 'deletion_requests_requester',
  }),
  resolvedByUser: one(users, {
    fields: [orderDeletionRequests.resolvedByUserId],
    references: [users.id],
    relationName: 'deletion_requests_resolver',
  }),
}))

export const courierTasksRelations = relations(courierTasks, ({ one }) => ({
  organization: one(organizations, {
    fields: [courierTasks.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [courierTasks.outletId],
    references: [outlets.id],
  }),
  order: one(orders, {
    fields: [courierTasks.orderId],
    references: [orders.id],
  }),
  courierUser: one(users, {
    fields: [courierTasks.courierUserId],
    references: [users.id],
    relationName: 'courier_tasks_assignee',
  }),
}))

export const waNotificationLogsRelations = relations(waNotificationLogs, ({ one }) => ({
  organization: one(organizations, {
    fields: [waNotificationLogs.organizationId],
    references: [organizations.id],
  }),
  outlet: one(outlets, {
    fields: [waNotificationLogs.outletId],
    references: [outlets.id],
  }),
  order: one(orders, {
    fields: [waNotificationLogs.orderId],
    references: [orders.id],
  }),
  sentByUser: one(users, {
    fields: [waNotificationLogs.sentByUserId],
    references: [users.id],
  }),
}))

const dbSchemaEntries = {
  appRole,
  auditAction,
  staffRole,
  serviceUnit,
  paymentTiming,
  paymentChannel,
  paymentStatus,
  orderStatus,
  deletionStatus,
  courierTaskType,
  courierTaskStatus,
  inventoryMovementType,
  organizations,
  users,
  memberships,
  auditLogs,
  outlets,
  staffProfiles,
  customers,
  services,
  fragrances,
  masterItems,
  paymentMethods,
  vouchers,
  inventoryItems,
  serviceInventoryUsages,
  inventoryMovements,
  orders,
  orderLines,
  orderItems,
  orderPayments,
  orderProductionSteps,
  orderDeletionRequests,
  courierTasks,
  waNotificationLogs,
  organizationsRelations,
  usersRelations,
  membershipsRelations,
  auditLogsRelations,
  outletsRelations,
  staffProfilesRelations,
  customersRelations,
  servicesRelations,
  fragrancesRelations,
  masterItemsRelations,
  paymentMethodsRelations,
  vouchersRelations,
  inventoryItemsRelations,
  serviceInventoryUsagesRelations,
  inventoryMovementsRelations,
  ordersRelations,
  orderLinesRelations,
  orderItemsRelations,
  orderPaymentsRelations,
  orderProductionStepsRelations,
  orderDeletionRequestsRelations,
  courierTasksRelations,
  waNotificationLogsRelations,
}

export type DbSchema = typeof dbSchemaEntries & {
  readonly dbSchema: DbSchema
}

export const dbSchema: DbSchema = Object.defineProperty({ ...dbSchemaEntries }, 'dbSchema', {
  enumerable: false,
  get: (): DbSchema => dbSchema,
}) as DbSchema

export type OrganizationRowDTO = typeof organizations.$inferSelect
export type CreateOrganizationRowDTO = typeof organizations.$inferInsert
export type UserRowDTO = typeof users.$inferSelect
export type CreateUserRowDTO = typeof users.$inferInsert
export type MembershipRowDTO = typeof memberships.$inferSelect
export type CreateMembershipRowDTO = typeof memberships.$inferInsert
export type AuditLogRowDTO = typeof auditLogs.$inferSelect
export type CreateAuditLogRowDTO = typeof auditLogs.$inferInsert

export type OutletRowDTO = typeof outlets.$inferSelect
export type CreateOutletRowDTO = typeof outlets.$inferInsert
export type StaffProfileRowDTO = typeof staffProfiles.$inferSelect
export type CreateStaffProfileRowDTO = typeof staffProfiles.$inferInsert
export type CustomerRowDTO = typeof customers.$inferSelect
export type CreateCustomerRowDTO = typeof customers.$inferInsert
export type ServiceRowDTO = typeof services.$inferSelect
export type CreateServiceRowDTO = typeof services.$inferInsert
export type FragranceRowDTO = typeof fragrances.$inferSelect
export type CreateFragranceRowDTO = typeof fragrances.$inferInsert
export type MasterItemRowDTO = typeof masterItems.$inferSelect
export type CreateMasterItemRowDTO = typeof masterItems.$inferInsert
export type PaymentMethodRowDTO = typeof paymentMethods.$inferSelect
export type CreatePaymentMethodRowDTO = typeof paymentMethods.$inferInsert
export type VoucherRowDTO = typeof vouchers.$inferSelect
export type CreateVoucherRowDTO = typeof vouchers.$inferInsert
export type InventoryItemRowDTO = typeof inventoryItems.$inferSelect
export type CreateInventoryItemRowDTO = typeof inventoryItems.$inferInsert
export type ServiceInventoryUsageRowDTO = typeof serviceInventoryUsages.$inferSelect
export type CreateServiceInventoryUsageRowDTO = typeof serviceInventoryUsages.$inferInsert
export type InventoryMovementRowDTO = typeof inventoryMovements.$inferSelect
export type CreateInventoryMovementRowDTO = typeof inventoryMovements.$inferInsert
export type OrderRowDTO = typeof orders.$inferSelect
export type CreateOrderRowDTO = typeof orders.$inferInsert
export type OrderLineRowDTO = typeof orderLines.$inferSelect
export type CreateOrderLineRowDTO = typeof orderLines.$inferInsert
export type OrderItemRowDTO = typeof orderItems.$inferSelect
export type CreateOrderItemRowDTO = typeof orderItems.$inferInsert
export type OrderPaymentRowDTO = typeof orderPayments.$inferSelect
export type CreateOrderPaymentRowDTO = typeof orderPayments.$inferInsert
export type OrderProductionStepRowDTO = typeof orderProductionSteps.$inferSelect
export type CreateOrderProductionStepRowDTO = typeof orderProductionSteps.$inferInsert
export type OrderDeletionRequestRowDTO = typeof orderDeletionRequests.$inferSelect
export type CreateOrderDeletionRequestRowDTO = typeof orderDeletionRequests.$inferInsert
export type CourierTaskRowDTO = typeof courierTasks.$inferSelect
export type CreateCourierTaskRowDTO = typeof courierTasks.$inferInsert
export type WaNotificationLogRowDTO = typeof waNotificationLogs.$inferSelect
export type CreateWaNotificationLogRowDTO = typeof waNotificationLogs.$inferInsert
