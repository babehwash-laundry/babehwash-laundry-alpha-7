# Task 03: Cloudflare R2 Bucket, Env Config, & Fonnte WA Client

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Provision the Cloudflare R2 upload bucket for staging, configure Worker/API environment bindings, and implement a tested Fonnte WhatsApp Gateway API client.

## Context & Constraints

- Use `cloudflare-babehwash-laundry-alpha-7` MCP first to inspect/create the R2 bucket. Never run unprofiled mutating `wrangler` commands.
- Fonnte API endpoint: `POST https://api.fonnte.com/send` with `Authorization: <FONNTE_TOKEN>` header and form/JSON payload (`target`, `message`, `countryCode: "62"`).
- Support both global fallback `FONNTE_API_TOKEN` in Worker env and per-outlet token override passed by callers.
- Never commit real tokens or secrets; document variables clearly in `.env.example`.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/api/src/env.ts`
- `apps/api/src/integrations/fonnte.ts`
- `apps/api/src/integrations/fonnte.test.ts`
- `.env.example`

## Implementation Steps

1. Inspect Cloudflare R2 buckets via `cloudflare-babehwash-laundry-alpha-7` MCP and ensure the private upload bucket exists for staging.
2. Extend `apps/api/src/env.ts` to include optional `FONNTE_API_TOKEN` and `PUBLIC_APP_URL` bindings.
3. Implement `apps/api/src/integrations/fonnte.ts`:
   - `formatOrderReceiptMessage(input)` generating clean Indonesian WhatsApp receipt text (Outlet name, Order Number, Customer name, Services/Items, Total, Payment status, Tracking link `/track/<orderNumber>`).
   - `sendFonnteMessage({ token, target, message, fetchImpl })` with phone normalization (`08xx` -> `628xx`), timeout handling, and structured success/error result.
4. Add unit tests in `apps/api/src/integrations/fonnte.test.ts` mocking `fetchImpl` for success, invalid token, network failure, and Indonesian phone number normalization.
5. Update `.env.example` with `FONNTE_API_TOKEN`, `PUBLIC_APP_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`, replacing legacy anon JWT key) documentation.

## Acceptance Criteria

- [ ] Private R2 bucket is provisioned on Cloudflare via MCP.
- [ ] `sendFonnteMessage` and `formatOrderReceiptMessage` are unit-tested and pass.
- [ ] No secrets are committed in `.env.example`.

## Verification

```bash
bunx vitest run apps/api/src/integrations/fonnte.test.ts && bun run typecheck
```
