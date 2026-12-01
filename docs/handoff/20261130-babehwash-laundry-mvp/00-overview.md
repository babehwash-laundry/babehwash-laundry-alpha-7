# Handoff Overview: BabehWash Laundry MVP (Project LA)

- **Date**: 2026-11-30
- **Goal**: Build the multi-outlet BabehWash Laundry MVP covering public order tracking, Owner Core Data setup, Cashier POS (order, cart, payment, item photos, Bluetooth thermal print, PDF invoice, Fonnte WA), Workshop production checklist, Courier pickup/delivery, and auto-deducting inventory.

## Architecture & Shared Contracts

- **Stack & Tooling**: `bun` workspaces (`apps/web` TanStack Start + React 19 + shadcn/ui preset `b3Z4MR346a`, `apps/api` Hono + Drizzle ORM on Cloudflare Workers + Hyperdrive + R2, `packages/shared` Zod `zod/v4-mini` contracts).
- **Multi-Outlet & RBAC**:
  - Extends baseline `organizations`, `users`, `memberships`, and `audit_logs` (`0000_baseline.sql`).
  - `outlets` belong to `organizations`; `staff_profiles` bind `user_id` to `outlet_id` and operational role (`owner`, `cashier`, `workshop`, `courier`).
  - `owner` can switch active outlet across the organization; outlet staff are scoped to their assigned outlet.
- **Adaptive Mobile-First Device & Shell Matrix per Role**:
  - **Pelanggan (`/`, `/track/$orderNumber`)**: 100% mobile-first — compact single-column layout, prominent camera QR scan & order-number input, vertical production timeline.
  - **Kurir (`/app/courier`)**: 100% mobile-first — bottom navigation bar, large task cards (`>= 44px` touch targets, zero horizontal scroll), thumb-zone primary CTA, 1-tap camera (`capture="environment"`) for proof photo, and bottom sheet for confirmation.
  - **Workshop (`/app/production`)**: mobile-first — bottom navigation bar, thumb-zone QR production label scan CTA, one-handed tap-friendly (`>= 44px`) per-service checklist rows, and bottom sheet for storage rack (`Rak Penyimpanan`) selection.
  - **Kasir (`/app/pos`, `/app/orders`)**: mobile/tablet-first — sequential 1-column flow on phone (2-column on tablet/desktop), sticky thumb-zone bottom bar (total + primary CTA), direct phone camera capture for item evidence photos, and bottom sheet on phone (`< 768px`) for receipt preview, Bluetooth thermal print, and Fonnte WA send.
  - **Owner (`/app`, `/app/core-data`, `/app/orders` Deletion Approval tab)**: desktop/tablet-first with `sidebar-07` on wide viewports + outlet switcher, automatically adapting to mobile bottom navigation + bottom sheets on phone (`< 768px`).
- **Tactile Mobile-First UI Standards**:
  - Follow the `tactile-design` skill from `fullstack-mvp-kit` (especially `references/mobile.md`) + `antislop` (`during` mode), keeping active preset `b3Z4MR346a`.
  - On phone (`< 768px`): modals/forms render as draggable **Bottom Sheets** (`100dvh`, `env(safe-area-inset-*)`, `translate` drag dismiss), minimum `44px` touch targets, `16px` input text (prevents iOS zoom), `15px` mobile body floor, and compact card/list rows replacing wide tables (no horizontal page scroll).
  - Server-side pagination + `/summary` endpoints, Zero CLS skeletons, bottom-center toasts, and mandatory quality gate (`format:check`, `lint`, `lint:tw`, `typecheck`, `test`, `build`).
- **Key Integrations**:
  - **Fonnte WhatsApp Gateway** (`https://api.fonnte.com/send`) for automated WA invoice delivery, configured via server-side secrets/outlet settings.
  - **Cloudflare R2** private bucket for outlet logos, order item evidence photos, and courier proof photos (lossy WebP compressed).
  - **Web Bluetooth / Thermal Print** (`58mm`/`80mm`) + **PDF Invoice** + **QR Label** generation & camera/manual scan.
  - **Automatic Inventory Deduction**: Submitting an order atomically deducts `inventory_items.stock_qty` based on `service_inventory_usages` recipes and writes `inventory_movements` logs.

## Parallel Execution Plan

