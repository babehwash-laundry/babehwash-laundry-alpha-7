# Task 11: Web Core Data Management (`/app/core-data`)

- **Wave**: 4
- **Depends On**: Task 09
- **Status**: Todo

## Objective

Build the Owner **Core Data** workspace at `/app/core-data` (desktop/tablet-first with `sidebar-07` on wide screens, automatically adapting to mobile bottom nav + bottom sheets on phone `< 768px`) covering all master setup tabs: Outlet, Layanan/Produk (workflow steps + inventory recipes), Parfum, Item, Inventori, Payment Method, Kupon/Voucher, and Akun Karyawan.

## Context & Constraints

- Strictly accessible to `owner` (and `admin`); show clear access guard for other roles.
- Use tab-scoped fetching so only the active tab fetches its paginated data.
- Follow `tactile-design/references/mobile.md`:
  - All create/edit forms use `ResponsiveModal` (Dialog on desktop, draggable **Bottom Sheet** on `< 768px`).
  - On `< 768px`, render compact list cards (`>= 44px` tap targets, zero horizontal scroll) instead of wide multi-column tables; use sideways-scrollable pill strip (`20px` edge fade) for tab bar.
  - Zero CLS skeletons and bottom-center toasts.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/core-data.tsx`
- `apps/web/src/components/core-data/` (all files inside)

## Implementation Steps

1. Create `/app/core-data` tabbed page (`Outlet`, `Layanan`, `Parfum`, `Item`, `Inventori`, `Pembayaran`, `Voucher`, `Karyawan`) with scrollable pill tabs on phone.
2. Build `OutletPanel` (multi-outlet list + form with logo upload, S&K layanan, tax/service fee config, and write-only Fonnte token input).
3. Build `ServicesPanel` allowing Owner to toggle which production steps apply per service (`Label`, `Sortir`, `Cleaning`, `Spotting`, `Detailing`, `Cuci`, `Kering`, `Setrika`, `Lipat`, `Pengemasan`, `Rak Penyimpanan`) and bind `service_inventory_usages` recipes.
4. Build `InventoryPanel` (current stock, low-stock badge, restock/opname adjustment sheet, and movement history).
5. Build `CatalogPanels` (`Fragrances`, `MasterItems`, `PaymentMethods`, `Vouchers`) and `StaffPanel` (assign `cashier`, `workshop`, `courier` to outlets).

## Acceptance Criteria

- [ ] Owner can manage multiple outlets, services with custom workflow steps, inventory recipes, payment methods, vouchers, and staff accounts.
- [ ] On `< 768px`, all forms open in Bottom Sheets and lists render cleanly without horizontal overflow.

## Verification

```bash
bun run typecheck && bun run lint && bun run lint:tw
```
