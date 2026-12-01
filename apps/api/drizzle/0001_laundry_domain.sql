-- BabehWash Laundry MVP domain schema (idempotent, multi-tenant, RLS-enabled).
-- Preserves 0000_baseline.sql (organizations, users, memberships, audit_logs,
-- is_org_member, has_org_role, set_updated_at).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'staff_role') THEN
    CREATE TYPE public.staff_role AS ENUM ('owner', 'cashier', 'workshop', 'courier');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'service_unit') THEN
    CREATE TYPE public.service_unit AS ENUM ('kg', 'pcs', 'm2', 'pair', 'pasang', 'set', 'unit');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_timing') THEN
    CREATE TYPE public.payment_timing AS ENUM ('full_now', 'pay_on_pickup', 'down_payment');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_channel') THEN
    CREATE TYPE public.payment_channel AS ENUM ('cash', 'transfer', 'qris');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE public.payment_status AS ENUM ('unpaid', 'partial', 'paid');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE public.order_status AS ENUM (
      'received',
      'in_production',
      'ready',
      'ready_for_pickup',
      'ready_for_delivery',
      'out_for_delivery',
      'completed',
      'cancelled'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'deletion_status') THEN
    CREATE TYPE public.deletion_status AS ENUM ('pending', 'approved', 'rejected');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'courier_task_type') THEN
    CREATE TYPE public.courier_task_type AS ENUM ('pickup', 'delivery');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'courier_task_status') THEN
    CREATE TYPE public.courier_task_status AS ENUM (
      'pending',
      'assigned',
      'on_the_way',
      'done',
      'failed',
      'cancelled'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inventory_movement_type') THEN
    CREATE TYPE public.inventory_movement_type AS ENUM (
      'in',
      'out',
      'auto_deduct',
      'restore',
      'adjustment'
    );
  END IF;
END
$$;

-- 1. Outlets
CREATE TABLE IF NOT EXISTS public.outlets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  address text,
  phone text,
  logo_object_key text,
  fonnte_token text,
  tax_rate_bps integer NOT NULL DEFAULT 0,
  service_fee integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT outlets_tax_rate_bps_valid CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
  CONSTRAINT outlets_service_fee_non_negative CHECK (service_fee >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS outlets_org_code_unique
  ON public.outlets (organization_id, code);
CREATE INDEX IF NOT EXISTS outlets_org_created_idx
  ON public.outlets (organization_id, created_at);

-- 2. Staff Profiles
CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  role public.staff_role NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS staff_profiles_org_user_unique
  ON public.staff_profiles (organization_id, user_id);
CREATE INDEX IF NOT EXISTS staff_profiles_org_outlet_created_idx
  ON public.staff_profiles (organization_id, outlet_id, created_at);
CREATE INDEX IF NOT EXISTS staff_profiles_user_idx
  ON public.staff_profiles (user_id);

-- 3. Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  whatsapp_number text NOT NULL,
  gender text,
  address text,
  salutation text,
  birth_day_month text,
  institution text,
  email text,
  religion text,
  notes text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customers_gender_valid CHECK (gender IS NULL OR gender IN ('male', 'female'))
);

CREATE INDEX IF NOT EXISTS customers_whatsapp_idx
  ON public.customers (whatsapp_number);
CREATE INDEX IF NOT EXISTS customers_org_whatsapp_idx
  ON public.customers (organization_id, whatsapp_number);
CREATE INDEX IF NOT EXISTS customers_org_outlet_created_idx
  ON public.customers (organization_id, outlet_id, created_at);

-- 4. Services
CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  unit public.service_unit NOT NULL DEFAULT 'kg',
  price integer NOT NULL DEFAULT 0,
  estimated_hours integer NOT NULL DEFAULT 24,
  workflow_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT services_price_non_negative CHECK (price >= 0),
  CONSTRAINT services_estimated_hours_non_negative CHECK (estimated_hours >= 0)
);

CREATE INDEX IF NOT EXISTS services_org_outlet_created_idx
  ON public.services (organization_id, outlet_id, created_at);

-- 5. Fragrances
CREATE TABLE IF NOT EXISTS public.fragrances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fragrances_org_outlet_created_idx
  ON public.fragrances (organization_id, outlet_id, created_at);

-- 6. Master Items
CREATE TABLE IF NOT EXISTS public.master_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS master_items_org_outlet_created_idx
  ON public.master_items (organization_id, outlet_id, created_at);

