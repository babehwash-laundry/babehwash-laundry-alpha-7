# Task 06: API Customers, POS Orders, Payments, Fonnte WA, & Deletion Requests

- **Wave**: 2
- **Depends On**: Task 01, Task 02, Task 03
- **Status**: Todo

## Objective

Implement the complete Cashier backend: Customer directory, transactional Order creation (SKU/order number + QR generation, automatic inventory deduction, initial production step seeding), Item evidence photo uploads to R2, Payments (`full_now`, `pay_on_pickup`, `down_payment`), Fonnte WA receipt sending, and Owner-approved Deletion Requests.

## Context & Constraints

- Customer required fields: `fullName`, `whatsappNumber`; optional: `gender`, `address`, `salutation`, `birthDayMonth`, `institution`, `email`, `religion`.
- Order creation runs inside a single DB transaction (`db.transaction`):
  - Computes authoritative prices, voucher discount, tax/service fee, and `order_date` on the server (ignoring client-tampered totals).
  - Generates unique `orderNumber` (e.g., `BW-{OUTLET_CODE}-{YYYYMMDD}-{SEQ}`) and `qrToken`.
  - Deducts `inventory_items.stock_qty` via `service_inventory_usages` and inserts `inventory_movements` (`auto_deduct`).
  - Seeds `order_production_steps` from each ordered service's configured workflow steps.
- `Hapus Transaksi`: Cashiers submit a deletion request (`pending`); only `owner` or `admin` can approve/reject. Approving soft-deletes/cancels the order and restores inventory movements cleanly.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/repositories/customers/` (all files inside)
- `apps/api/src/repositories/orders/` (all files inside)
- `apps/api/src/routes/customers.ts`
- `apps/api/src/routes/orders.ts`
- `apps/api/src/routes/deletion-requests.ts`

## Implementation Steps

1. Create `apps/api/src/repositories/customers/` (`findCustomerList`, `createCustomer`, `updateCustomer`).
2. Create `apps/api/src/repositories/orders/` (`findOrderList`, `getOrderSummary`, `findOrderById`, `createOrder`, `updateOrder`, `addOrderPayment`, `addOrderItemPhoto`, `createDeletionRequest`, `findDeletionRequestList`, `resolveDeletionRequest`).
3. Create `apps/api/src/routes/customers.ts` (`GET /`, `POST /`, `PATCH /:id`).
4. Create `apps/api/src/routes/orders.ts` (`GET /`, `GET /summary`, `GET /:id`, `POST /`, `PATCH /:id`, `POST /:id/payments`, `POST /:id/items/:itemId/photo`, `GET /:id/items/:itemId/photo`, `POST /:id/send-wa` calling `sendFonnteMessage` + logging `wa_notification_logs`, `POST /:id/delete-request`).
5. Create `apps/api/src/routes/deletion-requests.ts` (`GET /`, `POST /:id/resolve` restricted to `owner`/`admin`).
6. Write unit tests verifying server-side price/tax calculation, automatic inventory deduction, and deletion approval flow.

## Acceptance Criteria

- [ ] Creating an order generates SKU/QR, seeds production steps, and atomically deducts inventory.
- [ ] `POST /:id/send-wa` sends formatted receipt via Fonnte and records delivery status in `wa_notification_logs`.
- [ ] Deletion requests are visible and actionable exclusively by `owner`/`admin`.

## Verification

```bash
bun run typecheck && bun run lint
```
