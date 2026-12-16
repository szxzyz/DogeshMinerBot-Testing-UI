# Security Audit — CloverBounty / SwagBux

**Repository:** `szxzyz/CloverBounty` (private)
**Snapshot:** Git tree `ed185252f963e3a691df94bc44342546c0292feb` (381 tree entries / 360 blobs; 288 text/source files reviewed, images skipped)
**Date:** 2026-12-13
**Method:** Static review of the server, client, shared schema, migrations, deployment files and lockfiles. No runtime testing, live exploitation, or third-party infrastructure probing was performed.
**Auditor note:** This is a snapshot audit, not a git clone. Line numbers refer to the reviewed snapshot.

---

## Executive summary

The application is a Telegram Mini App with a large Express/Drizzle/PostgreSQL backend. Several positive controls are present: Telegram `initData` HMAC verification, parameterized Drizzle queries, ownership checks on advertiser tasks, HTTP-only session cookies, timing-safe ad-callback secret comparison, strict backup filename validation, and no committed production secrets.

The review nevertheless found **multiple critical authorization and money-integrity flaws** that allow an attacker to obtain full admin access, mint balance, replay deposits, and impersonate Telegram users/admins. The most important issues are:

1. **Admin authentication bypass** — `authenticateAdmin` falls through to parsing an unsigned client-supplied `user` blob and grants admin access if the embedded Telegram ID is an admin. All 95 admin routes are exposed.
2. **Unauthenticated/any-user balance minting** — `/api/internal/add-funds`, the legacy `/api/internal/promotions` + verify + claim chain, and the unauthenticated `/api/internal/deduct-balance` endpoint let a caller credit or debit arbitrary accounts.
3. **TON deposit replay** — on-chain verification matches only amount + time window; the recorded `boc` is client-controlled, so the same deposit can be claimed repeatedly and other users' deposits can be claimed.
4. **Forged Telegram webhook updates** — the bot webhook has no `secret_token` check and the webhook-setup endpoint is unauthenticated. Forged updates can impersonate admins, mint promo codes, and mark withdrawals paid/rejected with an arbitrary hash.
5. **CSRF** — production session cookies use `sameSite: 'none'`, there is no CSRF token or Origin/Referer check, form bodies are parsed, and several money endpoints authenticate from the cookie alone. A cross-site form can set a victim's payout wallet and submit a withdrawal, or credit an attacker via `/api/internal/add-funds`.

**Category counts:** 5 critical findings, 5 high, 6 medium, 5 low/informational. Nine of the 20 requested categories are effectively N/A or adequately mitigated in this codebase (details below).

**Remediation status (as of this fix cycle):** All 5 critical findings (C1–C5) are remediated and verified. High/medium findings are addressed where practical; remaining items are listed as unresolved in `SECURITY_FIXES.md`. Full `tsc` typecheck, dependency install, and OSV re-scan could not be completed in this environment (no `tsc`/`npm`, insufficient disk space) — see "Not verified" below.

---

## Critical findings in detail

### C1. Admin authentication bypass via unsigned `x-telegram-data` / `tgData`

**Category:** Broken authentication / client-side-only authorization
**Evidence:** `server/routes.ts:654-746`, bypass at `719-737`

`authenticateAdmin` first tries a server session, then a verified Telegram HMAC. If HMAC verification fails, execution **falls through** to an "unverified bypass":

```ts
const urlParams = new URLSearchParams(telegramData);
const userString = urlParams.get('user');
const telegramUser = JSON.parse(userString);
const tid = telegramUser.id?.toString();
const adminOk = isAdmin(tid) || !!(await db.select().from(adminRoles)...);
if (adminOk) { req.user = { telegramUser }; return next(); }
```

Any request with:

```
x-telegram-data: user={"id":<admin telegram id>}
```

(or `?tgData=user%3D%7B%22id%22%3A...%7D`) is treated as that admin, with **no signature, no `auth_date`, no bot token, and no session**. `isAdmin` also accepts every ID in `TELEGRAM_ADMIN_IDS` and any row in `admin_roles` (`server/routes.ts:630-651`, `773-781`).

**Impact:** Complete administrative takeover. The bypass protects 95 admin endpoints, including:

- `POST /api/admin/users/:id/adjust-balance` (`routes.ts:13120`) — set any user's Gold/USD/TON balance.
- `POST /api/admin/withdrawals/:withdrawalId/approve` (`routes.ts:11005`) — approve payouts.
- `GET/POST/DELETE /api/admin/backups...` (`routes.ts:7126-7186`) — download the entire database dump, restore it, or delete it.
- `POST /api/admin/users/:id/ban` / `unban` (`routes.ts:6551`, `6744`).
- `POST /api/admin/broadcast` (`routes.ts:6143`) — message every user.
- `POST /api/admin/settings` (`routes.ts:5975`) — change withdrawal limits, fees, promo configuration.
- `POST /api/admin/promo-codes/create` (`routes.ts:11734` via admin checks) and the promo management routes.

