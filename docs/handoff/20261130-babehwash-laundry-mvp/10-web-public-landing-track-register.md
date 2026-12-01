# Task 10: Mobile-First Public Landing, QR/Order Tracker, & Owner Registration

- **Wave**: 3
- **Depends On**: Task 01, Task 08
- **Status**: Todo

## Objective

Build the 100% mobile-first public pages: `/` (brand landing + prominent QR scan & order-number tracking search), `/track/$orderNumber` (vertical production timeline & payment status), and `/register` (Owner sign-up + initial organization/outlet onboarding).

## Context & Constraints

- Follow the `tactile-design` skill from `fullstack-mvp-kit` (`references/mobile.md`) + `antislop` (`during` mode) + `product-copy` rule using preset `b3Z4MR346a`.
- 100% mobile-first single-column layout (`20px` side gutters on phone, `>= 44px` tap targets, `16px` input fields, full-width stacked primary actions).
- Ensure Zero CLS skeletons while `/api/public/track/:orderNumber` loads.
- `/track/$orderNumber` must work cleanly when scanned from a printed QR receipt or label, showing a clear vertical step timeline without exposing customer PII.
- `/register` matches diagram fields: `Username / Nama`, `Email`, `Nomor Telepon`, `Password`, and `Nama Usaha / Outlet Pertama`, creating Supabase Auth user and calling `POST /api/staff/register-owner`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/index.tsx`
- `apps/web/src/routes/track.$orderNumber.tsx`
- `apps/web/src/routes/register.tsx`
- `apps/web/src/components/public/` (all files inside)

## Implementation Steps

1. Build `apps/web/src/routes/index.tsx` as a compact single-column mobile-first page featuring a prominent **Lacak Laundry** card (order-number field + camera QR scan button in bottom sheet/drawer), service highlights, and staff/owner login & register links.
2. Build `apps/web/src/routes/track.$orderNumber.tsx` displaying order number, outlet info, payment status badge, estimated completion date, and vertical step-by-step production progress timeline with timestamps.
3. Build `apps/web/src/routes/register.tsx` (`440px` max column on desktop, edge-friendly single column on mobile) for Owner registration (`Nama Lengkap`, `Email`, `Nomor Telepon`, `Password`, `Nama Outlet`) with validation and redirect to `/app/core-data`.
4. Create reusable mobile-first public components under `apps/web/src/components/public/` (vertical tracker timeline, QR camera scanner sheet with manual fallback, public header/footer).

## Acceptance Criteria

- [ ] `/`, `/track/<orderNumber>`, and `/register` render with zero horizontal scroll, `>= 44px` touch targets, and `16px` inputs on mobile (`390x844`).
- [ ] Entering or scanning a valid order number navigates to `/track/$orderNumber` and shows live production progress from Staging API.

## Verification

```bash
bun run typecheck && bun run lint && bun run lint:tw
```
