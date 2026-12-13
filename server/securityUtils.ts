/**
 * Pure security helpers shared by the HTTP layer and regression tests.
 *
 * Keep this module free of Express/DB imports so it can be unit-tested with
 * Node's built-in test runner (`node --test`) without installing the full app.
 */

import crypto from "node:crypto";

export const DEFAULT_INIT_DATA_MAX_AGE_SECONDS = 24 * 60 * 60;
export const ADMIN_INIT_DATA_MAX_AGE_SECONDS = 10 * 60;
export const CLOCK_SKEW_SECONDS = 60;

export interface VerifiedTelegramInitData {
  isValid: boolean;
  user?: any;
  authDate?: number;
  error?: "missing_hash" | "invalid_hash" | "missing_user" | "stale_auth_date" | "invalid_auth_date" | "future_auth_date" | "malformed";
}

export function timingSafeEqualString(candidate: unknown, expected: unknown): boolean {
  if (typeof candidate !== "string" || typeof expected !== "string") return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verify Telegram WebApp initData HMAC and freshness.
 *
 * The hash comparison is constant-time. `auth_date` is mandatory and must be
 * within `maxAgeSeconds` of now (small clock skew allowed) so a leaked
 * initData string cannot be replayed indefinitely.
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  options: { maxAgeSeconds?: number; nowMs?: number } = {},
): VerifiedTelegramInitData {
  try {
    if (typeof initData !== "string" || !initData.trim() || typeof botToken !== "string" || !botToken.trim()) {
      return { isValid: false, error: "malformed" };
    }

    const maxAgeSeconds = Number.isFinite(options.maxAgeSeconds)
      ? Math.max(1, Number(options.maxAgeSeconds))
      : DEFAULT_INIT_DATA_MAX_AGE_SECONDS;
    const nowMs = Number.isFinite(options.nowMs) ? Number(options.nowMs) : Date.now();

    const urlParams = new URLSearchParams(initData);
    const hash = urlParams.get("hash");
    if (!hash) return { isValid: false, error: "missing_hash" };

    const authDateRaw = urlParams.get("auth_date");
    if (!authDateRaw || !/^\d{1,12}$/.test(authDateRaw)) {
      return { isValid: false, error: "invalid_auth_date" };
    }
    const authDate = Number(authDateRaw);
    const nowSec = Math.floor(nowMs / 1000);
    if (authDate > nowSec + CLOCK_SKEW_SECONDS) {
      return { isValid: false, error: "future_auth_date" };
    }
    if (nowSec - authDate > maxAgeSeconds) {
      return { isValid: false, error: "stale_auth_date" };
    }

    urlParams.delete("hash");
    const dataCheckString = Array.from(urlParams.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n");

    const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
    const calculatedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

    if (!timingSafeEqualString(calculatedHash, hash)) {
      return { isValid: false, error: "invalid_hash" };
    }

    const userString = urlParams.get("user");
    if (!userString) return { isValid: false, error: "missing_user" };

    let user: any;
    try {
      user = JSON.parse(userString);
    } catch {
      return { isValid: false, error: "missing_user" };
    }
    if (!user || user.id === undefined || user.id === null) {
      return { isValid: false, error: "missing_user" };
    }

    return { isValid: true, user, authDate };
  } catch {
    return { isValid: false, error: "malformed" };
  }
}

/**
 * Telegram's setWebhook secret_token. Use an explicit env value when set;
 * otherwise derive a stable value from SESSION_SECRET so a deployment does not
 * silently run an unsigned webhook. Never returns a hardcoded credential.
 */
export function getTelegramWebhookSecret(sessionSecret?: string): string | undefined {
  // Telegram only accepts A-Z, a-z, 0-9, underscore and hyphen (1-256 chars).
  const telegramSecretFormat = /^[A-Za-z0-9_-]{1,256}$/;
  const explicit = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (explicit) return telegramSecretFormat.test(explicit) ? explicit : undefined;
  const base = (sessionSecret || process.env.SESSION_SECRET || "").trim();
  if (!base) return undefined;
  return crypto.createHmac("sha256", base).update("telegram-webhook-secret-v1").digest("hex");
}

export function verifyTelegramWebhookSecret(received: unknown, sessionSecret?: string): boolean {
  const expected = getTelegramWebhookSecret(sessionSecret);
  if (!expected) return false;
  return timingSafeEqualString(received, expected);
}

export type CsrfDecision = "allow" | "reject_origin" | "reject_missing_proof";

/**
 * CSRF gate for state-changing, cookie-authenticated API requests.
 *
 * A valid same-origin Origin/Referer is sufficient. When the browser omits
 * both headers (some WebViews), a custom header or JSON content-type is
 * required; neither can be produced by a cross-site HTML form without a CORS
 * preflight, which this server does not grant. Cross-site forms therefore
 * cannot mutate a session.
 */
export function evaluateCsrfRequest(input: {
  method: string;
  origin?: string | null;
  referer?: string | null;
  requestOrigin: string;
  allowedOrigins?: string[];
  hasTelegramHeader?: boolean;
  hasJsonContentType?: boolean;
  csrfToken?: string | null;
  sessionCsrfToken?: string | null;
}): CsrfDecision {
  const method = String(input.method || "GET").toUpperCase();
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return "allow";

  const allowed = new Set<string>();
  const addOrigin = (value?: string | null) => {
    if (!value) return;
    try {
      const parsed = new URL(value);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") allowed.add(parsed.origin);
    } catch {
      // ignore invalid values
    }
  };
  addOrigin(input.requestOrigin);
  for (const origin of input.allowedOrigins || []) addOrigin(origin);

  const originHeader = typeof input.origin === "string" ? input.origin.trim() : "";
  const refererHeader = typeof input.referer === "string" ? input.referer.trim() : "";

  if (originHeader) {
    if (originHeader === "null") return "reject_origin";
    try {
      const parsed = new URL(originHeader);
      return allowed.has(parsed.origin) ? "allow" : "reject_origin";
    } catch {
      return "reject_origin";
    }
  }

  if (refererHeader) {
    try {
      const parsed = new URL(refererHeader);
      return allowed.has(parsed.origin) ? "allow" : "reject_origin";
    } catch {
      return "reject_origin";
    }
  }

  // No browser provenance headers. Require an un-forgeable custom header,
  // JSON content-type or the double-submit CSRF token. Cross-site HTML forms
  // can set none of these without a CORS preflight.
  if (input.hasTelegramHeader) return "allow";
  if (input.hasJsonContentType) return "allow";
  if (
    input.csrfToken &&
    input.sessionCsrfToken &&
    timingSafeEqualString(input.csrfToken, input.sessionCsrfToken)
  ) {
    return "allow";
  }

  return "reject_missing_proof";
}

export function buildAllowedOrigins(req: any): string[] {
  const values: Array<string | undefined> = [
    process.env.TELEGRAM_APP_URL,
    process.env.RENDER_EXTERNAL_URL,
    process.env.WEBAPP_URL,
    process.env.APP_ORIGIN,
  ];
  return values.filter((value): value is string => Boolean(value && value.trim()));
}

export function getRequestOrigin(req: any): string {
  const forwardedProto = String(req.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
  const protocol = forwardedProto || req.protocol || "https";
  const host = req.get ? req.get("host") : req.headers?.host;
  return host ? `${protocol}://${host}` : "";
}

/**
 * Endpoints that deliberately do not use cookie authentication and therefore
 * cannot be CSRF targets. Keep this list minimal and explicit.
 */
export function isCsrfExemptPath(pathname: string): boolean {
  const path = String(pathname || "");
  return (
    path === "/api/telegram/webhook" ||
    path === "/api/adsgram/reward" ||
    path === "/api/monetag/postback" ||
    path.startsWith("/api/adsgram/callback") ||
    path.startsWith("/api/monetag/callback")
  );
}

export type AdminPermission =
  | "view_stats"
  | "manage_users"
  | "manage_withdrawals"
  | "manage_tasks"
  | "manage_settings"
  | "manage_promos"
  | "manage_admins"
  | "manage_bans";

const SENSITIVE_SUPER_ADMIN_PATHS = [
  /^\/api\/debug\//,
  /^\/api\/fix-production-/,
  /^\/api\/emergency-fix-/,
  /^\/api\/setup-database$/,
  /^\/api\/telegram\/(setup-webhook|auto-setup)$/,
  /^\/api\/admin\/backups(\/|$)/,
];

/**
 * Default-deny permission map for every admin route. Unknown admin routes are
 * treated as super-admin-only rather than silently inheriting admin access.
 */
export function requiredAdminPermission(method: string, pathname: string): AdminPermission {
  const m = String(method || "GET").toUpperCase();
  const path = String(pathname || "");
  const isRead = m === "GET" || m === "HEAD";

  for (const pattern of SENSITIVE_SUPER_ADMIN_PATHS) {
    if (pattern.test(path)) return "manage_admins";
  }

  if (path.startsWith("/api/admin/admins")) return "manage_admins";

  if (path.startsWith("/api/admin/withdrawals") || path.startsWith("/api/admin/user-withdrawals")) {
    return "manage_withdrawals";
  }

  if (path.startsWith("/api/admin/backups")) return "manage_admins";

  if (path.startsWith("/api/admin/settings")) {
    return isRead ? "view_stats" : "manage_settings";
  }

  if (
    path.startsWith("/api/admin/block-country") ||
    path.startsWith("/api/admin/unblock-country") ||
    path.startsWith("/api/block-country") ||
    path.startsWith("/api/unblock-country") ||
    path.startsWith("/api/admin/countries") ||
    path.startsWith("/api/admin/contest-settings")
  ) {
    return isRead ? "view_stats" : "manage_settings";
  }

  if (path === "/api/promo-codes/create") {
    return "manage_promos";
  }

  if (
    path.startsWith("/api/admin/tasks") ||
    path.startsWith("/api/admin/pending-tasks") ||
    path.startsWith("/api/admin/all-tasks") ||
    path.startsWith("/api/admin/starter-tasks") ||
    path.startsWith("/api/admin/ambassadors") ||
    path.startsWith("/api/admin/contest-sponsorships")
  ) {
    return isRead ? "view_stats" : "manage_tasks";
  }

  if (
    path.startsWith("/api/admin/promos") ||
    path.startsWith("/api/admin/promo-codes")
  ) {
    return isRead ? "view_stats" : "manage_promos";
  }

  if (
    path.startsWith("/api/admin/users") ||
    path.startsWith("/api/admin/banned-users") ||
    path.startsWith("/api/admin/ban-logs") ||
    path.startsWith("/api/admin/secondary-accounts") ||
    path.startsWith("/api/admin/suspicious-users") ||
    path.startsWith("/api/admin/referrals") ||
    path.startsWith("/api/admin/fraud") ||
    path.startsWith("/api/admin/reset-stars") ||
    path.startsWith("/api/admin/repair/")
  ) {
    if (isRead) return "view_stats";
    if (path.includes("/ban") || path.includes("/unban")) return "manage_bans";
    return "manage_users";
  }

  if (
    path.startsWith("/api/admin/broadcast") ||
    path.startsWith("/api/admin/season-broadcast") ||
    path.startsWith("/api/admin/notify-incomplete-tasks")
  ) {
    return "manage_settings";
  }

  if (
    path.startsWith("/api/admin/stats") ||
    path.startsWith("/api/admin/analytics") ||
    path.startsWith("/api/admin/user-") ||
    path.startsWith("/api/admin/user-tracking") ||
    path.startsWith("/api/admin/check")
  ) {
    return "view_stats";
  }

  // Default deny: only a role with manage_admins (super admin by default)
  // may call an unmapped admin endpoint.
  return "manage_admins";
}

/** High-risk admin operations that require a recent step-up confirmation. */
export function isSensitiveAdminAction(method: string, pathname: string): boolean {
  const m = String(method || "GET").toUpperCase();
  const path = String(pathname || "");
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") {
    return (
      path.startsWith("/api/admin/backups") ||
      path.endsWith("/download") ||
      path.startsWith("/api/debug/") ||
      /^\/api\/telegram\/(setup-webhook|auto-setup)$/.test(path)
    );
  }
  return (
    /^\/api\/admin\/users\/[^/]+\/adjust-balance$/.test(path) ||
    /^\/api\/admin\/withdrawals\/[^/]+\/(approve|reject)$/.test(path) ||
    /^\/api\/admin\/backups(\/|$)/.test(path) ||
    /^\/api\/telegram\/(setup-webhook|auto-setup)$/.test(path) ||
    path === "/api/admin/admins" ||
    /^\/api\/admin\/admins\/[^/]+$/.test(path) ||
    path === "/api/admin/settings" ||
    path === "/api/admin/broadcast" ||
    path === "/api/admin/season-broadcast" ||
    path === "/api/admin/reset-stars" ||
    path === "/api/setup-database" ||
    path.startsWith("/api/fix-production-") ||
    path.startsWith("/api/emergency-fix-") ||
    path.startsWith("/api/admin/repair/")
  );
}

export function generateNumericCode(digits = 6): string {
  const max = 10 ** digits;
  return String(crypto.randomInt(0, max)).padStart(digits, "0");
}

export function hashNumericCode(code: string, salt: string): string {
  return crypto.createHmac("sha256", salt).update(String(code)).digest("hex");
}

/** Short-lived, stateless WebSocket token (HMAC-signed userId + expiry). */
export function createWsToken(userId: string, secret: string, ttlMs = 5 * 60 * 1000, nowMs = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ uid: String(userId), exp: nowMs + ttlMs })).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyWsToken(token: unknown, secret: string, nowMs = Date.now()): { isValid: boolean; userId?: string } {
  if (typeof token !== "string" || !token.includes(".") || !secret) return { isValid: false };
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return { isValid: false };
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  if (!timingSafeEqualString(signature, expected)) return { isValid: false };
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data?.uid || !Number.isFinite(data?.exp) || data.exp < nowMs) return { isValid: false };
    return { isValid: true, userId: String(data.uid) };
  } catch {
    return { isValid: false };
  }
}