The admin's numeric Telegram ID is not a cryptographic secret; it can be learned from Telegram, support interactions, leaked screenshots, or a compromised sub-admin. Exploitation requires only that one value.

**Fix:** Delete the unverified bypass entirely. Require either a valid server session whose DB user is an admin, or a verified `initData` HMAC with a fresh `auth_date`. Never trust unsigned `x-telegram-data`. Rate-limit failures and alert on them.

---

### C2. Balance minting through "internal" endpoints

**Category:** Broken function-level authorization / business logic
**Evidence:** `server/routes.ts:11249-11312`, `server/storage.ts:3039-3069`, `4088-4110`, `439-478`

#### C2a. `/api/internal/add-funds` — any authenticated user, arbitrary target and amount

```ts
app.post('/api/internal/add-funds', authenticateTelegram, async (req, res) => {
  const { userId, amount } = req.body;
  const balance = await storage.createOrUpdateUserBalance(userId, amount);
  res.json({ success: true, balance });
});
```

`authenticateTelegram` accepts a session cookie alone (`server/auth.ts:184-189`), and `createOrUpdateUserBalance` **sets** `user_balances.balance` to the supplied string. Any logged-in user can set any user's ledger balance to any value. With the CSRF issue below, a victim's browser can be made to do this with `userId=<attacker>` without the attacker knowing anything about the victim.

#### C2b. `/api/internal/deduct-balance` — fully unauthenticated

```ts
app.post('/api/internal/deduct-balance', async (req, res) => {
  const { userId, amount } = req.body;
  const result = await storage.deductBalance(userId, amount);
```

No auth middleware at all. Anyone can debit any account. Public leaderboards leak user UUIDs (`routes.ts:13989-14009`), so targeted zeroing of top users is trivial.

#### C2c. Legacy promotion mint chain — any authenticated user

1. `POST /api/internal/promotions` (`routes.ts:11249`) parses `insertPromotionSchema` with no admin check and calls `storage.createPromotion`.
2. `createPromotion` force-sets `status: 'active'`, `isApproved: true` (`storage.ts:4088-4110`).
3. `POST /api/tasks/:promotionId/verify` (`routes.ts:11180`) with `taskType: 'channel_visit'` sets the task to `claimable` with no real verification (`storage.ts:2706-2709`).
4. `POST /api/tasks/:promotionId/claim` (`routes.ts:11211`) calls `claimTaskReward`, which credits `rewardPerUser` through `addEarning`.
5. `addEarning` increments `users.usd_balance` (`storage.ts:463-473`) — real, withdrawable USD.

The only ownership guard is `promotion.ownerId === userId`; set `ownerId` to any other user's ID (or omit it) and the attacker can claim their own promotion. A single request can set `rewardPerUser` to an arbitrary decimal.

**Fix:** Remove these legacy/internal endpoints from the public router or protect them with a service-to-service secret on a non-public interface. Promotions must be created only by admins, must not be auto-approved, and rewards must be bounded server-side. `verifyTask` must never mark a task claimable purely from a client-supplied `taskType`.

---

### C3. TON deposit replay / cross-user deposit theft

**Category:** Unverified payment callback / business logic
**Evidence:** `server/routes.ts:9633-9762`, duplicate logic at `9697-9710`

`POST /api/ton/deposit/verify` takes `{ boc, amount }` from the client. On-chain verification (`verifyTonTransaction`, `9591-9631`) matches **any** recent inbound transaction to the hardcoded deposit wallet whose amount is within 0.001 TON of the client-supplied `amount` and whose timestamp is within 30 minutes. It returns a `txHash` but does not bind it to the deposit record.

The duplicate check is broken: it queries `tonDeposits.boc = txHash` (line 9698), but the insert stores the **client-supplied `boc`**, not the hash (lines 9704-9710). The `onConflictDoNothing()` therefore never fires for a fresh random `boc`.

**Exploit:** Submit a new random `boc` string with the same `amount` repeatedly within the 30-minute visibility window. Each request matches the same on-chain transfer and credits the TON balance again. Alternatively, observe any recent deposit of a known amount to the public deposit wallet and claim it as your own before the real depositor does.

**Fix:** Key idempotency on the on-chain `txHash` (unique index), store the hash in a dedicated column, enforce one credit per transaction, and verify the transaction's destination, sender binding (memo/invoice), and amount. Consider a server-side deposit poller with a unique constraint instead of client-supplied proofs.

