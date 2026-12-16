/**
 * Regression tests for the pure security helpers.
 *
 * Run with: node --test server/securityUtils.test.ts
 * (Node 22.18+/24 strips TypeScript types natively; the test file is excluded
 * from the production tsconfig.)
 */

import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  ADMIN_INIT_DATA_MAX_AGE_SECONDS,
  DEFAULT_INIT_DATA_MAX_AGE_SECONDS,
  createWsToken,
  evaluateCsrfRequest,
  getTelegramWebhookSecret,
  isAllowedWebhookUrl,
  isCsrfExemptPath,
  isSensitiveAdminAction,
  isTelegramLink,
  requiredAdminPermission,
  sanitizeExternalUrl,
  sanitizeTaskUrl,
  timingSafeEqualString,
  verifyTelegramInitData,
  verifyTelegramWebhookSecret,
  verifyTonTransactionData,
  verifyWsToken,
} from "./securityUtils.ts";

const BOT_TOKEN = "123456:TEST-bot-token-for-unit-tests";

function signInitData(fields: Record<string, string>, botToken = BOT_TOKEN): string {
  const params = new URLSearchParams(fields);
  params.delete("hash");
  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  params.set("hash", hash);
  return params.toString();
}

function validInitData(overrides: Record<string, string> = {}): string {
  return signInitData({
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: "AAH-test-query",
    user: JSON.stringify({ id: 42, first_name: "Test", username: "tester" }),
    ...overrides,
  });
}

test("verifyTelegramInitData accepts a correctly signed, fresh payload", () => {
  const result = verifyTelegramInitData(validInitData(), BOT_TOKEN);
  assert.equal(result.isValid, true);
  assert.equal(result.user.id, 42);
});

test("verifyTelegramInitData rejects tampering, stale and future payloads", () => {
  const fresh = validInitData();
  const tampered = fresh.replace(/(^|&)query_id=[^&]*/, "$1query_id=evil");
  assert.notEqual(tampered, fresh);
  assert.equal(verifyTelegramInitData(tampered, BOT_TOKEN).isValid, false);

  const stale = validInitData({
    auth_date: String(Math.floor(Date.now() / 1000) - DEFAULT_INIT_DATA_MAX_AGE_SECONDS - 60),
  });
  assert.equal(verifyTelegramInitData(stale, BOT_TOKEN).error, "stale_auth_date");

  const future = validInitData({ auth_date: String(Math.floor(Date.now() / 1000) + 600) });
  assert.equal(verifyTelegramInitData(future, BOT_TOKEN).error, "future_auth_date");
});

test("verifyTelegramInitData enforces the shorter admin window", () => {
  const authDate = Math.floor(Date.now() / 1000) - ADMIN_INIT_DATA_MAX_AGE_SECONDS - 5;
  const data = validInitData({ auth_date: String(authDate) });
  assert.equal(verifyTelegramInitData(data, BOT_TOKEN).isValid, true);
  assert.equal(
    verifyTelegramInitData(data, BOT_TOKEN, { maxAgeSeconds: ADMIN_INIT_DATA_MAX_AGE_SECONDS }).isValid,
    false,
  );
});

test("timingSafeEqualString behaves like a strict equality check", () => {
  assert.equal(timingSafeEqualString("abc", "abc"), true);
  assert.equal(timingSafeEqualString("abc", "abd"), false);
  assert.equal(timingSafeEqualString("abc", "abcd"), false);
  assert.equal(timingSafeEqualString(undefined, "abc"), false);
});

test("Telegram webhook secret is derived when no explicit secret is set", () => {
  const oldExplicit = process.env.TELEGRAM_WEBHOOK_SECRET;
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
  try {
    const secret = getTelegramWebhookSecret("session-secret");
    assert.ok(secret);
    assert.match(secret!, /^[A-Za-z0-9_-]{1,256}$/);
    assert.equal(verifyTelegramWebhookSecret(secret, "session-secret"), true);
    assert.equal(verifyTelegramWebhookSecret("wrong", "session-secret"), false);
    assert.notEqual(secret, getTelegramWebhookSecret("different-session-secret"));
  } finally {
    if (oldExplicit === undefined) delete process.env.TELEGRAM_WEBHOOK_SECRET;
    else process.env.TELEGRAM_WEBHOOK_SECRET = oldExplicit;
  }
});