-- 7. Payment Methods
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  name text NOT NULL,
  channel public.payment_channel NOT NULL,
  account_number text,
  account_holder text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_methods_org_outlet_created_idx
  ON public.payment_methods (organization_id, outlet_id, created_at);

-- 8. Vouchers
CREATE TABLE IF NOT EXISTS public.vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  code text NOT NULL,
  discount_type text NOT NULL DEFAULT 'fixed',
  value integer NOT NULL DEFAULT 0,
  min_subtotal integer NOT NULL DEFAULT 0,
  max_discount integer,
  usage_limit integer,
  used_count integer NOT NULL DEFAULT 0,
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vouchers_discount_type_valid CHECK (discount_type IN ('fixed', 'percent')),
  CONSTRAINT vouchers_value_non_negative CHECK (value >= 0),
  CONSTRAINT vouchers_min_subtotal_non_negative CHECK (min_subtotal >= 0),
  CONSTRAINT vouchers_max_discount_non_negative CHECK (max_discount IS NULL OR max_discount >= 0),
  CONSTRAINT vouchers_used_count_non_negative CHECK (used_count >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS vouchers_org_code_unique
  ON public.vouchers (organization_id, code);
CREATE INDEX IF NOT EXISTS vouchers_org_outlet_created_idx
  ON public.vouchers (organization_id, outlet_id, created_at);

-- 9. Inventory Items
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE CASCADE,
  name text NOT NULL,
  unit text NOT NULL DEFAULT 'ml',
  stock_qty numeric(12, 3) NOT NULL DEFAULT 0,
  min_stock_qty numeric(12, 3) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inventory_items_org_outlet_created_idx
  ON public.inventory_items (organization_id, outlet_id, created_at);

-- 10. Service Inventory Usages (Recipe)
CREATE TABLE IF NOT EXISTS public.service_inventory_usages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  qty_per_service_unit numeric(12, 3) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT service_inventory_usages_qty_non_negative CHECK (qty_per_service_unit >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS service_inventory_usages_service_item_unique
  ON public.service_inventory_usages (service_id, inventory_item_id);
CREATE INDEX IF NOT EXISTS service_inventory_usages_org_idx
  ON public.service_inventory_usages (organization_id);
CREATE INDEX IF NOT EXISTS service_inventory_usages_item_idx
  ON public.service_inventory_usages (inventory_item_id);

-- 11. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  order_number text NOT NULL,
  qr_token text NOT NULL,
  order_date timestamptz NOT NULL DEFAULT now(),
  estimated_ready_at timestamptz,
  status public.order_status NOT NULL DEFAULT 'received',
  payment_timing public.payment_timing NOT NULL DEFAULT 'full_now',
  payment_status public.payment_status NOT NULL DEFAULT 'unpaid',
  voucher_id uuid REFERENCES public.vouchers(id) ON DELETE SET NULL,
  voucher_code text,
  subtotal integer NOT NULL DEFAULT 0,
  discount_amount integer NOT NULL DEFAULT 0,
  tax_amount integer NOT NULL DEFAULT 0,
  service_fee integer NOT NULL DEFAULT 0,
  total_amount integer NOT NULL DEFAULT 0,
  paid_amount integer NOT NULL DEFAULT 0,
  storage_rack text,
  needs_pickup boolean NOT NULL DEFAULT false,
  needs_delivery boolean NOT NULL DEFAULT false,
  note text,
  deleted_at timestamptz,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_subtotal_non_negative CHECK (subtotal >= 0),
  CONSTRAINT orders_discount_non_negative CHECK (discount_amount >= 0),
  CONSTRAINT orders_tax_non_negative CHECK (tax_amount >= 0),
  CONSTRAINT orders_service_fee_non_negative CHECK (service_fee >= 0),
  CONSTRAINT orders_total_non_negative CHECK (total_amount >= 0),
  CONSTRAINT orders_paid_non_negative CHECK (paid_amount >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS orders_org_order_number_unique
  ON public.orders (organization_id, order_number);
CREATE UNIQUE INDEX IF NOT EXISTS orders_org_qr_token_unique
  ON public.orders (organization_id, qr_token);
CREATE INDEX IF NOT EXISTS orders_org_outlet_created_idx
  ON public.orders (organization_id, outlet_id, created_at);
CREATE INDEX IF NOT EXISTS orders_customer_idx
  ON public.orders (customer_id);
CREATE INDEX IF NOT EXISTS orders_org_outlet_status_idx
  ON public.orders (organization_id, outlet_id, status);

-- 12. Inventory Movements (Append-Only)
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  movement_type public.inventory_movement_type NOT NULL,
  quantity_delta numeric(12, 3) NOT NULL,
  balance_after numeric(12, 3) NOT NULL,
  note text,
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inventory_movements_org_outlet_created_idx
  ON public.inventory_movements (organization_id, outlet_id, created_at);
CREATE INDEX IF NOT EXISTS inventory_movements_item_created_idx
  ON public.inventory_movements (inventory_item_id, created_at);
CREATE INDEX IF NOT EXISTS inventory_movements_order_idx
  ON public.inventory_movements (order_id);

-- 13. Order Lines
CREATE TABLE IF NOT EXISTS public.order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  service_name_snapshot text NOT NULL,
  service_unit_snapshot public.service_unit NOT NULL,
  fragrance_id uuid REFERENCES public.fragrances(id) ON DELETE SET NULL,
  fragrance_name_snapshot text,
  quantity numeric(10, 3) NOT NULL,
  unit_price integer NOT NULL,
  subtotal integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_lines_quantity_positive CHECK (quantity > 0),
  CONSTRAINT order_lines_unit_price_non_negative CHECK (unit_price >= 0),
  CONSTRAINT order_lines_subtotal_non_negative CHECK (subtotal >= 0)
);

CREATE INDEX IF NOT EXISTS order_lines_order_idx
  ON public.order_lines (order_id);
CREATE INDEX IF NOT EXISTS order_lines_org_outlet_created_idx
  ON public.order_lines (organization_id, outlet_id, created_at);

-- 14. Order Items
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_line_id uuid REFERENCES public.order_lines(id) ON DELETE CASCADE,
  master_item_id uuid REFERENCES public.master_items(id) ON DELETE SET NULL,
  name text NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  note text,
  photo_object_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_quantity_positive CHECK (quantity >= 1)
);

CREATE INDEX IF NOT EXISTS order_items_order_idx
  ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_order_line_idx
  ON public.order_items (order_line_id);
CREATE INDEX IF NOT EXISTS order_items_org_outlet_created_idx
  ON public.order_items (organization_id, outlet_id, created_at);

-- 15. Order Payments (Append-Only Financial Record)
CREATE TABLE IF NOT EXISTS public.order_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  payment_method_id uuid REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  channel public.payment_channel NOT NULL,
  amount integer NOT NULL,
  reference_code text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_payments_amount_positive CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS order_payments_order_idx
  ON public.order_payments (order_id);
CREATE INDEX IF NOT EXISTS order_payments_org_outlet_created_idx
  ON public.order_payments (organization_id, outlet_id, created_at);

-- 16. Order Production Steps
CREATE TABLE IF NOT EXISTS public.order_production_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_line_id uuid REFERENCES public.order_lines(id) ON DELETE CASCADE,
  step_key text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_required boolean NOT NULL DEFAULT true,
  is_done boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  completed_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  completed_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_production_steps_order_idx
  ON public.order_production_steps (order_id, sort_order);
CREATE INDEX IF NOT EXISTS order_production_steps_org_outlet_created_idx
  ON public.order_production_steps (organization_id, outlet_id, created_at);

-- 17. Order Deletion Requests
CREATE TABLE IF NOT EXISTS public.order_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  requested_by_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  status public.deletion_status NOT NULL DEFAULT 'pending',
  resolved_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_deletion_requests_order_idx
  ON public.order_deletion_requests (order_id);
CREATE INDEX IF NOT EXISTS order_deletion_requests_org_outlet_created_idx
  ON public.order_deletion_requests (organization_id, outlet_id, created_at);
CREATE INDEX IF NOT EXISTS order_deletion_requests_org_status_idx
  ON public.order_deletion_requests (organization_id, status);

-- 18. Courier Tasks
CREATE TABLE IF NOT EXISTS public.courier_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  task_type public.courier_task_type NOT NULL,
  status public.courier_task_status NOT NULL DEFAULT 'pending',
  courier_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  address text,
  note text,
  proof_object_key text,
  scheduled_at timestamptz,
  completed_at timestamptz,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS courier_tasks_order_idx
  ON public.courier_tasks (order_id);
CREATE INDEX IF NOT EXISTS courier_tasks_courier_status_idx
  ON public.courier_tasks (courier_user_id, status);
CREATE INDEX IF NOT EXISTS courier_tasks_org_outlet_created_idx
  ON public.courier_tasks (organization_id, outlet_id, created_at);

-- 19. WhatsApp Notification Logs (Append-Only)
CREATE TABLE IF NOT EXISTS public.wa_notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  outlet_id uuid NOT NULL REFERENCES public.outlets(id) ON DELETE RESTRICT,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  recipient_phone text NOT NULL,
  message_body text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  provider_message_id text,
  provider_response jsonb,
  error_message text,
  sent_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wa_notification_logs_order_idx
  ON public.wa_notification_logs (order_id);
CREATE INDEX IF NOT EXISTS wa_notification_logs_org_outlet_created_idx
  ON public.wa_notification_logs (organization_id, outlet_id, created_at);

-- Updated-at Triggers
DO $$
DECLARE
  tbl text;
  trig_name text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'outlets',
    'staff_profiles',
    'customers',
    'services',
    'fragrances',
    'master_items',
    'payment_methods',
    'vouchers',
    'inventory_items',
    'service_inventory_usages',
    'orders',
    'order_lines',
    'order_items',
    'order_production_steps',
    'order_deletion_requests',
    'courier_tasks'
  ]
  LOOP
    trig_name := tbl || '_set_updated_at';
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = trig_name) THEN
      EXECUTE format(
        'CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
        trig_name,
        tbl
      );
    END IF;
  END LOOP;
