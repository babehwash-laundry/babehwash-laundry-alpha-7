# Task 12: Mobile/Tablet-First Cashier POS Flow (`/app/pos`)

- **Wave**: 4
- **Depends On**: Task 09
- **Status**: Todo

## Objective

Build the mobile/tablet-first Cashier POS flow at `/app/pos`: sequential 1-column flow on phone (2-column cart + summary on tablet/desktop), sticky thumb-zone bottom bar (total + primary CTA), direct camera photo capture for item evidence, and **Bottom Sheet** on `< 768px` for Customer registration, Receipt Preview, Bluetooth Thermal Print, PDF Invoice, and Fonnte WA send.

## Context & Constraints

- Follow `tactile-design/references/mobile.md`:
  - `>= 44px` touch targets on all service cards, stepper buttons, payment method pills, and action buttons.
  - `16px` font size on all inputs/selects to prevent iOS zoom.
  - Fixed sticky bottom bar (`env(safe-area-inset-bottom)`) displaying live `Estimasi Total` and primary CTA (`Lanjut` / `Preview & Submit Nota`) in the thumb zone, with bottom scroll clearance (`calc(160px + env(safe-area-inset-bottom))`).
- Customer registration enforces `Nama Lengkap*` & `No WA*` with optional fields (`Jenis Kelamin`, `Alamat`, `Sapaan`, `Tanggal Lahir DD MM`, `Instansi`, `Email`, `Agama`).
- `Order date` and `Estimasi Price` are server-derived/read-only. Payment modes: `Lunasi saat ini`, `Bayar saat ambil`, `Down Payment` via `Cash`, `Transfer`, `QRIS`.
- Item evidence photo input supports phone camera (`accept="image/*" capture="environment"`) + client compression before R2 upload.
- Thermal printing supports Web Bluetooth ESC/POS (`navigator.bluetooth` with 58mm/80mm `@media print` fallback).

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routes/_app/pos.tsx`
- `apps/web/src/components/pos/` (all files inside)
- `apps/web/src/lib/thermal-print.ts`
- `apps/web/src/lib/invoice-pdf.ts`

## Implementation Steps

1. Build Step 1 (`CustomerSelector`): search existing customer by name/WA or register new customer via `ResponsiveModal` (Bottom Sheet on phone).
2. Build Step 2 (`CartBuilder`): touch-friendly service cards, `+/-` stepper & decimal KG input, parfum picker, voucher code apply, tax/service fee breakdown, notes, and optional courier pickup/delivery toggle.
3. Build Step 3 (`PaymentStep`): large tap-friendly cards for timing (`Lunasi saat ini`, `Bayar saat ambil`, `Down Payment`), payment method (`Cash`, `Transfer`, `QRIS`), and DP amount.
4. Build Step 4 (`ItemListingStep`): add garment/item rows, notes, and 1-tap camera photo upload (`capture="environment"`).
5. Build sticky thumb-zone bottom bar + Step 5 (`ReceiptPreviewSheet` + `thermal-print.ts` + `invoice-pdf.ts`): preview & submit order, show generated Order Number + QR code, and trigger **Cetak Nota (Bluetooth/Thermal)**, **Label Produksi (Bluetooth/Thermal)**, **PDF Invoice**, and **Kirim Nota WA (Fonnte)** inside a Bottom Sheet on phone (Dialog on desktop).

## Acceptance Criteria

- [ ] On phone (`390x844`), POS runs as a smooth 1-column sequential flow with sticky thumb-zone total/CTA bar and Bottom Sheets for customer/receipt actions.
- [ ] On tablet/desktop, cart & live order summary sit cleanly in 2 columns.
- [ ] Camera item photo capture, Web Bluetooth/thermal print, PDF export, and Fonnte WA trigger work cleanly.

## Verification

```bash
bun run typecheck && bun run lint && bun run lint:tw
```
