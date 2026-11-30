# Task 02: Database Schema, Migration, & Staging Apply

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Create the Drizzle schema, SQL migration `0001_laundry_domain.sql` with RLS policies, seed script, and apply `0000_baseline.sql` + `0001_laundry_domain.sql` to the Staging Supabase database via MCP.

## Context & Constraints

- Must preserve `0000_baseline.sql` (`organizations`, `users`, `memberships`, `audit_logs`, `is_org_member`, `has_org_role`, `set_updated_at`).
- Register `0001_laundry_domain` in `apps/api/drizzle/meta/_journal.json`.
- Apply migrations to Staging using `supabase-babehwash-laundry-alpha-7-stg` MCP (`apply_migration`). Never touch `prod` MCP.
- All domain tables must include `organization_id` (and `outlet_id` where outlet-scoped) plus RLS policies using `public.is_org_member(organization_id)`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/drizzle/0001_laundry_domain.sql`
- `apps/api/drizzle/meta/_journal.json`
- `apps/api/src/db/schema.ts`
- `apps/api/src/db/seed.ts`

## Implementation Steps

1. Write `apps/api/drizzle/0001_laundry_domain.sql` creating enums (`staff_role`, `service_unit`, `payment_timing`, `payment_channel`, `order_status`, `deletion_status`, `courier_task_type`, `courier_task_status`, `inventory_movement_type`) and tables:
   - `outlets`, `staff_profiles`, `customers`
   - `services`, `fragrances`, `master_items`, `payment_methods`, `vouchers`
   - `inventory_items`, `service_inventory_usages`, `inventory_movements`
   - `orders`, `order_lines`, `order_items`, `order_payments`, `order_production_steps`, `order_deletion_requests`, `courier_tasks`, `wa_notification_logs`
   - Indexes on `(organization_id, outlet_id, created_at)`, `orders.order_number` (unique per org), `customers.whatsapp_number`, and `updated_at` triggers.
   - Enable RLS and attach org-member policies on all new tables.
2. Update `apps/api/drizzle/meta/_journal.json` with entry for `0001_laundry_domain`.
3. Update `apps/api/src/db/schema.ts` with Drizzle `pgTable` definitions and `relations(...)` so `db.query.*` works across all repositories.
4. Update `apps/api/src/db/seed.ts` with idempotent sample outlet, services, fragrances, master items, payment methods, and inventory items.
5. Apply `0000_baseline.sql` and `0001_laundry_domain.sql` to `supabase-babehwash-laundry-alpha-7-stg` via MCP and verify with `list_tables`.

## Acceptance Criteria

- [ ] `0000_baseline.sql` and `0001_laundry_domain.sql` are applied cleanly on Staging Supabase.
- [ ] `apps/api/src/db/schema.ts` defines all tables and Drizzle relations without type errors.
- [ ] `apps/api/drizzle/meta/_journal.json` matches the migration files.

## Verification

```bash
bun run typecheck && bun run lint
```