/**
 * Only https URLs are accepted for user/admin supplied links. `javascript:`,
 * `data:`, protocol-relative and plain-http links are rejected to eliminate
 * stored-XSS/phishing sinks.
 */
export function sanitizeExternalUrl(value: unknown, options: { allowRelativeInternal?: boolean } = {}): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  if (options.allowRelativeInternal && raw.startsWith("internal://")) {
    return /^internal:\/\/[a-z0-9/_-]+$/i.test(raw) ? raw : null;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (!parsed.hostname || parsed.hostname.includes(" ")) return null;
  return parsed.toString();
}

export function isTelegramLink(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === "t.me" || host === "telegram.me" || host === "telegram.dog";
  } catch {
    return false;
  }
}

/**
 * Task links may be normal HTTPS links or one of the app's internal action
 * schemes. Anything else (`javascript:`, `data:`, plain HTTP) is rejected.
 */
export function sanitizeTaskUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  if (/^(share|invite|watch):\/\/[a-z0-9/_?=&.-]+$/i.test(raw)) return raw;
  return sanitizeExternalUrl(raw);
}

/**
 * The webhook may only point back at this deployment. Operators can add
 * additional trusted origins through WEBHOOK_ALLOWED_ORIGINS.
 */
export function isAllowedWebhookUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (!parsed.pathname.endsWith("/api/telegram/webhook")) return false;
  if (parsed.username || parsed.password) return false;

  const allowed = new Set<string>();
  const add = (origin?: string | null) => {
    if (!origin) return;
    try {
      const u = new URL(origin);
      if (u.protocol === "https:" || u.protocol === "http:") allowed.add(u.host.toLowerCase());
    } catch {
      // ignore malformed configuration
    }
  };
  add(process.env.RENDER_EXTERNAL_URL);
  add(process.env.TELEGRAM_APP_URL);
  add(process.env.WEBAPP_URL);
  add(process.env.APP_ORIGIN);
  for (const extra of String(process.env.WEBHOOK_ALLOWED_ORIGINS || "").split(",")) add(extra.trim());

  return allowed.has(parsed.host.toLowerCase());
}

