# Task 07: API Workshop Production, Courier Tasks, & Public Tracking

- **Wave**: 2
- **Depends On**: Task 01, Task 02
- **Status**: Todo

## Objective

Implement backend repositories and Hono routes for Workshop production queues & QR/order checklist updates, Courier pickup/delivery tasks with R2 photo proof, and unauthenticated Public Order Tracking (`GET /api/public/track/:orderNumber`).

## Context & Constraints

- Workshop checklist updates record `completedByUserId`, `completedByName`, and `completedAt` timestamp per step, plus optional `storageRack` assignment on the order.
- When all required production steps are completed, order status transitions automatically to `ready_for_pickup` (or `ready_for_delivery` if a delivery courier task exists).
- Public tracking endpoint returns ONLY safe tracking fields (order number, outlet name, service names, production step progress & timestamps, payment status, estimated date) and never exposes customer phone/email/address.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/repositories/production/` (all files inside)
- `apps/api/src/repositories/courier/` (all files inside)
- `apps/api/src/routes/production.ts`
- `apps/api/src/routes/courier.ts`
- `apps/api/src/routes/public-track.ts`

## Implementation Steps

1. Create `apps/api/src/repositories/production/`:
   - `findProductionQueue` (paginated, filterable by status/outlet)
   - `lookupProductionOrder` (matches `orderNumber` or `qrToken`)
   - `toggleProductionStep` (updates `completedAt`, `completedByUserId`, recalculates overall order status)
   - `updateStorageRack`
2. Create `apps/api/src/repositories/courier/`:
   - `findCourierTaskList`, `createCourierTask`, `updateCourierTaskStatus`, `updateCourierProofObjectKey`.
3. Create `apps/api/src/routes/production.ts`, `apps/api/src/routes/courier.ts` (with R2 WebP proof photo upload), and `apps/api/src/routes/public-track.ts` (`GET /:orderNumber`).
4. Add unit tests for checklist status progression and public endpoint PII redaction.

## Acceptance Criteria

- [ ] Workshop staff can look up orders via QR token or order number and toggle steps with timestamps.
- [ ] Courier staff can update pickup/delivery task statuses and upload proof photos to R2.
- [ ] Public tracking endpoint never exposes customer PII.

## Verification

```bash
bun run typecheck && bun run lint
```
