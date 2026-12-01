# Task 09: Adaptive Role Shell, Mobile Bottom Nav, Bottom Sheet, & API Hooks

- **Wave**: 3
- **Depends On**: Task 01, Task 08
- **Status**: Todo

## Objective

Build the adaptive multi-device shell for BabehWash Laundry: role-aware navigation switching cleanly between `sidebar-07` (for Owner/desktop) and a native-feeling Mobile Bottom Navigation Bar + Bottom Sheet primitives (for Phone `< 768px` and mobile-first roles `courier`, `workshop`, `cashier`), along with tactile mobile CSS utilities, active outlet store, and TanStack Query hooks.

## Context & Constraints

- Keep the active `shadcn/ui` preset (`b3Z4MR346a`) and follow the `tactile-design` skill from `fullstack-mvp-kit` (`references/mobile.md`) + `antislop` (`during` mode).
- Adaptive Shell Matrix:
  - `owner`: `sidebar-07` + outlet switcher on `>= 768px`; automatically switches to compact top bar + **Mobile Bottom Navigation** + bottom-sheet outlet switcher on `< 768px`.
  - `cashier`, `workshop`, `courier`: mobile/tablet-first shell using compact top bar (`56px + env(safe-area-inset-top)`) + **Mobile Bottom Navigation** (`env(safe-area-inset-bottom)`) on phone/tablet (`< 1024px`), with optional clean rail on desktop so field/counter staff never deal with a cramped desktop sidebar.
- Provide a reusable `BottomSheet` / adaptive `ResponsiveDialog` component that renders as a modal on desktop (`>= 768px`) and a draggable bottom sheet on phone (`< 768px`, `100dvh`, grab handle, `env(safe-area-inset-bottom)`).
- Add mobile tactile CSS rules in `apps/web/src/styles/app.css`: `touch-target` (`>= 44x44px` hit area), `16px` field font-size on `(pointer: coarse)` to prevent iOS zoom, `100dvh`, `overscroll-behavior: none`, `-webkit-tap-highlight-color: transparent`, and `(hover: hover) and (pointer: fine)` hover guard.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/lib/access.ts`
- `apps/web/src/stores/outlet.ts`
- `apps/web/src/styles/app.css`
- `apps/web/src/components/layout/app-layout.tsx`
- `apps/web/src/components/layout/app-sidebar.tsx`
- `apps/web/src/components/layout/mobile-bottom-nav.tsx`
- `apps/web/src/components/ui/bottom-sheet.tsx`
- `apps/web/src/services/laundry/` (all files inside)
- `apps/web/src/hooks/api/useLaundry*.ts`

## Implementation Steps

1. Update `apps/web/src/lib/access.ts` with `activeStaffRole`, `canAccessRoute(role, path)`, `isMobileFirstRole(role)`, and permission helpers (`canManageCoreData`, `canApproveDeletion`).
2. Create `apps/web/src/stores/outlet.ts` managing `activeOutletId` (persisted for `owner`, locked to assigned `outletId` for outlet staff).
3. Add tactile mobile utilities (`touch-target`, `safe-area` padding helpers, `16px` touch inputs, `100dvh`, pointer-scoped hover) to `apps/web/src/styles/app.css`.
4. Build `apps/web/src/components/ui/bottom-sheet.tsx` (draggable mobile bottom sheet + `ResponsiveModal` switching between Dialog on `>= 768px` and BottomSheet on `< 768px`).
5. Build `apps/web/src/components/layout/mobile-bottom-nav.tsx` (role-specific 3-5 primary destinations with `>= 44px` touch targets and safe-area inset) and update `app-layout.tsx` + `app-sidebar.tsx` to render the adaptive shell per role & viewport.
6. Create typed service functions in `apps/web/src/services/laundry/` and TanStack Query hooks in `apps/web/src/hooks/api/useLaundry*.ts` for all laundry endpoints.

## Acceptance Criteria

- [ ] `courier`, `workshop`, and `< 768px` viewports use bottom navigation + compact top bar without a squeezed desktop sidebar.
- [ ] `owner` on `>= 768px` gets `sidebar-07` with outlet switcher, and automatically transitions to bottom nav + sheet picker on `< 768px`.
- [ ] `ResponsiveModal` / `BottomSheet` renders as a bottom sheet on phones and modal on desktop.

## Verification

```bash
bun run typecheck && bun run lint && bun run lint:tw
```
