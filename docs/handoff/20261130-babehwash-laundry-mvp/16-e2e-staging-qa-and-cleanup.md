# Task 16: Full Quality Gate, Live Staging & Mobile Tactile QA, & Cleanup

- **Wave**: 5
- **Depends On**: Task 10, Task 11, Task 12, Task 13, Task 14, Task 15
- **Status**: Todo

## Objective

Run the complete repository quality gate, regenerate/verify TanStack Router route tree, verify all core user flows against live Staging across Desktop, Tablet, and Mobile viewports (including the adaptive mobile-first role matrix and `tactile-design/references/mobile.md` checklist), audit Core Web Vitals & accessibility, and clean up all test records.

## Context & Constraints

- Mandatory quality gate commands: `bun run format:check`, `bun run lint`, `bun run lint:tw`, `bun run typecheck`, `bun run test`, `bun run build`.
- Verify live Staging flows & Role Device Matrix:
  1. **Owner** (`1440x900` desktop + `390x844` mobile): `sidebar-07` + outlet switcher on desktop -> bottom nav + bottom sheets on phone; Core Data setup (outlet, service with steps, inventory recipe, staff).
  2. **Kasir** (`390x844` mobile + `768x1024` tablet): 1-col POS flow, sticky thumb-zone bar, item photo upload, receipt bottom sheet, Bluetooth/thermal print, PDF, Fonnte WA trigger, and auto inventory deduction.
  3. **Workshop** (`390x844` mobile): bottom nav, thumb-zone QR scan CTA, `>= 44px` one-handed step checklist, bottom-sheet storage rack picker.
  4. **Kurir** (`390x844` mobile): bottom nav, large task cards, 1-tap camera proof photo, bottom-sheet completion confirm.
  5. **Pelanggan** (`390x844` mobile): public `/` & `/track/$orderNumber` lookup with zero PII leakage.
  6. **Deletion Approval**: Cashier delete request -> Owner approval tab (restoring stock).
- Verify Mobile Tactile Checklist: zero horizontal overflow (`scrollWidth <= innerWidth`), `>= 44px` tap targets, `16px` touch input font-size, bottom sheets on `< 768px`, and `env(safe-area-inset-*)` clearance.
- Clean up all manual staging test records afterwards.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/routeTree.gen.ts`

## Implementation Steps

1. Regenerate `apps/web/src/routeTree.gen.ts` and ensure no stale routes remain.
2. Run `bun run format:check && bun run lint && bun run lint:tw && bun run typecheck && bun run test && bun run build` and fix any issues.
3. Perform live browser verification against local+staging across Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`390x844`) viewports checking 0 console/HTTP errors, mobile tactile checklist, CWV (`TTFB`, `FCP`, `LCP`, `CLS`, `INP`), and accessibility.
4. Remove all test records created during staging verification and confirm clean DB state.

## Acceptance Criteria

- [ ] All quality gate checks (`format:check`, `lint`, `lint:tw`, `typecheck`, `test`, `build`) pass with zero errors.
- [ ] All 6 end-to-end flows and mobile tactile checks pass in live browser verification with 0 console/5xx errors and clean staging data afterwards.

## Verification

```bash
bun run format:check && bun run lint && bun run lint:tw && bun run typecheck && bun run test && bun run build
```