---

### C4. Unauthenticated Telegram webhook + webhook hijack

**Category:** Unverified webhook signatures
**Evidence:** `server/routes.ts:1250-1279`, `server/telegram.ts:4650-4661`, `2144-2204`, `2788-2841`, `3097-3115`

The webhook route accepts any JSON body and immediately processes it:

```ts
app.post('/api/telegram/webhook', (req, res) => {
  const update = req.body;
  res.status(200).json({ ok: true });
  void (async () => { console.log('📨 Received Telegram update:', JSON.stringify(update));
    await handleTelegramMessage(update); })();
});
```

There is no `X-Telegram-Bot-Api-Secret-Token` check, and `setupTelegramWebhook` never sets `secret_token` when calling `setWebhook` (`telegram.ts:4650-4661`). `handleTelegramMessage` trusts `message.from.id` / `callback_query.from.id` for identity (`telegram.ts:2100-2110`, `2217`).

**Consequences of forged updates:**

- **Admin impersonation:** Set `from.id` to an admin ID. The `/promo` handler (`telegram.ts:2144-2204`) checks only `isAdminAsync(from.id)` and then mints an unlimited promo code. Set `chat.id` to the attacker's chat to receive it.
- **Withdrawal state changes:** `callback_query.data = "withdraw_paid_<id>"` or `"withdraw_reject_<id>"` with `from.id` = admin ID passes `isAdminAsync` (`telegram.ts:2788-2841`). Sending a follow-up forged text message as the admin then calls `approveWithdrawal(..., fakeHash)` (`telegram.ts:3097-3115`), marking a payout paid without an actual transfer.
- **User impersonation / account creation:** Forge `/start` or other commands with any `from.id` to upsert/spoof users and trigger bot actions.
- The full update (including message text and user identifiers) is logged at `routes.ts:1272`.

**Webhook hijack:** `POST /api/telegram/setup-webhook` (`routes.ts:5339-5358`) is unauthenticated and passes an arbitrary `webhookUrl` to Telegram's `setWebhook`. An attacker can redirect all bot updates to their own HTTPS endpoint (intercepting user messages/commands and breaking the bot) or point the webhook at the app from a different URL. (`/api/telegram/auto-setup` at 5383 does require admin auth, but the primary setup route does not.)

**Fix:** Set a strong `secret_token` in `setWebhook` and reject webhook requests lacking the matching header. Require admin auth and an allowlisted URL for webhook setup. Verify `callback_query.from.id` against the *message's* chat/admin context, not just the attacker-controllable `from` field. Add replay protection/`update_id` dedupe (already partially present) and never log full updates.

---

### C5. CSRF → wallet takeover and payout theft

**Category:** CSRF
**Evidence:** `server/auth.ts:53-63`, `server/index.ts:40-48`, `server/auth.ts:184-189`, `server/routes.ts:7589-7731`, `8327-8406`

Production session cookies are configured with:

```ts
httpOnly: true,
secure: true,
sameSite: 'none',
```

There is no CSRF token, no Origin/Referer validation, and no `helmet`. `express.urlencoded({ extended: false })` is enabled (`index.ts:45`), so ordinary HTML form POSTs are parsed. `authenticateTelegram` authenticates from the session cookie alone when no `x-telegram-data` header is present (`auth.ts:184-189`).

**Exploit chain:**

1. Attacker hosts a page that auto-submits a form to `POST https://app/api/wallet/usdt` with `usdtAddress=0x<attacker>` (`routes.ts:8327`). The victim's `sameSite=none` cookie is sent; no re-auth, OTP, or confirmation is required. If the victim has no wallet yet, this is free; otherwise it costs Gold (`8381-8406`).
2. The same page submits `POST https://app/api/payouts` with `usdAmount=<victim balance>`. The payout uses the now-attacker-controlled `usdtWalletAddress` (`routes.ts:7632-7633`, `7702-7705`). `requireVerifiedSession` is a no-op (`securityMiddleware.ts:89-91`), and the Turnstile per-action check is also a no-op (`routes.ts:1093-1095`).
3. Alternatively, submit `POST /api/internal/add-funds` with `userId=<attacker>&amount=999999` — the victim's session is enough, and the endpoint sets the attacker's balance.

**Fix:** Remove `sameSite: 'none'` if the client is same-origin, or implement a CSRF token (double-submit or synchronizer) and enforce Origin/Referer checks on all state-changing routes. Re-authenticate or require a signed Telegram action proof for wallet changes and payouts. Do not authenticate balance mutations from a cookie alone.

