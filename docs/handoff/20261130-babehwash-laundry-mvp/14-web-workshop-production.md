# Task 14: Mobile-First Workshop Production & QR Checklist (`/app/production`)

- **Wave**: 4
- **Depends On**: Task 09
- **Status**: Todo

## Objective

Build the mobile-first Workshop production interface at `/app/production` (with bottom navigation bar, thumb-zone **Scan QR Label Produksi** primary CTA, one-handed `>= 44px` tap-friendly per-service checklist rows with employee name & timestamp, and a **Bottom Sheet** for `Rak Penyimpanan` selection).

## Context & Constraints

- Workshop staff operate standing up, often one-handed on a phone/tablet:
  - Compact card queue (`zero horizontal scroll`) replacing wide tables.
  - Sticky thumb-zone primary CTA button (`Scan QR Label`) at bottom above the mobile bottom navigation bar (`env(safe-area-inset-bottom)`).
  - Checklist rows >= `48px` height (`>= 44px` touch target) with instant tactile press state (`scale(.98)`), showing `Nama Pegawai` and `completedAt` timestamp immediately when checked.
  - **Bottom Sheet** (`ResponsiveModal`) for selecting/typing `Rak Penyimpanan` (quick rack preset chips + custom rack input).
- Each service renders only its configured workflow steps (`Label`, `Sortir`, `Cleaning`, `Spotting`, `Detailing`, `Cuci`, `Kering`, `Setrika`, `Lipat`, `Pengemasan`, `Rak Penyimpanan`).
- Camera QR scanner uses browser `BarcodeDetector` with manual order number input fallback.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/production.tsx`
- `apps/web/src/components/production/` (all files inside)

## Implementation Steps

1. Create `/app/production` with compact manual order search bar, status filter pills (`Antrean`, `Sedang Diproses`, `Siap Ambil / Rak`), and thumb-zone sticky `Scan QR Label` CTA.
2. Build `QrScannerSheet` (`ResponsiveModal`) supporting live camera QR scan + manual order/QR lookup via `/api/production/lookup/:code`.
3. Build `ProductionChecklistCard` displaying order info, item evidence photos/notes, and large tap-friendly (`>= 48px`) per-service step toggle rows showing worker name + timestamp.
4. Build `StorageRackSheet` (`BottomSheet` on phone) for assigning `Rak Penyimpanan` cleanly with quick-tap rack pills + custom rack code.

## Acceptance Criteria

- [ ] Workshop staff can scan QR or enter order number from the thumb-zone CTA and toggle steps comfortably one-handed (`>= 44px` targets).
- [ ] Storage rack selection opens in a Bottom Sheet on phone and updates immediately.

## Verification

```bash
bun run typecheck && bun run lint && bun run lint:tw
```