END
$$;

-- Enable Row-Level Security on all domain tables
ALTER TABLE public.outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fragrances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_inventory_usages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_production_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courier_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_notification_logs ENABLE ROW LEVEL SECURITY;

-- Org-scoped RLS Policies
DO $$
DECLARE
  tbl text;
  pol_name text;
BEGIN
  -- Standard mutable org-scoped tables (full member read/write)
  FOREACH tbl IN ARRAY ARRAY[
    'outlets',
    'staff_profiles',
    'customers',
    'services',
    'fragrances',
    'master_items',
    'payment_methods',
    'vouchers',
    'inventory_items',
    'service_inventory_usages',
    'order_lines',
    'order_items',
    'order_production_steps',
    'order_deletion_requests',
    'courier_tasks'
  ]
  LOOP
    pol_name := tbl || '_org_member_select';
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = pol_name
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_org_member(organization_id))',
        pol_name,
        tbl
      );
    END IF;

    pol_name := tbl || '_org_member_insert';
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = pol_name
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_org_member(organization_id))',
        pol_name,
        tbl
      );
    END IF;

    pol_name := tbl || '_org_member_update';
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = pol_name
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.is_org_member(organization_id)) WITH CHECK (public.is_org_member(organization_id))',
        pol_name,
        tbl
      );
    END IF;

    pol_name := tbl || '_org_member_delete';
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = pol_name
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.is_org_member(organization_id))',
        pol_name,
        tbl
      );
    END IF;
  END LOOP;

  -- Soft-deletable orders table (filter deleted_at IS NULL on SELECT; owner-only hard DELETE)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_org_member_select'
  ) THEN
    CREATE POLICY orders_org_member_select ON public.orders
      FOR SELECT TO authenticated
      USING (public.is_org_member(organization_id) AND deleted_at IS NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_org_member_insert'
  ) THEN
    CREATE POLICY orders_org_member_insert ON public.orders
      FOR INSERT TO authenticated
      WITH CHECK (public.is_org_member(organization_id));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_org_member_update'
  ) THEN
    CREATE POLICY orders_org_member_update ON public.orders
      FOR UPDATE TO authenticated
      USING (public.is_org_member(organization_id))
      WITH CHECK (public.is_org_member(organization_id));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_owner_delete'
  ) THEN
    CREATE POLICY orders_owner_delete ON public.orders
      FOR DELETE TO authenticated
      USING (public.has_org_role(organization_id, ARRAY['owner']::public.app_role[]));
  END IF;

  -- Append-only history/financial tables (SELECT + INSERT only; no UPDATE/DELETE for regular users)
  FOREACH tbl IN ARRAY ARRAY[
    'inventory_movements',
    'order_payments',
    'wa_notification_logs'
  ]
  LOOP
    pol_name := tbl || '_org_member_select';
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = pol_name
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_org_member(organization_id))',
        pol_name,
        tbl
      );
    END IF;

    pol_name := tbl || '_org_member_insert';
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = pol_name
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_org_member(organization_id))',
        pol_name,
        tbl
      );
    END IF;
  END LOOP;
END
$$;
