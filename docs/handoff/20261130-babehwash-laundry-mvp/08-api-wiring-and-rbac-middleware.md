# Task 08: API Wiring, Outlet RBAC Middleware, & `/me` Staff Context

- **Wave**: 3
- **Depends On**: Task 04, Task 05, Task 06, Task 07
- **Status**: Todo

## Objective

Wire all Wave 2 repositories and Hono sub-routers into `apps/api`, extend auth middleware with operational `staffRole` & outlet-scoping guards, and enrich `/me` with active staff profiles and accessible outlets.

## Context & Constraints

- Preserve existing `core`, `health`, and `me` routes cleanly.
- Mount public tracking at `/public/track` (no auth required) and owner registration at `/staff/register-owner` (requires valid Supabase JWT for newly registered user without an org yet).
- All `/outlets`, `/staff`, `/catalog`, `/inventory`, `/customers`, `/orders`, `/deletion-requests`, `/production`, and `/courier` routes must enforce `requirePrincipal` + `requireOrganizationMember` + operational role checks (`requireStaffRole([...])`).
- Note: Keep `apps/api/src/db/types.ts` and `apps/api/src/db/drizzle-repository.ts` clean and cohesive.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/app.ts`
- `apps/api/src/middleware/auth.ts`
- `apps/api/src/routes/me.ts`
- `apps/api/src/db/types.ts`
- `apps/api/src/db/drizzle-repository.ts`
- `apps/api/src/db/memory-repository.ts`

## Implementation Steps

1. Extend `apps/api/src/middleware/auth.ts` with `requireStaffRole(allowedRoles)` and `resolveActiveOutletId(c)` so outlet staff only access their assigned outlet while `owner` can pass `X-Outlet-Id` or query `outletId`.
2. Update `apps/api/src/routes/me.ts` to return `staffProfiles` and `outlets` for the authenticated user alongside existing `user`, `memberships`, and `activeOrganizationId`.
3. Update `apps/api/src/db/types.ts`, `drizzle-repository.ts`, and `memory-repository.ts` as needed so `createApp` cleanly injects repositories.
4. Mount all Wave 2 route modules in `apps/api/src/app.ts` under `/api/*` (or matching `api.$.ts` proxy prefix).
5. Run API unit/integration tests and typecheck.

## Acceptance Criteria

- [ ] Every Wave 2 endpoint is mounted and reachable in `createApp()`.
- [ ] Role-based and outlet-scoped authorization guards block unauthorized cross-role/cross-outlet access (`403`).
- [ ] `bun run typecheck` and `bun run test` pass across `apps/api`.

## Verification

```bash
bun run typecheck && bun run test
```
