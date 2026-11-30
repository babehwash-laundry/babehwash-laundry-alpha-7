# Task 01: Shared Domain Contracts & Zod Schemas

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Define all shared `zod/v4-mini` schemas, TypeScript DTOs, enums, and pagination/filter contracts for the BabehWash Laundry MVP in `packages/shared`.

## Context & Constraints

- Must strictly use `zod/v4-mini` (matching `packages/shared/src/contracts.ts` and `packages/shared/src/auth.ts`).
- Monetary amounts are integer IDR (`currencyScale: 0`) or numeric strings validated cleanly.
- Operational roles: `owner`, `cashier`, `workshop`, `courier`.
- Payment timing: `full_now`, `pay_on_pickup`, `down_payment`; Payment methods: `cash`, `transfer`, `qris`.
- Default production step keys: `label`, `sortir`, `cleaning`, `spotting`, `detailing`, `cuci`, `kering`, `setrika`, `lipat`, `pengemasan`, `rak_penyimpanan` (services configure which subset applies).

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `packages/shared/src/laundry.ts`
- `packages/shared/src/laundry.test.ts`
- `packages/shared/package.json`

## Implementation Steps

1. Create `packages/shared/src/laundry.ts` exporting schemas and inferred types for:
   - Role & Staff: `StaffRoleDTOSchema`, `OutletDTOSchema`, `CreateOutletBodyDTOSchema`, `UpdateOutletBodyDTOSchema`, `StaffProfileDTOSchema`, `CreateStaffBodyDTOSchema`.
   - Core Catalog & Inventory: `ServiceWorkflowStepDTOSchema`, `ServiceDTOSchema`, `FragranceDTOSchema`, `MasterItemDTOSchema`, `PaymentMethodDTOSchema`, `VoucherDTOSchema`, `InventoryItemDTOSchema`, `ServiceInventoryUsageDTOSchema`, `InventoryMovementDTOSchema`.
   - Customers: `CustomerDTOSchema` (`fullName*`, `whatsappNumber*`, `gender`, `address`, `salutation`, `birthDayMonth`, `institution`, `email`, `religion`).
   - Orders & POS: `OrderDTOSchema`, `CreateOrderBodyDTOSchema`, `UpdateOrderBodyDTOSchema`, `OrderLineDTOSchema`, `OrderItemDTOSchema`, `OrderPaymentDTOSchema`, `DeletionRequestDTOSchema`, `OrderSummaryDTOSchema`.
   - Production & Courier: `ProductionOrderDTOSchema`, `ToggleProductionStepBodyDTOSchema`, `CourierTaskDTOSchema`, `UpdateCourierTaskBodyDTOSchema`.
   - Public Track & Fonnte: `PublicTrackOrderDTOSchema`, `SendWaResponseDTOSchema`.
2. Export `@babehwash-laundry-alpha-7/shared/laundry` in `packages/shared/package.json`.
3. Write unit tests in `packages/shared/src/laundry.test.ts` covering valid/invalid payloads, required customer fields (`fullName`, `whatsappNumber`), payment splits, and workflow steps.

## Acceptance Criteria

- [ ] All laundry DTOs and request/response schemas are exported from `@babehwash-laundry-alpha-7/shared/laundry`.
- [ ] `bun run typecheck` and `vitest run packages/shared/src/laundry.test.ts` pass cleanly.

## Verification

```bash
bun run typecheck && bunx vitest run packages/shared/src/laundry.test.ts
```