test("CSRF gate blocks header-less mutations but accepts same-origin/JSON/custom-header proof", () => {
  const base = { method: "POST", requestOrigin: "https://app.example.com" } as const;

  assert.equal(evaluateCsrfRequest({ ...base }), "reject_missing_proof");
  assert.equal(
    evaluateCsrfRequest({ ...base, origin: "https://evil.example" }),
    "reject_origin",
  );
  assert.equal(evaluateCsrfRequest({ ...base, origin: "null" }), "reject_origin");
  assert.equal(evaluateCsrfRequest({ ...base, origin: "https://app.example.com" }), "allow");
  assert.equal(
    evaluateCsrfRequest({ ...base, referer: "https://app.example.com/settings" }),
    "allow",
  );
  assert.equal(evaluateCsrfRequest({ ...base, hasTelegramHeader: true }), "allow");
  assert.equal(evaluateCsrfRequest({ ...base, hasJsonContentType: true }), "allow");
  assert.equal(evaluateCsrfRequest({ ...base, method: "GET" }), "allow");
});

test("CSRF exempt list is explicit and narrow", () => {
  assert.equal(isCsrfExemptPath("/api/telegram/webhook"), true);
  assert.equal(isCsrfExemptPath("/api/adsgram/callback/abc"), true);
  assert.equal(isCsrfExemptPath("/api/wallet/save"), false);
  assert.equal(isCsrfExemptPath("/api/telegram/webhook/extra"), false);
});

test("admin permission map is default-deny and matches sensitive routes", () => {
  assert.equal(requiredAdminPermission("POST", "/api/admin/users/abc/adjust-balance"), "manage_users");
  assert.equal(requiredAdminPermission("POST", "/api/admin/withdrawals/abc/approve"), "manage_withdrawals");
  assert.equal(requiredAdminPermission("GET", "/api/admin/settings"), "view_stats");
  assert.equal(requiredAdminPermission("POST", "/api/admin/settings"), "manage_settings");
  assert.equal(requiredAdminPermission("POST", "/api/promo-codes/create"), "manage_promos");
  assert.equal(requiredAdminPermission("POST", "/api/admin/unknown-route"), "manage_admins");
  assert.equal(requiredAdminPermission("POST", "/api/debug/anything"), "manage_admins");
});

test("sensitive admin actions require a step-up proof", () => {
  assert.equal(isSensitiveAdminAction("POST", "/api/admin/withdrawals/abc/approve"), true);
  assert.equal(isSensitiveAdminAction("POST", "/api/admin/users/abc/adjust-balance"), true);
  assert.equal(isSensitiveAdminAction("POST", "/api/telegram/setup-webhook"), true);
  assert.equal(isSensitiveAdminAction("POST", "/api/admin/users/abc/ban"), false);
  assert.equal(isSensitiveAdminAction("GET", "/api/admin/stats"), false);
});