> **GitHub Issues Workflow (Wajib):** Setiap task di bawah terhubung ke GitHub Issue pada `babehwash-laundry/babehwash-laundry-alpha-7`. Worker `/swarm` wajib mencantumkan referensi issue (`Refs #N` pada commit dan `Closes #N` pada PR) serta menutup/memperbarui status issue saat verifikasi selesai.

### Wave 1 (Start Immediately in Parallel)

- [ ] [01-shared-domain-contracts.md](./01-shared-domain-contracts.md) (#1) - Shared `zod/v4-mini` DTOs, enums, and API schemas for all laundry domains
- [ ] [02-db-schema-migration-and-staging.md](./02-db-schema-migration-and-staging.md) (#2) - Drizzle schema, `0001_laundry_domain.sql` migration, RLS, seed, and Staging DB apply
- [ ] [03-infra-r2-and-fonnte-client.md](./03-infra-r2-and-fonnte-client.md) (#3) - Cloudflare R2 bucket provisioning, env config, and Fonnte WhatsApp API client

### Wave 2 (After Wave 1)

- [ ] [04-api-core-data-outlets-staff.md](./04-api-core-data-outlets-staff.md) (#4) - Outlets, Staff Profiles, and Owner registration repositories & routes (Depends on: `01`, `02`, `03`)
- [ ] [05-api-catalog-and-inventory.md](./05-api-catalog-and-inventory.md) (#5) - Services, workflow steps, fragrances, items, payment methods, vouchers, and inventory repositories & routes (Depends on: `01`, `02`)
- [ ] [06-api-customers-and-orders.md](./06-api-customers-and-orders.md) (#6) - Customers, POS Orders (SKU/QR, auto-deduct inventory, R2 item photos, payments, Fonnte WA), and Deletion Requests (Depends on: `01`, `02`, `03`)
- [ ] [07-api-production-courier-public.md](./07-api-production-courier-public.md) (#7) - Workshop production checklist/QR lookup, Courier tasks/proofs, and Public track API (Depends on: `01`, `02`)

### Wave 3 (After Wave 2)

- [ ] [08-api-wiring-and-rbac-middleware.md](./08-api-wiring-and-rbac-middleware.md) (#8) - Wire all Hono sub-routers into `app.ts`, outlet-scoped RBAC middleware, and `/me` staff context (Depends on: `04`, `05`, `06`, `07`)
- [ ] [09-web-shell-rbac-and-services.md](./09-web-shell-rbac-and-services.md) (#9) - Adaptive role-based shell (sidebar + mobile bottom nav), bottom-sheet primitive, tactile mobile CSS, outlet store, and API hooks (Depends on: `01`, `08`)
- [ ] [10-web-public-landing-track-register.md](./10-web-public-landing-track-register.md) (#10) - 100% mobile-first public landing, `/track/$orderNumber` QR/number tracker, and Owner registration (Depends on: `01`, `08`)

### Wave 4 (After Wave 3)

- [ ] [11-web-core-data-management.md](./11-web-core-data-management.md) (#11) - `/app/core-data` Owner management (desktop/tablet-first + mobile bottom sheets & card lists) (Depends on: `09`)
- [ ] [12-web-pos-cashier-flow.md](./12-web-pos-cashier-flow.md) (#12) - `/app/pos` mobile/tablet-first Cashier flow with thumb-zone bottom bar, camera photos, and bottom-sheet receipt/print/WA (Depends on: `09`)
- [ ] [13-web-orders-and-deletion-approval.md](./13-web-orders-and-deletion-approval.md) (#13) - `/app/orders` mobile card rows / desktop table, bottom-sheet detail/settlement, and Owner Deletion Approval tab (Depends on: `09`)
- [ ] [14-web-workshop-production.md](./14-web-workshop-production.md) (#14) - `/app/production` mobile-first Workshop queue, thumb-zone QR scan, >=44px checklist, and bottom-sheet rack picker (Depends on: `09`)
- [ ] [15-web-courier-and-dashboard.md](./15-web-courier-and-dashboard.md) (#15) - `/app/courier` 100% mobile-first task board & `/app` adaptive role KPI Dashboard (Depends on: `09`)

### Wave 5 (After Wave 4)

- [ ] [16-e2e-staging-qa-and-cleanup.md](./16-e2e-staging-qa-and-cleanup.md) (#16) - Full quality gate, live Staging browser verification across viewports, mobile tactile & CWV/a11y audit, and cleanup (Depends on: `10`, `11`, `12`, `13`, `14`, `15`)
