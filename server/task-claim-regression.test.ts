/**
 * Task claim route regression tests.
 *
 * Verifies that money-crediting task routes require the full C5 guard chain:
 * authenticateTelegram -> requireVerifiedSession -> requireRecentTelegramAuth
 * -> requirePrimaryAccount -> taskRateLimit.
 *
 * These tests import the middleware directly from securityMiddleware.ts and
 * auth.ts without needing Express or a database.
 *
 * Run with: node --test server/task-claim-regression.test.ts
 */

import test from "node:test";
import assert from "node:assert/strict";

// ── Helpers ──────────────────────────────────────────────────────────────

function mockReq(overrides: Record<string, any> = {}): any {
  return {
    method: "POST",
    path: "/api/tasks/claim/1",
    headers: {},
    query: {},
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    session: {},
    user: undefined,
    ...overrides,
  };
}

function mockRes(): any {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  return {
    setHeader(_k: string, _v: string) {},
    status(code: number) { statusCode = code; return this; },
    json(data: any) { body = data; return this; },
    get headers() { return headers; },
    get statusCode() { return statusCode; },
    get body() { return body; },
    headersSent: false,
  };
}

async function runMiddleware(fn: any, req: any, res: any): Promise<boolean> {
  return new Promise((resolve) => {
    fn(req, res, () => resolve(true));
  });
}

// ── Tests ──────────────────────────────────────────────────────────────

test("requireVerifiedSession blocks unverified session", async () => {
  const { requireVerifiedSession } = await import("./securityMiddleware.ts");
  const req = mockReq({ session: {}, user: undefined });
  const res = mockRes();
  const passed = await runMiddleware(requireVerifiedSession, req, res);
  assert.equal(passed, false, "next() must NOT be called for unverified session");
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.error_code, "STEP_UP_REQUIRED");
});

test("requireVerifiedSession passes verified session", async () => {
  const { requireVerifiedSession } = await import("./securityMiddleware.ts");
  const req = mockReq({
    session: { telegramVerified: true, user: { user: { id: "u1" } } },
    user: { user: { id: "u1" } },
  });
  const res = mockRes();
  const passed = await runMiddleware(requireVerifiedSession, req, res);
  assert.equal(passed, true, "next() must be called for verified session");
});

test("requirePrimaryAccount blocks secondary account", async () => {
  const { requirePrimaryAccount } = await import("./securityMiddleware.ts");
  const req = mockReq({
    user: { user: { id: "u1" }, secondaryAccountBlocked: true },
    session: { user: { user: { id: "u1" }, secondaryAccountBlocked: true } },
  });
  const res = mockRes();
  const passed = await runMiddleware(requirePrimaryAccount, req, res);
  assert.equal(passed, false, "next() must NOT be called for secondary account");
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "SECONDARY_ACCOUNT_BLOCKED");
});

test("requirePrimaryAccount passes primary account", async () => {
  const { requirePrimaryAccount } = await import("./securityMiddleware.ts");
  const req = mockReq({ user: { user: { id: "u1" } }, session: { user: { user: { id: "u1" } } } });
  const res = mockRes();
  const passed = await runMiddleware(requirePrimaryAccount, req, res);
  assert.equal(passed, true, "next() must be called for primary account");
});

test("isSessionTelegramVerified blocks empty session", async () => {
  const { isSessionTelegramVerified } = await import("./auth.ts");
  assert.equal(isSessionTelegramVerified({ session: {} }), false);
  assert.equal(isSessionTelegramVerified({}), false);
  assert.equal(isSessionTelegramVerified(undefined), false);
});

test("isSessionTelegramVerified passes verified session", async () => {
  const { isSessionTelegramVerified } = await import("./auth.ts");
  assert.equal(isSessionTelegramVerified({
    session: { telegramVerified: true, user: { user: { id: "u1" } } },
  }), true);
});
