# Task 05: API Catalog & Auto-Deduct Inventory

- **Wave**: 2
- **Depends On**: Task 01, Task 02
- **Status**: Todo

## Objective

Implement Drizzle repositories and Hono routes for Services (including configurable production workflow steps), Fragrances, Master Items, Payment Methods, Vouchers, and Inventory items with usage recipes and stock movements.

## Context & Constraints

- Services define an ordered list of active production step keys (`label`, `sortir`, `cleaning`, `spotting`, `detailing`, `cuci`, `kering`, `setrika`, `lipat`, `pengemasan`, `rak_penyimpanan`) so Workshop checklists adapt per service (e.g., Layanan A vs Layanan B).
- Inventory items support `service_inventory_usages` recipes (`inventoryItemId`, `qtyPerServiceUnit`) so Task 06 can automatically deduct stock on order creation.
- List endpoints must support server-side pagination (`limit`, `offset`, `search`).

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/repositories/catalog/` (all files inside)
- `apps/api/src/repositories/inventory/` (all files inside)
- `apps/api/src/routes/catalog.ts`
- `apps/api/src/routes/inventory.ts`

## Implementation Steps

1. Create `apps/api/src/repositories/catalog/` for Services (with workflow steps & inventory usage recipes), Fragrances, Master Items, Payment Methods, and Vouchers.
2. Create `apps/api/src/repositories/inventory/` for `findInventoryList`, `createInventoryItem`, `updateInventoryItem`, `adjustInventoryStock` (logs `inventory_movements`), and `findInventoryMovements`.
3. Create Hono sub-router `apps/api/src/routes/catalog.ts` exposing CRUD endpoints for `/services`, `/fragrances`, `/master-items`, `/payment-methods`, `/vouchers`, and `/vouchers/validate`.
4. Create Hono sub-router `apps/api/src/routes/inventory.ts` exposing `/items`, `/items/:id`, `/items/:id/adjust`, and `/movements`.
5. Add tests covering service workflow step validation, voucher validation, and inventory stock adjustment.

## Acceptance Criteria

- [ ] All Core Data catalog entities and inventory recipes can be created, listed (paginated), and updated per organization/outlet.
- [ ] Stock adjustments record immutable entries in `inventory_movements`.

## Verification

```bash
bun run typecheck && bun run lint
```