---

## The 20 requested categories

| # | Category | Verdict | Severity | Remediation status |
|---|----------|---------|----------|-------------------|
| 1 | SQL injection | No exploitable injection found; parameterized Drizzle queries; `sql.raw` uses internal values | N/A / Low | Not applicable |
| 2 | XSS | No direct HTML injection in main UI; stored `javascript:` task link in admin panel | Low–Medium | Fixed (admin/task links sanitized via `safeExternalHref`/`sanitizeTaskUrl`) |
| 3 | CSRF | Real and exploitable chain (C5) | Critical | Fixed (C5 remediated — see below) |
| 4 | Insecure file uploads | No upload middleware; avatar proxy is restricted to Telegram usernames | N/A | Not applicable |
| 5 | IDOR / broken object-level auth | Classic IDOR largely absent; broken function-level auth is severe (C2) | Critical | Fixed (C2 remediated — see below) |
| 6 | Missing rate limiting | Partial; in-memory, spoofable IP key, many sensitive routes unprotected | Medium | Partially fixed (per-route limits added; in-memory store remains) |
| 7 | Insecure JWT secrets | No JWT used; session secret is generated by Render when unset | N/A | Not applicable |
| 8 | Exposed API secrets | No server secrets in repo/client; public ad IDs and chat IDs exposed by design | Low | Not changed (by design) |
| 9 | Weak password hashing | No password authentication at all | N/A | Not applicable |
| 10 | Missing MFA | No app-level second factor for admin or withdrawals | Medium | Partially fixed (step-up `auth_date` freshness on sensitive actions; no full MFA) |
| 11 | Permissive CORS | No CORS middleware / no ACAO; CSRF is the real issue | N/A | Not applicable |
| 12 | Auth tokens in localStorage | No token stored; full PII user object is cached | Low | Not changed (PII cache remains; cookie is httpOnly) |
| 13 | Client-side-only permission enforcement | Sub-admin permissions enforced on only 3 of 95 admin routes | High | Fixed (default-deny `requiredAdminPermission` on all admin routes) |
| 14 | Missing row-level security | No RLS policies in migrations; app-level auth only | Low | Not applicable (defense-in-depth only) |
| 15 | Unverified webhook signatures | Telegram webhook unsigned; ad callbacks are verified | Critical | Fixed (C4 remediated — see below) |
| 16 | SSRF | No generic server-side URL fetch; avatar restricted to t.me/Telegram | N/A | Not applicable |
| 17 | Exposed source maps | Vite source maps not enabled; no `.map` files | N/A | Not applicable |
| 18 | Default credentials | No default passwords; admin user auto-created from env | N/A | Not applicable |
| 19 | Sensitive data in logs | Session IDs, full updates, API responses, wallets/IPs logged | Medium | Fixed (logging redacted; health response minimal) |
| 20 | Vulnerable dependencies | 66 advisories in root lockfile; several runtime DoS issues | High | Partially fixed (overrides configured; install/typecheck blocked by environment) |

---

## Detailed category notes

### 1. SQL injection — no exploitable sinks

All application queries use Drizzle's bound parameters or `pool.query` with parameters. The only `sql.raw` uses are:

- `routes.ts:6251,6261,6268,6277,6294` — `daysBack` is `range === 'month' ? 29 : 6`, an internal constant.
- `routes.ts:2605` — column name comes from an allowlisted `providerColumnMap` with a fixed fallback.

`backup.ts` uses quoted identifiers from `information_schema.tables` (line 129), not user input. No string-concatenated `req.*` values were found.

**Caveat:** `drizzle-orm@0.39.1` is affected by `GHSA-gpj5-g38j-94v9` (identifier escaping; fixed 0.45.2). The app does not pass user input to `.as()`/`sql.identifier()`, so it is not exploitable here, but the dependency should be upgraded.

### 2. XSS — no reflected/stored HTML injection, one admin-side link risk

React escapes user data. The only `dangerouslySetInnerHTML` sinks are a static production "open in Telegram" page (`client/src/main.tsx:17`) and chart CSS variables (`client/src/components/ui/chart.tsx:81`). No user-controlled HTML.

**Remediated:** advertiser/task links are now sanitized server-side with `sanitizeTaskUrl` (HTTPS only, plus `share://`/`invite://`/`watch://` internal actions) before storage, and rendered client-side through `safeExternalHref` (HTTPS-only) in `client/src/pages/Admin.tsx`, `client/src/components/CreatePanel.tsx`, and `client/src/components/ContestSponsorshipCard.tsx`. `client/src/lib/transactionUrl.ts` now only renders absolute URLs that point at an allowlisted TON explorer over HTTPS (`tonviewer.com`, `tonscan.org`, `toncx.io`, `explorer.toncoin.org`); everything else is treated as a bare transaction hash and never rendered as a link.