export function isRecentTimestamp(value: unknown, maxAgeMs: number, nowMs = Date.now()): boolean {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return false;
  return nowMs - numeric >= 0 && nowMs - numeric <= maxAgeMs;
}

export interface TonTransactionInput {
  tx: any;
  depositWalletRaw: string;
  expectedNano: bigint;
  windowMs?: number;
  nowMs?: number;
  toleranceNano?: bigint;
}

export interface TonTransactionVerification {
  verified: boolean;
  txHash?: string;
  actualNano?: bigint;
  sender?: string | null;
  txTime?: number;
  reason?: string;
}

/**
 * Validate a TON Center v3 transaction for a deposit.
 *
 * - recipient must be the configured deposit account (in_msg.destination)
 * - the transfer must be inbound, successful/finalized and TON-only
 * - amount must match within a tiny tolerance
 * - timestamp must fall inside the replay window
 */
export function verifyTonTransactionData(input: TonTransactionInput): TonTransactionVerification {
  const { tx, depositWalletRaw, expectedNano } = input;
  if (!tx || typeof tx !== "object") return { verified: false, reason: "malformed" };

  const windowMs = Number.isFinite(input.windowMs) ? Number(input.windowMs) : 30 * 60 * 1000;
  const nowMs = Number.isFinite(input.nowMs) ? Number(input.nowMs) : Date.now();
  const tolerance = input.toleranceNano ?? 1_000_000n;

  const txTime = Number(tx.now ?? 0);
  if (!Number.isFinite(txTime) || txTime <= 0) return { verified: false, reason: "missing_time" };
  if (nowMs / 1000 - txTime > windowMs / 1000) return { verified: false, reason: "outside_window" };
  if (txTime > nowMs / 1000 + CLOCK_SKEW_SECONDS) return { verified: false, reason: "future_time" };

  if (tx.description?.aborted === true) return { verified: false, reason: "aborted" };
  if (tx.description?.compute_ph?.success === false) return { verified: false, reason: "compute_failed" };
  if (tx.description?.action?.success === false) return { verified: false, reason: "action_failed" };
  if (tx.finality && tx.finality !== "finalized") return { verified: false, reason: "not_finalized" };

  const incoming = tx.in_msg;
  if (!incoming || incoming.value === null || incoming.value === undefined) {
    return { verified: false, reason: "no_inbound_message" };
  }
  if (incoming.destination && tx.account && String(incoming.destination) !== String(tx.account)) {
    return { verified: false, reason: "wrong_destination" };
  }
  if (!incoming.destination || String(incoming.destination) !== String(depositWalletRaw)) {
    return { verified: false, reason: "wrong_destination" };
  }
  if (incoming.value_extra_currencies && Object.keys(incoming.value_extra_currencies).length > 0) {
    return { verified: false, reason: "unsupported_asset" };
  }

  let inNano: bigint;
  try {
    inNano = BigInt(incoming.value);
  } catch {
    return { verified: false, reason: "invalid_amount" };
  }
  if (inNano < expectedNano - tolerance || inNano > expectedNano + tolerance) {
    return { verified: false, reason: "amount_mismatch" };
  }

  const txHash = String(tx.hash || "").trim();
  if (!txHash) return { verified: false, reason: "missing_hash" };

  return {
    verified: true,
    txHash,
    actualNano: inNano,
    sender: incoming.source ? String(incoming.source) : null,
    txTime,
  };
}
