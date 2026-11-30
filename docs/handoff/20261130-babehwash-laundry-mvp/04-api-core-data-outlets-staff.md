# Task 04: API Core Data — Outlets, Staff Profiles, & Owner Onboarding

- **Wave**: 2
- **Depends On**: Task 01, Task 02, Task 03
- **Status**: Todo

## Objective

Implement modular Drizzle repositories, Hono sub-routers, and tests for multi-outlet management (including logo upload to R2 and Fonnte token settings), staff profile management (`owner`, `cashier`, `workshop`, `courier`), and Owner workspace onboarding.

## Context & Constraints

- Follow repository conventions (`apps/api/src/repositories/<domain>/<action>.ts`) using `db.query.*` and explicit audit logging.
- Outlet logos must be compressed to lossy WebP via `apps/api/src/storage/webp.ts` and stored in Cloudflare R2 (`apps/api/src/storage/r2.ts`).
- Never return raw `fonnteToken` in GET responses; expose `hasFonnteToken: boolean` instead.
- All endpoints validate input with `zod/v4-mini` schemas from `@babehwash-laundry-alpha-7/shared/laundry`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/repositories/outlets/` (all files inside)
- `apps/api/src/repositories/staff/` (all files inside)
- `apps/api/src/routes/outlets.ts`
- `apps/api/src/routes/staff.ts`

## Implementation Steps

1. Create `apps/api/src/repositories/outlets/` functions: `findOutletList`, `findOutletById`, `createOutlet`, `updateOutlet`, `updateOutletLogoObjectKey` (with audit log entries).
2. Create `apps/api/src/repositories/staff/` functions: `findStaffList` (paginated, filterable by `outletId` and `role`), `createStaffProfile`, `updateStaffProfile`, `bootstrapOwnerOrganization` (creates organization + owner membership + initial outlet + owner staff profile).
3. Create Hono sub-router `apps/api/src/routes/outlets.ts`:
   - `GET /`, `POST /`, `PATCH /:outletId`, `POST /:outletId/logo` (multipart WebP upload to R2), `GET /:outletId/logo`.
4. Create Hono sub-router `apps/api/src/routes/staff.ts`:
   - `GET /`, `POST /`, `PATCH /:staffId`, `POST /register-owner`.
5. Add unit/route tests using `app.request` or Hono test client with mocked repository/storage.

## Acceptance Criteria

- [ ] Owner can create/update multiple outlets, upload outlet logos to R2, and manage `cashier`, `workshop`, and `courier` staff assignments.
- [ ] `fonnteToken` is write-only and never leaked in API JSON responses.
- [ ] Typecheck, lint, and tests pass.

## Verification

```bash
bun run typecheck && bunx vitest run apps/api/src/routes/outlets.ts apps/api/src/routes/staff.ts
```