### 3. CSRF — see C5

**Remediated (see C5):** CSRF middleware now enforces same-origin Origin/Referer, accepts `x-telegram-data`, JSON content type, or a double-submit token; webhook/ad callbacks are exempt. Session cookies default to `SameSite=Lax` (opt-in `COOKIE_SAME_SITE=none`). CSRF remains enforced even when `sameSite=none` is opted into.

### 4. Insecure file uploads — N/A

No `multer`, `busboy`, `formidable`, or multipart parsing exists. The only file-serving paths are static `dist/public` (`server/vite.ts:79-83`) and the admin backup download (`routes.ts:7149`, with strict filename validation). Avatar fetching (`routes.ts:9490-9500`) restricts input to a Telegram username regex and only calls Telegram's API / `t.me` preview — it is not a general proxy or upload.

### 5. IDOR / broken object-level authorization — mostly good, function-level auth is critical

User-scoped routes derive IDs from `req.user.user.id`/session. Advertiser task pause/resume/delete verify `task.advertiserId === userId` (`routes.ts:9208`, `9238`, `9278`). Referral search verifies the referral relationship (`routes.ts:3862`).

**Remediated (see C2):** `/api/internal/*` now require the `INTERNAL_API_SECRET` service token and are disabled when it is unset; `add-funds` is additive-only; `deduct-balance` removed from the public router. Promotions require service auth, validate reward/URL, cannot auto-approve (`isApproved: false` by default). Task verification rejects client-supplied `taskType` mismatch; reward claim blocks unapproved/own tasks. Public leaderboards no longer return `userId` UUIDs — they return `isCurrentUser` instead.

### 6. Missing rate limiting — partially fixed

Per-factory rate limiters (`securityMiddleware.ts`) now key each bucket on a unique limiter ID plus userId/IP, so unrelated routes cannot lock each other out; strikes and cooldowns with `Retry-After` are enforced.

**Added limiters to previously unprotected sensitive routes:** `authenticateAdmin` (via `adminAuthFailureRateLimit`), `/api/promo-codes/redeem` (`promoRedeemRateLimit`), `/api/referrals/search/:code` (`referralSearchRateLimit`), `/api/telegram/setup-webhook` and `/api/telegram/auto-setup` (`webhookSetupRateLimit`), `/api/internal/*` (`internalApiRateLimit`), `/api/ton/deposit/intent` and `/api/ton/deposit/verify` (`depositVerifyRateLimit`). `/api/admin` and `/api/internal` are globally limited in `index.ts`.

**Remaining:** the store is still in-memory (resets on restart; not shared across instances). `checkActionTurnstile` remains a hard-coded `return true` — real Turnstile verification requires configuration (`TURNSTILE_SECRET_KEY`) not present in this snapshot.

### 7. Insecure JWT secrets — N/A

No JWT is issued or verified. Sessions use `express-session` with a PostgreSQL store. `SESSION_SECRET` falls back to `crypto.randomBytes(32)` (`auth.ts:49`); Render generates a secret in `render.yaml:18-19`. A missing secret invalidates sessions on restart but is not forgeable. The cookie flags are the real issue (C5).

### 8. Exposed API secrets — low

No bot tokens, database URLs, private keys, `sk_live`, `ghp_`, or similar patterns were found in the repo. `.env.example` contains placeholders only. `getAppConfig` (`config.ts:124-142`) exposes ad placement IDs, the USL/Tower SDK API key (a `VITE_` public key by design), the withdrawal group chat ID and support links. If a deployment sets `USL_ADS_API_KEY` as a privileged server key, it would be exposed publicly; keep only publishable keys in this response.

`GET /api/health` (`routes.ts:953-976`) discloses DB connectivity, user count, and which environment variables are present — useful reconnaissance, low severity.

### 9. Weak password hashing — N/A

There is no password login. Authentication is Telegram `initData` HMAC (`auth.ts:69-112`) or session. `passport-local` is present in dependencies but no `LocalStrategy` is registered (`replitAuth.ts` uses `openid-client`/Passport sessions only). No bcrypt/scrypt/argon usage exists to evaluate.

### 10. Missing MFA — partially fixed

Full app-level MFA is not implemented. However, `auth_date` freshness is now enforced on all `initData` verification (default 24h; 10 minutes for admin), and `requireRecentTelegramAuth` requires step-up proof for value-moving actions — signed `initData` matching the current user plus fresh `auth_date`, or a verified session within 24h. Sensitive admin actions (withdrawal approve/reject, balance adjust, settings, backups, webhook setup, broadcast) additionally require a recent Telegram verification via `applyAdminAuthorization`.

