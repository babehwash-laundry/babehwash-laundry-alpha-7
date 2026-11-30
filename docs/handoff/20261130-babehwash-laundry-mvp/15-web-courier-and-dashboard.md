# Task 15: Mobile-First Courier Task Board (`/app/courier`) & Adaptive Dashboard (`/app`)

- **Wave**: 4
- **Depends On**: Task 09
- **Status**: Todo

## Objective

Build the 100% mobile-first Courier pickup/delivery interface at `/app/courier` (bottom navigation bar, large task cards `>= 44px`, thumb-zone primary CTA, 1-tap camera proof photo, bottom-sheet confirmation) and update `/app` Dashboard to adapt cleanly per role & viewport.

## Context & Constraints

- `/app/courier` is 100% mobile-first for field couriers:
  - Large single-column task cards (`>= 44px` touch targets, zero horizontal scroll) with customer name, address, 1-tap WhatsApp/Call link, and status badge.
  - Primary status progression button (`Mulai Jemput` / `Mulai Antar` / `Selesaikan`) positioned as a full-width thumb-zone CTA inside the card or sticky bottom action bar.
  - 1-tap camera capture (`accept="image/*" capture="environment"`) + **Bottom Sheet** confirmation before completing delivery/pickup and uploading WebP proof photo to R2.
- `/app` Dashboard:
  - `owner` / desktop: KPI summary cards, low-stock alert list, ECharts daily order/revenue chart, and quick actions.
  - Mobile & field roles (`cashier`, `workshop`, `courier`): compact single-column summary cards + immediate thumb-friendly role shortcut buttons (`Input Order Baru`, `Scan QR Produksi`, `Tugas Kurir Aktif`).

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/index.tsx`
- `apps/web/src/routes/_app/courier.tsx`
- `apps/web/src/components/courier/` (all files inside)
- `apps/web/src/components/dashboard/` (all files inside)

## Implementation Steps

1. Build `/app/courier` with filter pills (`Semua`, `Jemput`, `Antar`, `Selesai`), large single-column `CourierTaskCard` items (`>= 44px` targets), and `CreateCourierTaskSheet` (`ResponsiveModal`) for Owner/Cashier dispatch.
2. Build `CourierProofConfirmSheet` (`BottomSheet` on phone) with 1-tap camera photo input (`capture="environment"`), instant preview, optional note, and stacked thumb-friendly confirm CTA.
3. Update `/app` (`apps/web/src/routes/_app/index.tsx`) and `apps/web/src/components/dashboard/` to render live KPI cards from `/api/orders/summary`, low-stock alert card, responsive ECharts chart, and role-specific mobile quick-action cards.
4. Ensure Zero CLS skeletons and bottom-center toasts across all states.

## Acceptance Criteria

- [ ] `/app/courier` runs cleanly on phone (`390x844`) with zero horizontal scroll, `>= 44px` touch targets, 1-tap camera proof capture, and Bottom Sheet confirmation.
- [ ] `/app` adapts cleanly across `owner` (desktop + mobile), `cashier`, `workshop`, and `courier` without console errors or layout shift.

## Verification

```bash
bun run typecheck && bun run lint && bun run lint:tw
```
