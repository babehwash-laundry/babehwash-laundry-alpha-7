# Task 13: Web Orders List, Settlement, & Owner Deletion Approval (`/app/orders`)

- **Wave**: 4
- **Depends On**: Task 09
- **Status**: Todo

## Objective

Build `/app/orders` with mobile-first compact order cards (`< 768px`, zero horizontal scroll) and desktop/tablet table view, bottom-sheet detail/settlement (`Pelunasan`)/edit/delete-request actions on phone, and the Owner/Admin-only **Persetujuan Hapus Transaksi** tab.

## Context & Constraints

- Per diagram: *"Daftar transaksi yang perlu dihapus, tab ini hanya bisa dibuka oleh admin / owner."*
- Fetch `/api/orders/summary` for top KPI strip (Total Transaksi, Belum Lunas, Menunggu Persetujuan Hapus, Total Omzet) with server-side pagination + search + status filters.
- Follow `tactile-design/references/mobile.md`:
  - Replace wide order tables with compact tap-friendly cards (`>= 44px` row/button targets) on `< 768px`.
  - Use `ResponsiveModal` (Bottom Sheet on phone, Dialog on desktop) for Order Detail, Pelunasan, Edit, and **Ajukan Hapus Transaksi**.
  - Filter pills scroll horizontally with edge fades (`20px` gutter) on mobile without wrapping awkwardly.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/orders.tsx`
- `apps/web/src/components/orders/` (all files inside)

## Implementation Steps

1. Create `/app/orders` with KPI summary strip and tabs: `Semua Transaksi` (all authorized staff) and `Persetujuan Hapus` (strictly rendered & enabled for `owner`/`admin`).
2. Build `OrdersList` rendering compact order cards on `< 768px` (zero horizontal scroll) and full data table on `>= 768px`, with search by order number/customer, payment status filter pills, and server pagination.
3. Build `OrderDetailSheet` (`ResponsiveModal`) with item evidence photos, payment history, `Pelunasan` form, edit form, re-print / PDF / WA Fonnte actions, and **Ajukan Hapus Transaksi** form.
4. Build `DeletionApprovalTab` for `owner`/`admin` showing pending requests (compact cards on mobile, table on desktop) with `Setujui & Hapus` (restores stock) and `Tolak` actions.

## Acceptance Criteria

- [ ] `Persetujuan Hapus` tab is strictly restricted to `owner`/`admin`.
- [ ] On `< 768px`, orders and deletion requests render as compact cards with bottom-sheet modals and zero horizontal page scroll.

## Verification

```bash
bun run typecheck && bun run lint && bun run lint:tw
```