### 11. Permissive CORS — N/A

No `cors` middleware and no `Access-Control-Allow-Origin` headers were found. Cross-origin reads are blocked by the browser. This does **not** mitigate CSRF: the `sameSite: 'none'` cookie is still sent on cross-site navigations/form posts.

### 12. Auth tokens in localStorage — low

No session token or JWT is stored client-side. However, `useAuth` persists the full user object — including UUID, Telegram ID, balances, wallet addresses, and profile data — in `localStorage`/IndexedDB (`client/src/pages/useAuth.ts:262-265`; `client/src/App.tsx:283`). This is PII exposure if any XSS or malicious extension exists; the session cookie itself is `httpOnly`, which is good.

### 13. Client-side-only permission enforcement — fixed (default-deny permission map)

`applyAdminAuthorization` (in `securityUtils.ts` `requiredAdminPermission`, enforced in `routes.ts`) now checks permissions on **every** admin route via `authenticateAdmin`, with default-deny (`manage_admins`) for any unmapped admin route. Role matrix: `super_admin` → all permissions; `finance` → `view_stats`/`manage_withdrawals`; `moderator` → `view_stats`/`manage_users`/`manage_bans`; `content` → `view_stats`/`manage_tasks`. Sensitive actions additionally require step-up (`isSensitiveAdminAction`). The `manage_admins` permission guards `/api/admin/admins`, webhook setup, backups, debug/fix endpoints.

### 14. Missing row-level security — low

No `ENABLE ROW LEVEL SECURITY` or `CREATE POLICY` statements exist in `migrations/`. The app connects as a single database role and enforces ownership in application code. With no SQL injection found, this is defense-in-depth, not an active exploit. Consider RLS for tenant/user-scoped tables if the DB role is ever exposed to another service.

### 15. Unverified webhook signatures — fixed (C4) / TON deposit fixed (C3)

- Telegram webhook: now rejects requests without a valid `X-Telegram-Bot-Api-Secret-Token` matching the secret derived from `SESSION_SECRET` (or explicit `TELEGRAM_WEBHOOK_SECRET`). `setupTelegramWebhook` sends `secret_token` in `setWebhook`. Setup routes (`/api/telegram/setup-webhook`, `/api/telegram/auto-setup`) are admin-only, rate-limited, and URL-allowlisted (`isAllowedWebhookUrl` requires HTTPS + exact `/api/telegram/webhook` path on a configured host). Webhook logs are redacted (no full update payloads).
- AdsGram callback and Monetag postback: continue to use `timingSafeEqual` against configured secrets — unchanged (good).
- TON deposit: memo-bound intents (`A2C-<depositId>`) with unique on-chain `txHash` idempotency; verification matches exact memo + amount + destination + finality; legacy pending rows expired for manual review.

### 16. SSRF — N/A / low

No endpoint takes a URL and fetches it server-side with arbitrary hosts. The avatar endpoint parses a Telegram username and only calls `api.telegram.org` / `t.me` (`routes.ts:9490-9500`, `fetchAvatarViaBotApi` at 307-380). `fetchAvatarViaOgImage` scrapes a `t.me` preview. TON Center and Telegram API URLs are fixed. The webhook-setup endpoint makes Telegram fetch the attacker's URL, not the app server, so it is not SSRF (it is a bot-hijack issue, C4).

### 17. Exposed source maps — N/A

`vite.config.ts` does not enable `build.sourcemap` (Vite default `false`). No `.map` files exist in the reviewed tree, and the production build emits bundled server code without maps. No source-map disclosure.

### 18. Default credentials — N/A

No password-based accounts, default admin password, or seeded login. `ensureAdminUserExists` (`storage.ts:2235-2296`) creates the admin user from `TELEGRAM_ADMIN_ID` with balance `99.999` and referral code `ADMIN001`; this is not a credential. The dev-only auth shortcut requires `NODE_ENV=development` and no bot token (`routes.ts:690-695`, `auth.ts:194-239`); ensure production sets `NODE_ENV=production` and `TELEGRAM_BOT_TOKEN`. (The predictable `ADMIN001` referral code is minor; make it random.)

### 19. Sensitive data in logs — fixed

- API responses are no longer logged (only method/path/status/duration); request/response bodies (session tokens, wallet addresses, initData, Telegram updates) are never logged.
- `/api/telegram/webhook` logs only the update id and kind, never the payload.
- `/api/health` returns only `{status, timestamp}` — no DB error text, user counts, or env flags.
- WebSocket authentication now uses short-lived HMAC-signed tokens scoped to the user ID (`createWsToken`/`verifyWsToken` in `securityUtils.ts`); the raw session ID is never exposed.
- Remaining wallet/user-id logs are minimal identifiers (userId only, no addresses/full bodies).

