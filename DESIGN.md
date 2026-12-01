# BabehWash Laundry Design System (`DESIGN.md`)

## 1. Visual Identity & Theme Preset

- **Brand**: BabehWash Laundry (multi-outlet laundry operations & customer tracking).
- **Active `shadcn/ui` Preset**: `b3Z4MR346a` (`mist` neutral base + clean primary blue, Base UI primitives, `0.625rem` radius).
- **CSS Variables**: Defined in [app.css](apps/web/src/styles/app.css) using `oklch(...)` semantic tokens (`--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--primary-foreground`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, `--sidebar-*`) with full light and dark mode parity.
- **Semantic Status Accents**: `--income` / `--income-soft` (paid/revenue), `--expense` / `--expense-soft` (alerts/deletions), `--capital` / `--capital-soft` (operational info), `--due` / `--due-soft` (pending/unpaid).
- **Rule**: Never hardcode legacy brand hex colors or non-semantic surface overrides in components; always consume semantic Tailwind/CSS tokens (`bg-primary`, `text-primary-foreground`, `bg-card`, `hover:bg-accent`, `bg-sidebar-primary`, etc.).

## 2. Typography

- **Display / Headings**: `Plus Jakarta Sans` (700, 800) via `@fontsource/plus-jakarta-sans`.
- **Body / UI**: `Inter` (400, 500, 600, 700) via `@fontsource/inter` with `tabular-nums` for currency (IDR), quantities, and timestamps.
- **Scale**: Minimum `14px` body on desktop, `15px` floor on mobile, and `16px` (`text-base`) on touch inputs/selects to prevent iOS Safari auto-zoom.

## 3. Adaptive Shell & Mobile-First Ergonomics

- **Owner (`>= 768px`)**: `sidebar-07` with active outlet switcher and breadcrumb header.
- **Phone (`< 768px`) & Field Roles (`cashier`, `workshop`, `courier`)**: Compact safe-area top bar + bottom navigation bar (`MobileBottomNav`) + draggable `BottomSheet` (`ResponsiveModal`) in place of desktop modals.
- **Tactile & Layout Guardrails**:
  - Minimum `44x44px` touch targets (`.touch-target`).
  - Zero horizontal page overflow (`scrollWidth <= innerWidth`).
  - Safe-area padding (`pt-safe`, `pb-safe`, `100dvh`) for sticky thumb-zone CTAs.
  - Zero-CLS loading skeletons and bottom-center toast notifications.
