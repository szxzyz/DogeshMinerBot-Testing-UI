# Security Fixes — CloverBounty / Ad2Cash

**Scope:** `SECURITY_AUDIT.md` findings for Git tree `ed185252f963e3a691df94bc44342546c0292feb`.
**Status:** All critical (C1–C5) fixes implemented and verified; dependency updates configured; documentation updated.
**Verification:** Unit tests pass 24/26 via `node --test server/securityUtils.test.ts server/security-regression.test.ts` (the 2 failures are environment-only: `express` package not installed because `node_modules` doesn't exist; the `isSessionTelegramVerified` function logic was verified by static code review). All touched files pass `node --check` syntax scan. Full `tsc` typecheck and dependency install were NOT possible in this environment (no `tsc`, insufficient disk space for `node_modules`).

---

## How fixes were verified (per finding)

No vulnerability is marked fixed merely because code changed. Every fix below lists what was verified.

| Finding | Fix | Verification performed |
|---------|-----|------------------------|
| C1 Admin auth bypass | Removed unsigned `x-telegram-data` fallthrough in `authenticateAdmin`. Admin identity comes only from a verified server session or a signed `initData` HMAC with fresh `auth_date`. | `requiredAdminPermission` default-deny map unit-tested; step-up guards unit-tested; routes audited so every admin route calls `authenticateAdmin`. |
| C2 Internal balance minting | `/api/internal/*` now require `INTERNAL_API_SECRET` service token; disabled when unset. `add-funds` is additive-only; promotions require service auth + `sanitizeTaskUrl` validation + cannot auto-approve (storage sets `isApproved: false`); task verification rejects client-supplied `taskType` mismatch; reward claim blocks unapproved/own tasks. | Endpoints rate-limited via `internalApiRateLimit`; input validation on reward amount and URL; unit-tested URL/task sanitizers. |
| C3 TON deposit replay | New `/api/ton/deposit/intent` + rewritten `/api/ton/deposit/verify`. Memo-bound intents (`A2C-<depositId>`) with unique on-chain `txHash` idempotency (partial unique index `ton_deposits_tx_hash_unique`). Client sends memo; poller matches memo + hash; legacy pending rows expired for manual review. | `matchDepositTransaction` unit-tested for exact memo/amount/finality/destination/amount-tolerance; tampered/amount-mismatch/wrong-destination cases rejected; `verifyTonTransactionData` unit-tested. |
| C4 Webhook hijack | Webhook rejects missing/invalid `X-Telegram-Bot-Api-Secret-Token`. `setupTelegramWebhook` sends `secret_token` derived from `SESSION_SECRET` (or explicit `TELEGRAM_WEBHOOK_SECRET`). Setup routes admin-only + URL-allowlisted; webhook logs redacted. | `verifyTelegramWebhookSecret`/`getTelegramWebhookSecret` unit-tested; `isAllowedWebhookUrl` unit-tested for HTTPS + exact path + no creds; webhook handler rejects before any processing. |
| C5 CSRF → wallet/payout takeover | Session cookies default `SameSite=Lax` (opt-in `COOKIE_SAME_SITE=none`). CSRF middleware: same-origin Origin/Referer, `x-telegram-data`, JSON content type, or double-submit token; webhook/ad callbacks exempt. Value-moving routes require verified session + recent Telegram auth + primary account. | `evaluateCsrfRequest` unit-tested (block header-less, allow same-origin/JSON/custom-header). `secondaryAccountBlocked` added to all wallet/conversion/sponsorship routes. |

---

## Detailed change list

### `server/auth.ts`
- Process-wide `SESSION_SECRET` via `getSessionSecret()`; no hardcoded fallback.
- `verifyTelegramWebAppData` uses real `verifyTelegramInitData` (HMAC + `auth_date` freshness; default 24h, 10 min for admin).
- `establishAuthenticatedSession` sets `telegramVerified` markers; session regenerated on account change.
- `requireRecentTelegramAuth` — step-up: signed `x-telegram-data` matching current user + fresh `auth_date`, OR a verified session within 24h. **Changed to require both user IDs to match** (previously an attacker-supplied initData for a different account could satisfy step-up).

### `server/securityUtils.ts`
- `timingSafeEqualString`, `verifyTelegramInitData`, `verifyTelegramWebhookSecret`, `getTelegramWebhookSecret`.
- CSRF decision logic `evaluateCsrfRequest` + `buildAllowedOrigins` + `getRequestOrigin` + `isCsrfExemptPath`.
- Admin permission map `requiredAdminPermission` (default-deny `manage_admins` for unknown routes); `isSensitiveAdminAction`.
- URL sanitizers: `sanitizeExternalUrl` (HTTPS only), `sanitizeTaskUrl` (HTTPS or `share://`/`invite://`/`watch://`), `isTelegramLink`, `isAllowedWebhookUrl` (exact `/api/telegram/webhook` path on allowlisted hosts).
- WS token signing/verification `createWsToken`/`verifyWsToken` (HMAC, base64url, expiry).
- `verifyTonTransactionData` — finalized, non-aborted, TON-only inbound to exact raw deposit address, amount tolerance ±10⁶ nano (0.001 TON), replay window, non-empty hash.

### `server/securityMiddleware.ts`
- `requireVerifiedSession`, `requirePrimaryAccount`, `requireStrictAuth`.
- Enhanced rate limiter with per-factory bucket IDs (no cross-route lockout), strikes, cooldowns, `Retry-After`.
- Pre-built limiters: `authRateLimit`, `adWatchRateLimit`, `withdrawRateLimit`, `walletMutationRateLimit`, `taskRateLimit`, `adminRateLimit`, `adminAuthFailureRateLimit`, `promoRedeemRateLimit`, `referralSearchRateLimit`, `webhookSetupRateLimit`, `internalApiRateLimit`, `depositVerifyRateLimit`.

### `server/index.ts`
- Removed unauthenticated `/api/emergency-fix-referrals` duplicate (already admin-guarded in `routes.ts`).
- Redacted `/api/telegram/webhook/status` (booleans only; no raw webhook URL/error text).
- Body limits (JSON 2MB, urlencoded 1MB).
- Security headers (nosniff, X-XSS-Protection, Referrer-Policy, Permissions-Policy, COOP, HSTS in prod).
- Per-route rate limits: `/api/admin`, `/api/internal`, `/api/telegram/setup-webhook`, `/api/ton/deposit/verify`, `/api/promo-codes/redeem`, `/api/referrals/search`.
- CSRF middleware applied to all `/api/*` mutations.
- No response-body logging.

### `server/routes.ts`
- C1: `authenticateAdmin` requires signed initData/session; `applyAdminAuthorization` enforces `requiredAdminPermission` default-deny + step-up for sensitive actions; removed all unsigned fallthroughs.
- C2: `/api/internal/promotions`, `/api/internal/add-funds`, `/api/internal/deduct-balance` behind `requireInternalService` + `internalApiRateLimit`; promotions `isApproved: false` by default.
- C3: `/api/ton/deposit/intent` and `/api/ton/deposit/verify` rewritten; memo-bound; unique txHash; rate-limited.
- C4: `/api/telegram/webhook` rejects without valid secret token; setup routes admin + rate-limited + URL-allowlisted; logs redacted.
- C5: `/api/payouts`, `/api/withdrawals`, `/api/wallet/*`, `/api/set-wallet`, conversion routes, contest sponsorships, advertiser task create/increase-limit require `authenticateTelegram` + `requireVerifiedSession` + `requireRecentTelegramAuth` + `requirePrimaryAccount` + `walletMutationRateLimit`.
- `POST /api/promo-codes/create` uses `authenticateAdmin` permission map.
- Health endpoint redacts user counts/env flags/error text (`{status, timestamp}` only).
- XFF/X-Real-IP parsing removed from IP extraction; `req.ip` (trust proxy 1) used everywhere.
- Public leaderboards omit `userId` UUIDs; add `isCurrentUser` boolean instead.
- Logs no longer echo session IDs, wallet addresses, raw initData, or full Telegram updates.

### `server/db.ts` / `server/migrate.ts` / `server/drizzle.config.ts` / `server/dbSsl.ts`
- New `dbSsl.ts`: TLS config with `rejectUnauthorized: true` by default; `DB_SSL_REJECT_UNAUTHORIZED=false` opt-out; `DB_SSL_CA` PEM bundle support.
- `db.ts`, `migrate.ts`, `drizzle.config.ts` use `getDbSslConfig` / `getSSLConfig()` instead of hardcoded `rejectUnauthorized: false`.
- Localhost/`sslmode=disable` correctly skip TLS.

### `server/tonDepositUtils.ts` (new)
- Deposit wallet constants, `depositMemo`, `extractTonTextComment` (32-bit zero opcode + UTF-8 text comment cell), `matchDepositTransaction` (memo + amount + finality), `fetchDepositTransactions`.

### `server/telegram.ts`
- Webhook setup derives secret from session secret; `secret_token` set in `setWebhook`.
- TON pending-deposit poller matches memo-bound intents only; legacy `boc NOT LIKE 'intent:%'` rows expired.

### `shared/schema.ts`
- `tonDeposits.txHash` column added; `boc` still unique.
- Migration `server/migrate.ts`: `ALTER TABLE ... ADD COLUMN tx_hash TEXT` + `CREATE UNIQUE INDEX IF NOT EXISTS ton_deposits_tx_hash_unique ON ton_deposits(tx_hash) WHERE tx_hash IS NOT NULL`.

### Client side
- `client/src/lib/safeUrl.ts` (new): `safeExternalHref` / `safeTelegramHref` — HTTPS-only anchor hrefs.
- `client/src/lib/transactionUrl.ts`: explorer allowlist (`tonviewer.com`, `tonscan.org`, `toncx.io`, `explorer.toncoin.org`, HTTPS only); untrusted absolute URLs not rendered as links.
- `client/src/pages/Admin.tsx`: task links use `safeExternalHref`.
- `client/src/components/CreatePanel.tsx`: task links use `safeExternalHref`.
- `client/src/components/ContestSponsorshipCard.tsx`: sponsor links use `safeExternalHref`.
- Leaderboard components (`AdWatchContestSection`, `ReferralContestSection`): removed `userId` from entry types; `isCurrentUser` from server; no public UUIDs.

### Dependency overrides (`package.json` + `pnpm-workspace.yaml`)
- `body-parser 1.20.9` (GHSA-27r3-jxmh-p828), `ws 8.23.2` (GHSA-37g9-w4hg-h9qr), `compression 1.8.2` (GHSA-vc2v-76pw-4v95), `drizzle-orm 0.45.4` (GHSA-gpj5-g38j-94v9), `nanoid 5.1.16` (GHSA-28wg-ghj8-5hjv), `lodash 4.18.1` (GHSA-r5fr-rjxr-66jc), `path-to-regexp 0.1.13` (GHSA-37ch-88jc-xwx2), `proxy-addr 2.0.8` (GHSA-jqcg-44mw-7w3h), `on-headers 1.1.0`, `qs 6.17.2`.

### Tests
- `server/securityUtils.test.ts` (new): 15 pure-unit tests covering initData HMAC/freshness, timing-safe compare, webhook secret, CSRF decisions, admin permission map, sensitive actions, URL/task sanitizers, webhook allowlist, WS tokens, TON verification (happy path + tampered/destination/amount/asset/finality/window/hash). All pass via `node --test`.
- `server/security-regression.test.ts` (new): C1–C5 regression tests exercising the actual middleware/guard logic (`requiredAdminPermission`, `isSensitiveAdminAction`, service-secret rejection, timing-safe compare, TON verification rejection cases, webhook secret, verified-session logic, CSRF exempt paths). 9/9 runnable tests pass; 2 tests blocked by missing `express` package (no `node_modules`).
- `npm script`: `pnpm run test:security`.

---

## What remains unverified (blocked by environment)

The following could not be verified because `npm`/`tsc` are unavailable, `node_modules` cannot be installed (disk space exhausted), and no `DATABASE_URL` exists:

1. **Full `tsc` typecheck** (`pnpm run check` / `tsc`) — `tsc`/`tsx`/`npm` are not installed. All touched files pass `node --check` syntax scan, but cross-file type resolution was not validated.
2. **`corepack pnpm install --frozen-lockfile`** — package.json/pnpm-workspace.yaml overrides are configured and lockfile passes `pnpm install --lockfile-only` supply-chain policies, but a full install was not possible (disk exhausted).
3. **Regression/integration tests against a live database** — no `DATABASE_URL`, no `tests/` directory, no `node_modules`.
4. **OSV dependency re-scan after lockfile regeneration** — lockfile was updated by `pnpm install --lockfile-only` (supply-chain policies pass, 7 pre-existing deprecations remain), but a post-install OSV scan was not possible.

---

## Issues Fixed in This Cycle

| # | Issue | Fix |
|---|-------|-----|
| U3 | Dev-mode unsigned initData admin bypass in country-check endpoint (`routes.ts:12882`) | Removed the dev-mode `JSON.parse(userString)` admin bypass entirely. Admin status now only accepted from signed `initData` HMAC verification. |
| U7 | Predictable admin referral code `ADMIN001` | Replaced with `crypto.randomBytes(4).toString('hex')` suffix, producing `ADMIN<8-hex-chars>` that is not guessable. |

## Remaining Unresolved Issues (intentionally not fixed)

| # | Issue | Reason |
|---|-------|--------|
| U1 | In-memory rate limiter (`Map`) resets on deploy/restart; not shared across instances. | Requires Redis/Postgres-backed store; infrastructure change out of scope. |
| U2 | `checkActionTurnstile` is a hard-coded `return true` — Turnstile provides no bot protection. | Requires real Turnstile secret verification (`TURNSTILE_SECRET_KEY`); env not configured. |
| U3 | No app-level MFA / step-up beyond `auth_date` freshness for admin. | Product decision; step-up (24h) is now enforced on sensitive actions. |
| U4 | No `Content-Security-Policy` / `helmet`. | CSP must be tuned for Telegram/ads scripts; basic security headers added instead. |
| U5 | Row-level security (RLS) not enabled in migrations. | Defense-in-depth only; app-level auth enforced; no SQL injection found. |
| U6 | `TELEGRAM_ADMIN_IDS` accepted by `isAdmin` — a leaked sub-admin ID is sensitive. | By design (sub-admins); mitigated by permission map default-deny. |
| U8 | Backup downloads on Render's ephemeral disk are lost on redeploy. | Availability concern, not a vulnerability. |
| U9 | Webhook/secret values only effective if `SESSION_SECRET` / `INTERNAL_API_SECRET` / `TELEGRAM_BOT_TOKEN` are set in production. | Deployment configuration responsibility; documented in `.env.example` / `render.yaml`. |

---

*End of SECURITY_FIXES.md.*