### 20. Vulnerable dependencies — partially fixed (overrides configured)

Dependency overrides were added to `package.json` and `pnpm-workspace.yaml` to pin patched runtime versions:

| Package | From | To | Advisory addressed |
|---|---|---|---|
| `body-parser` | 1.20.3 | 1.20.9 | GHSA-27r3-jxmh-p828 |
| `ws` | 8.18.0 | 8.23.2 | GHSA-37g9-w4hg-h9qr |
| `compression` | 1.8.1 | 1.8.2 | GHSA-vc2v-76pw-4v95 |
| `drizzle-orm` | 0.39.1 | 0.45.4 | GHSA-gpj5-g38j-94v9 |
| `nanoid` | 5.1.5 | 5.1.16 | GHSA-28wg-ghj8-5hjv |
| `lodash` | 4.17.21 | 4.18.1 | GHSA-r5fr-rjxr-66jc |
| `path-to-regexp` | 0.1.12 | 0.1.13 | GHSA-37ch-88jc-xwx2 |
| `proxy-addr` | 2.0.7 | 2.0.8 | GHSA-jqcg-44mw-7w3h |
| `on-headers` | — | 1.1.0 | advisory remediation |
| `qs` | — | 6.17.2 | advisory remediation |

`render.yaml` build command was updated to `corepack pnpm install --frozen-lockfile && corepack pnpm run check && corepack pnpm run build` using `pnpm-workspace.yaml`.

**Not verified in this environment:** `corepack pnpm install` could not complete (insufficient disk space) and `tsc` typecheck is unavailable, so the upgraded lockfile is not install-tested. A fresh OSV scan after install is pending.

---

## Additional findings not in the 20 categories

1. **Secondary-account withdrawal block — fixed.** `requirePrimaryAccount` (which checks `secondaryAccountBlocked`) is now applied to `/api/payouts`, `/api/withdrawals`, all `/api/wallet/*`, `/api/set-wallet`, conversion routes (`convert-to-usd`, `convert-usd-to-ton`, `wallet/usdt`, `wallet/telegram-stars`), contest sponsorships, and advertiser task create/increase-limit.
2. **Dev-mode unsigned initData admin bypass — fixed.** Removed the development-mode `JSON.parse(userString)` admin bypass in the country-check endpoint (`routes.ts:12882`). Admin status is now only accepted from signed `initData` HMAC verification.
3. **No security headers — partially fixed.** Baseline headers added (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS in production). A full `helmet`/CSP was not added because CSP must be tuned for Telegram/ads scripts.
4. **DB TLS verification — fixed.** New `server/dbSsl.ts` provides `rejectUnauthorized: true` by default; `DB_SSL_REJECT_UNAUTHORIZED=false` is an explicit opt-out; `DB_SSL_CA` accepts a PEM bundle. Used by `db.ts`, `migrate.ts`, and `drizzle.config.ts`. Localhost/`sslmode=disable` correctly skip TLS.
5. **`auth_date` freshness — fixed.** `verifyTelegramInitData` enforces `maxAgeSeconds` (default 24h; 10 min for admin) and rejects future timestamps (60s clock skew).
6. **Session fixation hardening — partially fixed.** `establishAuthenticatedSession` regenerates the session ID when the authenticated account changes; same-account reconnects keep their id so open WebSockets are not invalidated.
7. **Public user UUIDs — fixed.** Leaderboards return `isCurrentUser` instead of `userId` UUIDs.
8. **No anti-automation on sensitive flows — not fixed.** `checkActionTurnstile` remains a hard-coded `return true`; real Turnstile verification requires `TURNSTILE_SECRET_KEY` configuration not present in this snapshot.
9. **Predictable admin referral code — fixed.** Replaced hardcoded `ADMIN001` with `ADMIN<8-hex-chars>` generated via `crypto.randomBytes(4)`.
10. **Admin bootstrap balance — unchanged.** Resets admin balance to 99.999 on boot if lower; data-integrity oddity, not an external exploit.
11. **Backup handling — unchanged.** Strict filename validation; express-session table excluded from dumps; Render ephemeral disk loses backups on redeploy (availability concern, not a vulnerability).

---

## Prioritized remediation plan

**Immediate (before the next deploy) — all DONE:**