test("task/url sanitizers only allow HTTPS or explicit internal actions", () => {
  assert.equal(sanitizeExternalUrl("https://t.me/channel"), "https://t.me/channel");
  assert.equal(sanitizeExternalUrl("http://t.me/channel"), null);
  assert.equal(sanitizeExternalUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeExternalUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(sanitizeExternalUrl("//evil.example"), null);
  assert.equal(sanitizeTaskUrl("share://invite"), "share://invite");
  assert.equal(sanitizeTaskUrl("watch://ads"), "watch://ads");
  assert.equal(sanitizeTaskUrl("javascript:alert(1)"), null);
  assert.equal(isTelegramLink("https://t.me/example"), true);
  assert.equal(isTelegramLink("https://evil.example/t.me"), false);
});

test("webhook URL allowlist requires configured HTTPS origin and the exact callback path", () => {
  const old = process.env.TELEGRAM_APP_URL;
  process.env.TELEGRAM_APP_URL = "https://app.example.com";
  try {
    assert.equal(isAllowedWebhookUrl("https://app.example.com/api/telegram/webhook"), true);
    assert.equal(isAllowedWebhookUrl("http://app.example.com/api/telegram/webhook"), false);
    assert.equal(isAllowedWebhookUrl("https://evil.example/api/telegram/webhook"), false);
    assert.equal(isAllowedWebhookUrl("https://app.example.com/other"), false);
    assert.equal(isAllowedWebhookUrl("https://user:pass@app.example.com/api/telegram/webhook"), false);
  } finally {
    if (old === undefined) delete process.env.TELEGRAM_APP_URL;
    else process.env.TELEGRAM_APP_URL = old;
  }
});

test("WebSocket token is signed, scoped and expires", () => {
  const secret = "unit-test-ws-secret";
  const now = Date.now();
  const token = createWsToken("user-123", secret, 60_000, now);
  assert.deepEqual(verifyWsToken(token, secret, now + 1_000), { isValid: true, userId: "user-123" });
  assert.equal(verifyWsToken(token, "wrong-secret", now + 1_000).isValid, false);
  assert.equal(verifyWsToken(token, secret, now + 61_000).isValid, false);
  assert.equal(verifyWsToken("not-a-token", secret, now).isValid, false);
});

const DEPOSIT_RAW = "0:96f4bc0590f46c2ce56c19f97eeb9b7d009b1f3d7b3c7d3a430c424bfd1421c0";

function tonTx(overrides: Record<string, any> = {}): any {
  return {
    hash: "abc123hash",
    now: Math.floor(Date.now() / 1000) - 5,
    finality: "finalized",
    account: DEPOSIT_RAW,
    in_msg: {
      destination: DEPOSIT_RAW,
      value: "1000000000",
      source: "0:source",
    },
    description: { aborted: false, compute_ph: { success: true }, action: { success: true } },
    ...overrides,
  };
}

test("TON verification accepts one exact inbound deposit", () => {
  const result = verifyTonTransactionData({
    tx: tonTx(),
    depositWalletRaw: DEPOSIT_RAW,
    expectedNano: 1_000_000_000n,
  });
  assert.equal(result.verified, true);
  assert.equal(result.txHash, "abc123hash");
});

test("TON verification rejects wrong destination, amount, asset and finality", () => {
  const base = { depositWalletRaw: DEPOSIT_RAW, expectedNano: 1_000_000_000n };

  assert.equal(
    verifyTonTransactionData({ ...base, tx: tonTx({ in_msg: { destination: "0:other", value: "1000000000" } }) }).reason,
    "wrong_destination",
  );
  assert.equal(
    verifyTonTransactionData({ ...base, tx: tonTx({ in_msg: { destination: DEPOSIT_RAW, value: "2000000000" } }) }).reason,
    "amount_mismatch",
  );
  assert.equal(
    verifyTonTransactionData({
      ...base,
      tx: tonTx({
        in_msg: { destination: DEPOSIT_RAW, value: "1000000000", value_extra_currencies: { "123": "1" } },
      }),
    }).reason,
    "unsupported_asset",
  );
  assert.equal(
    verifyTonTransactionData({ ...base, tx: tonTx({ finality: "pending" }) }).reason,
    "not_finalized",
  );
  assert.equal(
    verifyTonTransactionData({ ...base, tx: tonTx({ description: { aborted: true } }) }).reason,
    "aborted",
  );
  assert.equal(
    verifyTonTransactionData({ ...base, tx: tonTx({ hash: "" }) }).reason,
    "missing_hash",
  );
});

test("TON verification rejects stale and future timestamps", () => {
  const base = { depositWalletRaw: DEPOSIT_RAW, expectedNano: 1_000_000_000n };
  const nowSec = Math.floor(Date.now() / 1000);

  assert.equal(
    verifyTonTransactionData({ ...base, tx: tonTx({ now: nowSec - 3_600 }), windowMs: 60_000 }).reason,
    "outside_window",
  );
  assert.equal(
    verifyTonTransactionData({ ...base, tx: tonTx({ now: nowSec + 600 }) }).reason,
    "future_time",
  );
});