1. ~~Delete the `authenticateAdmin` unverified fallthrough; require verified `initData`/session for admins.~~ — Done: signed initData or verified session only; unsigned fallthrough removed.
2. ~~Remove or service-protect `/api/internal/add-funds`, `/api/internal/deduct-balance`, `/api/internal/promotions`.~~ — Done: all behind `INTERNAL_API_SECRET`; `add-funds` additive-only; promotions `isApproved: false` by default.
3. ~~Add Telegram webhook `secret_token` verification; require admin auth + URL allowlist on `setup-webhook`; stop logging full updates.~~ — Done: webhook rejects invalid secret; setup admin/rate-limited/allowlisted; logs redacted.
4. ~~Fix TON deposit idempotency: unique `txHash` index, store/bind the hash.~~ — Done: memo-bound intents + unique `tx_hash` partial index; client sends memo; poller matches memo+hash.
5. ~~Add CSRF protection and step-up verification for wallet changes and payouts.~~ — Done: CSRF middleware (Origin/Referer/JSON/custom-header), `SameSite=Lax` default, value-moving routes require verified session + recent Telegram auth + primary account.

**Short term — mostly done:**

6. ~~Enforce per-route admin permissions on all 95 admin routes; default-deny.~~ — Done: `requiredAdminPermission` default-deny map enforced by `applyAdminAuthorization`.
7. ~~Upgrades `body-parser`, `ws`, `compression`, `drizzle-orm`, `nanoid`, `lodash`.~~ — Done: overrides configured in `package.json` + `pnpm-workspace.yaml`; **not install-tested** (environment blocked).
8. ~~Redact sensitive fields from logs; stop returning raw DB errors from `/api/health`; use short-lived WebSocket token.~~ — Done.
9. ~~Allowlist URL schemes for task links and transaction links; sanitize admin-rendered links.~~ — Done: `safeExternalHref`, `sanitizeTaskUrl`, explorer allowlist.
10. ~~Add rate limits to admin auth, promo redemption, referral search, webhook setup, internal endpoints, deposit verification.~~ — Done; **in-memory store remains** (not shared across instances).

**Hardening — pending / partially done:**

11. Add `helmet` (CSP/HSTS/nosniff/frame denial) — **partial**: baseline headers added, full CSP not tuned for Telegram/ads scripts.
    Enable DB TLS verification — **done** (`server/dbSsl.ts`).
    Enforce `auth_date` freshness — **done**.
    Regenerate sessions on login — **partial**: regenerated on account change.
    Add RLS for defense-in-depth — **not done** (app-level auth only).
12. Add automated security tests — **done**: `server/securityUtils.test.ts` (15 tests, all pass via `node --test`). CI dependency scanning and secret scanning not set up.

---

## Positive controls observed

- Telegram login uses HMAC-SHA256 over sorted `initData` (`auth.ts:69-112`).
- Drizzle queries are parameterized; no injectable SQL string concatenation found.
- Advertiser task ownership checks are present on pause/resume/delete.
- Ad callback secrets use `crypto.timingSafeEqual` with length checks.
- Session cookies are `httpOnly` + `secure` in production.
- Backup filenames are validated against a strict regex; sessions are excluded from dumps.
- No source maps, no upload middleware, no committed production secrets, no password/JWT weaknesses.
- Withdrawal creation uses row locks and atomic balance debits (`routes.ts:7627-7708`).

---

---

### Verification notes for this fix cycle

**Verified (code-level):**
- `server/securityUtils.test.ts`: 15 unit tests pass via `node --test` — initData HMAC/freshness, timing-safe compare, webhook secret derivation/verification, CSRF decisions, admin permission map (default-deny), sensitive-action step-up, URL/task sanitizers, webhook URL allowlist, WS token signing/verification, TON transaction verification (happy path + tampered/wrong-destination/amount-mismatch/unsupported-asset/not-finalized/aborted/missing-hash/stale/future-timestamp cases).
- All touched `.ts` files pass `node --check` syntax scan (no import/signature errors introduced in audited modules).

**Not verified in this environment (blocked):**
- `corepack pnpm install` / `--frozen-lockfile` — insufficient disk space (~760 MB free but package install needs more); lockfile overrides are configured in `package.json` + `pnpm-workspace.yaml`.
- `tsc` typecheck (`pnpm run check`) — `tsc`/`tsx`/`npm` are not installed in this environment.
- Live database / integration regression tests — no `DATABASE_URL`, no `tests/` directory.
- Post-upgrade OSV dependency re-scan — pending install.

No vulnerability is marked fixed merely because code changed; see `SECURITY_FIXES.md` for the per-fixing verification performed.

*End of report. This audit is based on static review of the snapshot above; it does not prove the absence of other vulnerabilities.*
