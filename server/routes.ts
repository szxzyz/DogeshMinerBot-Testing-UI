import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage, ADSGRAM_AD_EARNING_DESCRIPTION } from "./storage";
import { WebSocketServer, WebSocket } from 'ws';
import { Address, Cell } from '@ton/core';
import { alias } from "drizzle-orm/pg-core";
import {
  insertEarningSchema,
  users,
  earnings,
  bonusSpins,
  userBoosters,
  userLevelRewards,
  userAchievements,
  userNotifications,
  userPlans,
  referrals,
  referralCommissions,
  withdrawals,
  userBalances,
  dailyTasks,
  promoCodes,
  promoCodeUsage,
  transactions,
  adminSettings,
  advertiserTasks,
  taskClicks,
  dailyMissions,
  starterTasks,
  starterTaskClaims,
  missionAdClaims,
  adSessions,
  adRewardCallbacks,
  adminRoles,
  ambassadorApplications,
  ambassadors,
  ambassadorEarnings,
  banLogs,
  promotions,
  promotionClaims,
  taskStatuses,
  dailyTaskCompletions,
  taskCompletions,
  insertPromotionSchema,
  type TaskStatus,
} from "../shared/schema";
import { db } from "./db";
import { eq, sql, desc, and, gte, inArray, lt, asc } from "drizzle-orm";
import crypto from "crypto";
import { sendTelegramMessage, sendUserTelegramNotification, getWebappUrl, getBotUsername, sendWelcomeMessage, handleTelegramMessage, setupTelegramWebhook, verifyChannelMembership, checkBotCanPostToChannel, sendSharePhotoToChat, withdrawalAdminMessages, sendWithdrawalRequestToAdmins } from "./telegram";
import {
  authenticateTelegram,
  requireAuth,
  requireRecentTelegramAuth,
  establishAuthenticatedSession,
  verifyTelegramWebAppData,
  getSessionSecret,
} from "./auth";
import { validateDeviceAndDetectDuplicate } from "./deviceTracking";
import {
  requireVerifiedSession,
  requirePrimaryAccount,
  requireStrictAuth,
  securityLog,
  authRateLimit,
  adWatchRateLimit,
  withdrawRateLimit,
  walletMutationRateLimit,
  taskRateLimit,
  adminAuthFailureRateLimit,
  promoRedeemRateLimit,
  referralSearchRateLimit,
  webhookSetupRateLimit,
  internalApiRateLimit,
  depositVerifyRateLimit,
} from "./securityMiddleware";
import {
  isAllowedWebhookUrl,
  isSensitiveAdminAction,
  requiredAdminPermission,
  sanitizeTaskUrl,
  sanitizeExternalUrl,
  isTelegramLink,
  verifyTelegramWebhookSecret,
  verifyWsToken,
  createWsToken,
  timingSafeEqualString,
} from "./securityUtils";
import {
  DEPOSIT_INTENT_TTL_MS,
  TON_DEPOSIT_WALLET as DEPOSIT_WALLET,
  depositMemo,
  fetchDepositTransactions,
  matchDepositTransaction,
} from "./tonDepositUtils";
import { isAuthenticated } from "./replitAuth";
import { computeRiskScore, analyzeAdBehavior, checkRateLimit, checkKnownBotSignature } from "./fraudDetection";
import { config, getChannelConfig, getAppConfig } from "./config";
import { createBackup, listBackups, deleteBackup, restoreBackup, getBackupPath } from "./backup";
import { getResetPeriodKey, getPeriodStart, getNextResetTime } from "./resetPeriod";
import { accruedDogs, hourlyDogs, sessionDogs, round8, withdrawalQuote, DOGS_MIN_WITHDRAWAL, DOGS_MAX_WITHDRAWAL, DOGS_WITHDRAWAL_FEE_PERCENT, DOGS_CHANNEL_BOT_TASK_REWARD, MINING_SESSION_SECONDS, MINING_DAILY_BONUS_GH, MINING_BONUS_COOLDOWN_SECONDS } from "../shared/miningCalc";
import { registerMiniGameRoutes } from "./miniGameRoutes";
import { getMembershipSnapshot, invalidateMembershipSettingCache, resolveTelegramUserId } from './membership';

// Telegram retries a webhook when the handler takes too long. Database-backed
// commands can legitimately take longer than Telegram's webhook timeout, so
// acknowledge first and process in the background. This short cache prevents
// the same update from being processed twice after a retry/reconnect.
const telegramUpdateCache = new Map<number, number>();

function getTodayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

const IST_OFFSET_MS = 330 * 60 * 1000;
function getIstDayKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getIstWeekBounds(reference = new Date()) {
  const local = new Date(reference.getTime() + IST_OFFSET_MS);
  const dayOfWeek = local.getUTCDay();
  local.setUTCDate(local.getUTCDate() - ((dayOfWeek + 6) % 7));
  local.setUTCHours(0, 0, 0, 0);
  const startAt = new Date(local.getTime() - IST_OFFSET_MS);
  const endAt = new Date(startAt.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { startAt, endAt, startDay: getIstDayKey(startAt), endDay: getIstDayKey(endAt) };
}


// ── Avatar proxy in-memory cache ─────────────────────────────────────────────
// Each un-cached request hits Telegram API twice (getChat → getFile → download).
// AdsGram ads must background the Mini App for at least this long to count as
// genuinely watched (anti-fake-completion guard).
const ADSGRAM_MIN_BACKGROUND_MS = 1_000;

// Live WebSocket connections per session, used by sendRealtimeUpdate and the
// /ws upgrade handler.
const connectedUsers = new Map<string, { socket: WebSocket; userId: string }>();

// Cache the image bytes server-side for 1 hour so every subsequent request for
// the same channel avatar is served instantly without touching Telegram at all.
const _avatarCache = new Map<string, { buf: Buffer; contentType: string; at: number }>();
const AVATAR_TTL = 60 * 60 * 1000; // 1 hour

// Negative cache: a username with no photo, or a failed Telegram lookup,
// would otherwise be re-fetched (with no timeout) on every single page load —
// this was the main cause of the Missions page feeling slow. Short TTL so a
// photo added later still appears reasonably promptly.
const _avatarNegativeCache = new Map<string, { at: number }>();
const AVATAR_NEGATIVE_TTL = 5 * 60 * 1000; // 5 minutes

// In-flight request map: coalesces concurrent lookups for the same username
// (e.g. several tasks pointing at the same channel rendered on the page at
// once) into a single Telegram round-trip instead of one per task.
const _avatarInFlight = new Map<string, Promise<{ buf: Buffer; contentType: string } | null>>();

const AVATAR_TG_TIMEOUT = 6_000; // 6s per external call — fail fast instead of hanging the request.

// ── Path 1: official Bot API (getChat → getFile → download) ─────────────────
// Works for public CHANNELS and GROUPS/SUPERGROUPS, whose photo the Bot API
// exposes directly. It does NOT work for BOTS: the Bot API's getChat only
// resolves chats the bot itself is part of (or public channels/supergroups),
// and returns "Bad Request: chat not found" for an arbitrary *other* bot's
// username — there is no Bot API method for one bot to read another bot's
// profile. That gap is the reason bot avatars were never loading.
async function fetchAvatarViaBotApi(username: string, botToken: string): Promise<{ buf: Buffer; contentType: string } | null> {
  const chatRes = await fetch(
    `https://api.telegram.org/bot${botToken}/getChat?chat_id=${encodeURIComponent('@' + username)}`,
    { signal: AbortSignal.timeout(AVATAR_TG_TIMEOUT) }
  );
  const chatData = await chatRes.json();
  if (!chatData.ok) {
    console.warn(`⚠️ [avatar] getChat failed for @${username}: ${chatData?.description || chatRes.status}`);
    return null;
  }
  const fileId = chatData?.result?.photo?.small_file_id;
  if (!fileId) {
    console.warn(`⚠️ [avatar] @${username} has no chat photo set via Bot API`);
    return null;
  }

  const fileRes = await fetch(
    `https://api.telegram.org/bot${botToken}/getFile?file_id=${fileId}`,
    { signal: AbortSignal.timeout(AVATAR_TG_TIMEOUT) }
  );
  const fileData = await fileRes.json();
  const filePath = fileData?.result?.file_path;
  if (!fileData.ok || !filePath) {
    console.warn(`⚠️ [avatar] getFile failed for @${username}: ${fileData?.description || fileRes.status}`);
    return null;
  }

  const imgRes = await fetch(
    `https://api.telegram.org/file/bot${botToken}/${filePath}`,
    { signal: AbortSignal.timeout(AVATAR_TG_TIMEOUT) }
  );
  if (!imgRes.ok || !imgRes.body) {
    console.warn(`⚠️ [avatar] file download failed for @${username}: HTTP ${imgRes.status}`);
    return null;
  }

  const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
  const buf = Buffer.from(await imgRes.arrayBuffer());
  return { buf, contentType };
}

// ── Path 2: public t.me preview page (og:image) ──────────────────────────────
// Telegram renders a public, unauthenticated preview page at t.me/<username>
// for every CHANNEL, GROUP *and* BOT, and stamps the entity's real profile
// photo into the <meta property="og:image"> tag when one is set. This works
// uniformly across all three entity types (including bots, where Path 1 is
// impossible), so it's used as the fallback whenever the Bot API can't help.
async function fetchAvatarViaOgImage(username: string): Promise<{ buf: Buffer; contentType: string } | null> {
  const pageRes = await fetch(`https://t.me/${encodeURIComponent(username)}`, {
    signal: AbortSignal.timeout(AVATAR_TG_TIMEOUT),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TelegramBot-AvatarFetch/1.0)' },
  });
  if (!pageRes.ok) {
    console.warn(`⚠️ [avatar] t.me preview page failed for @${username}: HTTP ${pageRes.status}`);
    return null;
  }
  const html = await pageRes.text();
  const match = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i);
  const imageUrl = match?.[1];
  // Telegram omits the og:image tag entirely when the entity has no photo, so
  // a missing match means "genuinely no avatar" rather than a fetch failure.
  if (!imageUrl) {
    console.warn(`⚠️ [avatar] @${username} has no og:image on its t.me preview page`);
    return null;
  }

  const imgRes = await fetch(imageUrl, { signal: AbortSignal.timeout(AVATAR_TG_TIMEOUT) });
  if (!imgRes.ok || !imgRes.body) {
    console.warn(`⚠️ [avatar] og:image download failed for @${username}: HTTP ${imgRes.status}`);
    return null;
  }
  const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
  const buf = Buffer.from(await imgRes.arrayBuffer());
  return { buf, contentType };
}

// ── Bot username cache ────────────────────────────────────────────────────────
// getBotUsername() makes a live Telegram Bot API call. Cache it for 5 minutes
// so the /api/auth/user endpoint (called every 30 s by every active user)
// doesn't hammer the Telegram API.
let _cachedBotUsername: string | null = null;
let _botUsernameFetchedAt = 0;
async function getCachedBotUsername(): Promise<string> {
  const now = Date.now();
  if (_cachedBotUsername !== null && now - _botUsernameFetchedAt < 5 * 60 * 1000) {
    return _cachedBotUsername;
  }
  try {
    const { getBotUsername } = await import('./telegram');
    const username = await getBotUsername();
    _cachedBotUsername = username || '';
    _botUsernameFetchedAt = now;
    return _cachedBotUsername;
  } catch {
    return _cachedBotUsername ?? '';
  }
}

type LiveTelegramPrivateProfile = { first_name?: string; last_name?: string; username?: string; bio?: string };

async function getLiveTelegramPrivateProfile(telegramId: string): Promise<LiveTelegramPrivateProfile> {
  const botToken = config.bot.token || process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) throw new Error('Telegram bot token is not configured');
  const response = await fetch(`https://api.telegram.org/bot${botToken}/getChat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: telegramId }),
    signal: AbortSignal.timeout(8_000),
  });
  const payload = await response.json() as { ok?: boolean; result?: LiveTelegramPrivateProfile; description?: string };
  if (!response.ok || !payload.ok || !payload.result) {
    throw new Error(payload.description || `Telegram getChat failed with HTTP ${response.status}`);
  }
  return payload.result;
}

type DailyCheckinNameTagResult =
  | { ok: true }
  | { ok: false; status: 403 | 503; error: string; requiresNameTag: boolean };

async function verifyDailyCheckinNameTag(userId: string): Promise<DailyCheckinNameTagResult> {
  const [profile] = await db.select({ telegramId: users.telegram_id })
    .from(users).where(eq(users.id, userId)).limit(1);
  if (!profile?.telegramId) {
    return { ok: false, status: 503, error: 'Telegram profile verification is unavailable. Please try again.', requiresNameTag: false };
  }

  let liveProfile: LiveTelegramPrivateProfile;
  try {
    liveProfile = await getLiveTelegramPrivateProfile(String(profile.telegramId));
  } catch (error) {
    console.warn('Live Telegram name check failed during daily check-in:', error);
    return { ok: false, status: 503, error: 'Telegram could not return your live profile. Open the SwagBux bot chat once, then tap Check again.', requiresNameTag: false };
  }

  const firstName = liveProfile.first_name || '';
  const lastName = liveProfile.last_name || '';
  const displayName = `${firstName} ${lastName}`;
  await db.update(users).set({ firstName, lastName, updatedAt: new Date() }).where(eq(users.id, userId));
  const botUsername = (await getBotUsername()).replace(/^@/, '').trim();
  if (!botUsername) {
    return { ok: false, status: 503, error: 'The SwagBux bot username is unavailable. Please try again later.', requiresNameTag: false };
  }
  if (!displayName.toLowerCase().includes(`@${botUsername.toLowerCase()}`)) {
    return { ok: false, status: 403, error: `Add @${botUsername} to your Telegram first or last name, then tap Check again.`, requiresNameTag: true };
  }
  return { ok: true };
}

// ── Anti-Fake Ad Session Store ────────────────────────────────────────────────
// Session pending/used state now lives in the `ad_sessions` DB table (see
// shared/schema.ts) instead of an in-memory Map — this is required for the
// background/resume verification and duplicate-reward protection to work
// correctly in production, where the server may run as multiple instances
// or get restarted (e.g. deploys, PM2 respawns). An in-memory Map would lose
// all pending/used session state on every restart, silently reopening the
// replay window and rejecting in-flight ad sessions.
// Cooldown and abuse-score are still in-memory: losing them on a restart
// only means a brief window with weaker rate-limiting, not a reward/security
// bypass, so the added complexity of persisting them isn't worth it here.
const adUserCooldowns   = new Map<string, number>();  // userId     → lastRewardAt (ms)
const AD_REWARD_COOLDOWN_MS = 15_000;  // 15 s minimum between rewards (was 5 s — increased to prevent rapid replay)
// How long a pending ad_sessions row is honored before it's considered stale/abandoned.
const AD_SESSION_MAX_AGE_MS = 15 * 60_000; // 15 minutes
// The SDK completion request and a provider postback are independent HTTP
// requests. Give the postback a short chance to arrive before returning
// `pending`; the existing client does not retry a pending claim.
// Keep each claim attempt short because the client may retry a pending claim.
// The combined client/server flow is bounded instead of multiplying into a
// minute-long loading state when Monetag never delivers a postback.
const PROVIDER_CALLBACK_WAIT_MS = 3_000;
const PROVIDER_CALLBACK_POLL_MS = 250;
// No hard cap on per-ad reward — the admin-configured value is always used as-is.

// AdsGram reward placements use their configured server callback. The promo
// placement is an interstitial and is confirmed through the authenticated SDK
// completion route; Monetag uses its client completion flow.
function hasTrustedRewardCallback(provider: string): boolean {
  if (provider === 'adsgram') return Boolean(process.env.ADSGRAM_REWARD_SECRET?.trim());
  if (provider === 'monetag') return true;
  // GigaPub/TowerAds expose completion through their SDK callbacks rather
  // than the Monetag/AdsGram S2S postback contract. Their availability is
  // therefore gated by the provider credential/configuration instead of being
  // hard-disabled for every deployment.
  if (provider === 'gigapub') return Boolean(config.ads.gigapubScriptId);
  if (provider === 'uslads') return Boolean(config.ads.uslAdsApiKey);
  return false;
}

function matchesCallbackSecret(candidate: unknown, configured: string | undefined): boolean {
  if (typeof candidate !== 'string' || !configured) return false;
  const expected = configured.trim();
  const received = candidate.trim();
  if (!expected || !received || Buffer.byteLength(expected) !== Buffer.byteLength(received)) return false;
  return crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected));
}

async function waitForProviderCallback(provider: string, sessionId: string): Promise<boolean> {
  if (provider === 'monetag') return true;
  const deadline = Date.now() + PROVIDER_CALLBACK_WAIT_MS;
  do {
    const [callback] = await db.select({ id: adRewardCallbacks.id })
      .from(adRewardCallbacks)
      .where(and(
        eq(adRewardCallbacks.provider, provider),
        eq(adRewardCallbacks.sessionId, sessionId),
      ))
      .limit(1);
    if (callback) return true;
    if (Date.now() >= deadline) break;
    await new Promise((resolve) => setTimeout(resolve, PROVIDER_CALLBACK_POLL_MS));
  } while (true);
  return false;
}

// Prune stale cooldown entries every 15 minutes to prevent unbounded memory growth.
setInterval(() => {
  const cutoff1h  = Date.now() - 60 * 60 * 1000;
  // Remove cooldown entries older than 1 hour (user hasn't watched an ad in a while)
  for (const [uid, ts] of adUserCooldowns) if (ts < cutoff1h) adUserCooldowns.delete(uid);
}, 15 * 60 * 1000);
// ─────────────────────────────────────────────────────────────────────────────

// Helper function to send real-time updates to a user
function sendRealtimeUpdate(userId: string, update: any) {
  let messagesSent = 0;

  // Find ALL sessions for this user and send to each one
  for (const [connectionKey, connection] of connectedUsers.entries()) {
    if (connection.userId === userId && connection.socket.readyState === WebSocket.OPEN) {
      try {
        connection.socket.send(JSON.stringify(update));
        messagesSent++;
      } catch (error) {
        console.error(`❌ Failed to send update to user ${userId}:`, error);
        // Remove dead connection
        connectedUsers.delete(connectionKey);
      }
    }
  }

  console.log(`📊 Sent real-time update to ${messagesSent} sessions for user ${userId}`);
  return messagesSent > 0;
}

// Broadcast update to all connected users
function broadcastUpdate(update: any) {
  let messagesSent = 0;
  connectedUsers.forEach((connection, sessionId) => {
    if (connection.socket.readyState === WebSocket.OPEN) {
      try {
        connection.socket.send(JSON.stringify(update));
        messagesSent++;
      } catch (error) {
        console.error(`❌ Failed to broadcast to session ${sessionId}:`, error);
        connectedUsers.delete(sessionId);
      }
    }
  });
  console.log(`📡 Broadcast sent to ${messagesSent} connected sessions`);
  return messagesSent;
}


// Super admin check — TELEGRAM_ADMIN_ID or SUPER_ADMIN_ID env var (the one true master admin)
const isSuperAdmin = (telegramId: string): boolean => {
  const superAdminId = (process.env.TELEGRAM_ADMIN_ID || process.env.SUPER_ADMIN_ID || '').trim();
  if (!superAdminId) return false;
  return telegramId.toString() === superAdminId;
};

// Check if user is admin — super admin first, then sub-admins from TELEGRAM_ADMIN_IDS
const isAdmin = (telegramId: string): boolean => {
  // Super admin always has access
  if (isSuperAdmin(telegramId)) return true;
  // Sub-admins added by super admin (TELEGRAM_ADMIN_IDS is a separate pool)
  const subAdminIds = (process.env.TELEGRAM_ADMIN_IDS || '').trim();
  if (!subAdminIds) {
    if (!process.env.TELEGRAM_ADMIN_ID && !process.env.SUPER_ADMIN_ID) {
      console.warn('⚠️ TELEGRAM_ADMIN_ID / SUPER_ADMIN_ID not set - admin access disabled');
    }
    return false;
  }
  const ids = subAdminIds.split(',').map(id => id.trim()).filter(Boolean);
  return ids.includes(telegramId.toString());
};

// ── Admin auth failure throttling (per IP) ──────────────────────────────────
const adminAuthFailures = new Map<string, { count: number; resetAt: number }>();
const ADMIN_AUTH_FAILURE_LIMIT = 10;
const ADMIN_AUTH_FAILURE_WINDOW_MS = 60_000;

function recordAdminAuthFailure(req: any): boolean {
  const key = String(req.ip || req.socket?.remoteAddress || 'unknown');
  const now = Date.now();
  const current = adminAuthFailures.get(key);
  if (!current || now >= current.resetAt) {
    adminAuthFailures.set(key, { count: 1, resetAt: now + ADMIN_AUTH_FAILURE_WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > ADMIN_AUTH_FAILURE_LIMIT;
}

function clearAdminAuthFailures(req: any): void {
  adminAuthFailures.delete(String(req.ip || req.socket?.remoteAddress || 'unknown'));
}

async function applyAdminAuthorization(req: any, res: any, userForSession: any, telegramUser: any, roleInfo: { role: string; permissions: string[]; name: string }): Promise<boolean> {
  const permission = requiredAdminPermission(req.method, req.path);
  const permissions = roleInfo.role === 'super_admin' ? ['*'] : roleInfo.permissions;
  if (!permissions.includes('*') && !permissions.includes(permission)) {
    console.warn(`🚫 [SECURITY] admin_permission_denied user=${telegramUser?.id} role=${roleInfo.role} need=${permission} ${req.method} ${req.path}`);
    res.status(403).json({
      success: false,
      message: `Permission denied: ${permission} required`,
      errorType: 'admin_permission_denied',
      requiredPermission: permission,
    });
    return false;
  }

  if (isSensitiveAdminAction(req.method, req.path)) {
    const sessionFresh = req.session?.telegramVerified === true &&
      Date.now() - Number(req.session?.telegramVerifiedAt || 0) <= 24 * 60 * 60 * 1000;
    const requestFresh = Number(req.telegramAuthFreshAt || 0) > 0 &&
      Date.now() - Number(req.telegramAuthFreshAt) <= 24 * 60 * 60 * 1000;
    if (!sessionFresh && !requestFresh) {
      res.status(403).json({
        success: false,
        message: 'This action requires a recent Telegram verification. Reopen the app and try again.',
        errorType: 'step_up_required',
        error_code: 'STEP_UP_REQUIRED',
      });
      return false;
    }
  }

  req.adminRole = roleInfo.role;
  req.adminPermissions = roleInfo.permissions;
  req.user = { ...(userForSession ? { user: userForSession } : {}), telegramUser };
  return true;
}

// Admin authentication middleware. Only two identity sources are accepted:
//   1. an existing server session whose DB user is an admin, or
//   2. signed Telegram initData (HMAC) with a fresh auth_date.
// The previous unsigned `user={"id":...}` fallthrough is deliberately gone.
const authenticateAdmin = async (req: any, res: any, next: any) => {
  try {
    const telegramData = typeof req.headers['x-telegram-data'] === 'string'
      ? req.headers['x-telegram-data']
      : (typeof req.query?.tgData === 'string' ? req.query.tgData : '');
    const botToken = process.env.TELEGRAM_BOT_TOKEN;

    // ── 1. Signed Telegram initData ────────────────────────────────────────
    if (telegramData) {
      if (!botToken) {
        return res.status(503).json({ message: 'Admin authentication is not configured' });
      }
      const { isValid, user: verifiedUser, authDate } = verifyTelegramWebAppData(
        telegramData,
        botToken,
        { maxAgeSeconds: 24 * 60 * 60 },
      );
      if (isValid && verifiedUser?.id !== undefined && verifiedUser?.id !== null) {
        const tid = verifiedUser.id.toString();
        const adminOk = isAdmin(tid) || await isAdminAsync(tid);
        if (!adminOk) {
          console.warn(`❌ Verified user ${tid} is not admin`);
          return res.status(403).json({ message: 'Admin access required' });
        }
        const roleInfo = await getAdminRole(tid);
        if (!roleInfo) return res.status(403).json({ message: 'Admin access required' });

        let dbUser = await storage.getUserByTelegramId(tid);
        if (dbUser?.banned) {
          return res.status(403).json({ message: 'Account is banned' });
        }
        const telegramUser = {
          ...verifiedUser,
          id: Number.isSafeInteger(Number(verifiedUser.id)) ? Number(verifiedUser.id) : verifiedUser.id,
        };
        const context = { user: dbUser, telegramUser };
        await establishAuthenticatedSession(req, context, authDate);
        req.telegramAuthFreshAt = Date.now();
        clearAdminAuthFailures(req);

        if (!await applyAdminAuthorization(req, res, dbUser, telegramUser, roleInfo)) return;
        console.log(`✅ Admin authenticated via signed Telegram initData: ${tid}`);
        return next();
      }
      console.warn('⚠️ Admin Telegram signature verification failed');
    }

    // ── 2. Existing server session ─────────────────────────────────────────
    const sessionUserId = req.session?.user?.user?.id || req.user?.user?.id;
    if (sessionUserId) {
      const sessionUser = await storage.getUser(sessionUserId);
      if (sessionUser?.telegram_id && !sessionUser.banned) {
        const tid = sessionUser.telegram_id.toString();
        const adminOk = isAdmin(tid) || await isAdminAsync(tid);
        if (adminOk) {
          const roleInfo = await getAdminRole(tid);
          if (roleInfo) {
            clearAdminAuthFailures(req);
            if (!await applyAdminAuthorization(req, res, sessionUser, {
              id: Number.isSafeInteger(Number(tid)) ? Number(tid) : tid,
              username: sessionUser.username || '',
              first_name: (sessionUser as any).firstName || (sessionUser as any).first_name || '',
            }, roleInfo)) return;
            console.log(`✅ Admin authenticated via session (telegram_id: ${tid})`);
            return next();
          }
        }
      }
    }

    // ── 3. Development mode shortcut (no bot token only) ───────────────────
    if (process.env.NODE_ENV === 'development' && !process.env.TELEGRAM_BOT_TOKEN && process.env.DEV_ADMIN_ID) {
      const devAdminId = process.env.DEV_ADMIN_ID.trim();
      const dbUser = await storage.getUserByTelegramId(devAdminId);
      const roleInfo = await getAdminRole(devAdminId) || { role: 'super_admin', permissions: ALL_PERMISSIONS, name: 'Dev Admin' };
      console.log('🔧 Dev mode (no bot token): granting admin access');
      req.telegramAuthFreshAt = Date.now();
      if (!await applyAdminAuthorization(req, res, dbUser, { id: devAdminId, username: 'testuser', first_name: 'Test', last_name: 'Admin' }, roleInfo)) return;
      return next();
    }

    const throttled = recordAdminAuthFailure(req);
    if (throttled) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ message: 'Too many failed admin authentication attempts. Try again later.' });
    }
    console.log('❌ Admin auth failed: no valid session or signed Telegram data');
    return res.status(401).json({ message: 'Admin access denied — valid Telegram authentication required' });

  } catch (error) {
    console.error('Admin auth error:', error);
    return res.status(401).json({ message: 'Authentication failed' });
  }
};

// Authentication middleware has been moved to server/auth.ts for better organization

// All permissions available in the system
const ALL_PERMISSIONS = [
  'view_stats',
  'manage_users',
  'manage_withdrawals',
  'manage_tasks',
  'manage_settings',
  'manage_promos',
  'manage_admins',
  'manage_bans',
];

const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  super_admin: ALL_PERMISSIONS,
  finance: ['view_stats', 'manage_withdrawals'],
  moderator: ['view_stats', 'manage_users', 'manage_bans'],
  content: ['view_stats', 'manage_tasks'],
};

// Get the role + permissions for an admin telegram ID
// TELEGRAM_ADMIN_ID / SUPER_ADMIN_ID always gets super_admin with ALL permissions
// TELEGRAM_ADMIN_IDS sub-admins get their DB-assigned role (or moderator by default)
// Check admin status including DB-added admins (async version used in API routes)
async function isAdminAsync(telegramId: string): Promise<boolean> {
  if (!telegramId) return false;
  if (isAdmin(telegramId)) return true;
  // Check DB-added admins
  try {
    const [record] = await db.select().from(adminRoles).where(eq(adminRoles.telegramId, telegramId)).limit(1);
    return !!record;
  } catch { return false; }
}

async function getAdminRole(telegramId: string): Promise<{ role: string; permissions: string[]; name: string } | null> {
  if (!telegramId) return null;

  // Super admin always gets full super_admin role regardless of DB
  if (isSuperAdmin(telegramId)) {
    try {
      const [record] = await db.select().from(adminRoles).where(eq(adminRoles.telegramId, telegramId)).limit(1);
      return { role: 'super_admin', permissions: ALL_PERMISSIONS, name: record?.name || 'Super Admin' };
    } catch { /* ignore */ }
    return { role: 'super_admin', permissions: ALL_PERMISSIONS, name: 'Super Admin' };
  }

  // Always check DB for assigned role/permissions (covers both env sub-admins and DB-added admins)
  try {
    const [record] = await db.select().from(adminRoles).where(eq(adminRoles.telegramId, telegramId)).limit(1);
    if (record) {
      let perms: string[] = [];
      try { perms = JSON.parse(record.permissions || '[]'); } catch { perms = ROLE_DEFAULT_PERMISSIONS[record.role] || []; }
      return { role: record.role, permissions: perms, name: record.name || 'Admin' };
    }
  } catch { /* no DB record */ }

  // Env-listed sub-admin with no DB record — default to moderator
  if (isAdmin(telegramId)) {
    return { role: 'moderator', permissions: ROLE_DEFAULT_PERMISSIONS['moderator'] || [], name: 'Admin' };
  }

  return null;
}

// Returns deduplicated Telegram IDs of all admins (super admin + env sub-admins + DB-added admins)
async function getAllAdminTelegramIds(): Promise<string[]> {
  const ids = new Set<string>();
  const superAdminId = (process.env.TELEGRAM_ADMIN_ID || process.env.SUPER_ADMIN_ID || '').trim();
  if (superAdminId) ids.add(superAdminId);
  const envSubAdmins = (process.env.TELEGRAM_ADMIN_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  envSubAdmins.forEach(id => ids.add(id));
  try {
    const dbRecords = await db.select({ telegramId: adminRoles.telegramId }).from(adminRoles);
    dbRecords.forEach(r => { if (r.telegramId) ids.add(r.telegramId); });
  } catch { /* DB unavailable — fall back to env-only */ }
  return Array.from(ids);
}

export async function registerRoutes(app: Express): Promise<Server> {
  console.log('🔧 Registering API routes...');

  // Create HTTP server first
  const httpServer = createServer(app);

  // Set up WebSocket server for real-time updates
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Helper function to broadcast to all connected clients
  const broadcastToAll = (message: object) => {
    const messageStr = JSON.stringify(message);
    wss.clients.forEach((client: WebSocket) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(messageStr);
      }
    });
  };

  wss.on('connection', (ws: WebSocket, req) => {
    console.log('🔌 New WebSocket connection established');
    let sessionId: string | null = null;

    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message.toString());

        // Handle different message types
        if (data.type === 'auth') {
          if (!data.sessionToken) {
            console.log('❌ Missing sessionToken in auth message');
            ws.send(JSON.stringify({
              type: 'auth_error',
              message: 'Missing sessionToken. Expected format: {"type": "auth", "sessionToken": "<token>"}'
            }));
            return;
          }

          // Verify session token securely
          try {
            // In development mode ONLY, allow test user authentication
            if (process.env.NODE_ENV === 'development' && data.sessionToken === 'test-session') {
              const testUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
              sessionId = `session_${Date.now()}_${Math.random()}`;
              connectedUsers.set(sessionId, { socket: ws, userId: testUserId });
              console.log(`👤 Test user connected via WebSocket: ${testUserId}`);

              ws.send(JSON.stringify({
                type: 'connected',
                message: 'Real-time updates enabled! 🚀'
              }));
              return;
            }

            // Production mode: short-lived, HMAC-signed WebSocket token.
            const { isValid, userId } = verifyWsToken(data.sessionToken, getSessionSecret());

            if (!isValid || !userId) {
              console.log('❌ WebSocket authentication failed: invalid or expired token');
              ws.send(JSON.stringify({
                type: 'auth_error',
                message: 'Invalid or expired session. Please refresh the page and try again.'
              }));
              return;
            }

            // Session verified successfully - establish WebSocket connection
            sessionId = `session_${Date.now()}_${Math.random()}`;
            connectedUsers.set(sessionId, { socket: ws, userId });
            console.log(`👤 User ${userId} connected via WebSocket (verified session)`);

            ws.send(JSON.stringify({
              type: 'connected',
              message: 'Real-time updates enabled! 🚀',
              userId: userId
            }));
          } catch (authError) {
            console.error('❌ WebSocket auth error:', authError);
            ws.send(JSON.stringify({
              type: 'auth_error',
              message: 'Authentication failed'
            }));
          }
        } else if (data.type === 'ping') {
          // Handle ping messages
          ws.send(JSON.stringify({ type: 'pong' }));
        } else {
          // Handle invalid message types
          console.log(`❌ Invalid WebSocket message type: ${data.type || 'undefined'}`);
          ws.send(JSON.stringify({
            type: 'error',
            message: `Invalid message type. Expected "auth" but received "${data.type || 'undefined'}". Format: {"type": "auth", "sessionToken": "<token>"}`
          }));
        }
      } catch (error) {
        console.error('❌ WebSocket message parsing error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Invalid JSON format. Expected: {"type": "auth", "sessionToken": "<token>"}'
        }));
      }
    });

    ws.on('close', () => {
      // Remove session from connected list
      if (sessionId) {
        const connection = connectedUsers.get(sessionId);
        if (connection) {
          connectedUsers.delete(sessionId);
          console.log(`👋 User ${connection.userId} disconnected from WebSocket`);
        }
      }
    });

    ws.on('error', (error) => {
      console.error('❌ WebSocket error:', error);
    });
  });

  // Simple test route to verify routing works
  app.get('/api/test', (req: any, res) => {
    console.log('✅ Test route called!');
    res.json({ status: 'API routes working!', timestamp: new Date().toISOString() });
  });

  // Production health check endpoint - checks database connectivity and user count
  app.get('/api/health', async (_req: any, res) => {
    try {
      await db.select({ one: sql<number>`1` }).from(users).limit(1);
      // Keep the public health response free of user counts, env flags and
      // internal error text; those aid reconnaissance.
      res.json({ status: 'healthy', timestamp: new Date().toISOString() });
    } catch (error) {
      console.error('❌ Health check failed:', error);
      res.status(503).json({ status: 'unhealthy', timestamp: new Date().toISOString() });
    }
  });


  // ── Cloudflare Turnstile app-level gate ─────────────────────────────────────
  // The client gate calls these endpoints and blocks app rendering until the
  // challenge is verified. The secret remains server-only. Action-level checks
  // below intentionally remain pass-through to avoid the historic withdrawal
  // 403/rate-limit loop when Telegram WebViews fail to complete a challenge.
  const turnstileSessionTtlMs = 24 * 60 * 60 * 1000;
  const turnstileIsConfigured = () => Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
  const turnstileIsEnabled = async () => {
    try {
      const [setting] = await db.select().from(adminSettings)
        .where(eq(adminSettings.settingKey, 'turnstile_enabled')).limit(1);
      return setting?.settingValue !== 'false';
    } catch (error) {
      console.warn('[Turnstile] Could not read the admin toggle; keeping verification enabled:', error);
      return true;
    }
  };

  app.get('/api/turnstile/status', async (req: any, res) => {
    const enabled = await turnstileIsEnabled();
    const verifiedAt = Number(req.session?.turnstileVerifiedAt ?? 0);
    const verified = !enabled || (turnstileIsConfigured() && req.session?.turnstileVerified === true &&
      verifiedAt > 0 && Date.now() - verifiedAt < turnstileSessionTtlMs);
    res.set('Cache-Control', 'no-store');
    res.json({ verified, configured: turnstileIsConfigured(), enabled });
  });

  app.post('/api/turnstile/invalidate', authRateLimit, async (req: any, res) => {
    if (!await turnstileIsEnabled()) return res.json({ success: true, disabled: true });
    if (!req.session) return res.status(500).json({ success: false });
    delete req.session.turnstileVerified;
    delete req.session.turnstileVerifiedAt;
    req.session.save((error: Error | null) => {
      if (error) return res.status(503).json({ success: false });
      res.json({ success: true });
    });
  });

  app.post('/api/turnstile/verify', authRateLimit, async (req: any, res) => {
    if (!await turnstileIsEnabled()) return res.json({ success: true, disabled: true });
    const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
    if (!secret) {
      return res.status(503).json({ success: false, retryable: true, message: 'Verification service is not configured.' });
    }
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!token || token.length > 4096) {
      return res.status(400).json({ success: false, message: 'A valid challenge response is required.' });
    }

    const suppliedIdempotencyKey = req.body?.idempotencyKey;
    const idempotencyKey = typeof suppliedIdempotencyKey === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedIdempotencyKey)
      ? suppliedIdempotencyKey
      : crypto.randomUUID();

    try {
      const form = new URLSearchParams({
        secret,
        response: token,
        idempotency_key: idempotencyKey,
      });
      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form,
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        console.warn(`[Turnstile] Siteverify returned HTTP ${response.status}`);
        return res.status(503).json({ success: false, retryable: true, message: 'Verification service is temporarily unavailable.' });
      }

      const result = await response.json() as { success?: boolean; 'error-codes'?: unknown };
      if (result.success !== true) {
        const codes = Array.isArray(result['error-codes']) ? result['error-codes'] : [];
        const serviceError = codes.some((code) => ['internal-error', 'missing-input-secret', 'invalid-input-secret', 'bad-request'].includes(String(code)));
        return res.status(serviceError ? 503 : 400).json({
          success: false,
          ...(serviceError ? { retryable: true } : {}),
          message: serviceError ? 'Verification service is temporarily unavailable.' : 'Verification failed. Please try again.',
        });
      }

      req.session.turnstileVerified = true;
      req.session.turnstileVerifiedAt = Date.now();
      req.session.save((error: Error | null) => {
        if (error) {
          console.error('[Turnstile] Could not persist verified session:', error.message);
          return res.status(503).json({ success: false, retryable: true, message: 'Could not save verification. Please retry.' });
        }
        res.json({ success: true });
      });
    } catch (error) {
      console.warn('[Turnstile] Siteverify request failed:', error instanceof Error ? error.message : 'unknown error');
      return res.status(503).json({ success: false, retryable: true, message: 'Verification service is temporarily unavailable.' });
    }
  });

  async function checkActionTurnstile(_req: any, _res: any, _action: string): Promise<boolean> {
    return true;
  }

  // Get channel configuration for frontend
  app.get('/api/config/channel', (req: any, res) => {
    res.json(getChannelConfig());
  });

  // Get full system configuration for the frontend. Keep this response
  // revalidated so Telegram WebViews do not keep an old/missing ad ID after a
  // deployment or environment update.
  app.get('/api/config/app', (req: any, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(getAppConfig());
  });

  // Public, read-only Telegram launch configuration for the Telegram-only
  // access screen. Contains no secrets: the bot username is resolved via the
  // Bot API getMe (cached) and the t.me launch URL is built only from the
  // configured short name. Invalid/incomplete configuration is reported
  // explicitly instead of returning a silently wrong URL.
  app.get('/api/config/telegram-launch', async (_req: any, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const botUsername = (await getCachedBotUsername()).replace(/^@/, '').trim();
      const rawShortName = String(config.bot.miniAppShortName || '').trim().replace(/^\/+|\/+$/g, '');
      const shortNameValid = /^[A-Za-z0-9_]{1,64}$/.test(rawShortName);
      const usernameValid = /^[A-Za-z][A-Za-z0-9_]{2,31}$/.test(botUsername);
      let miniAppUrl = '';
      if (usernameValid && shortNameValid) {
        const candidate = `https://t.me/${botUsername}/${rawShortName}`;
        try {
          const parsed = new URL(candidate);
          if (parsed.protocol === 'https:' && parsed.hostname === 't.me') miniAppUrl = candidate;
        } catch { /* invalid -> reported below */ }
      }
      if (!miniAppUrl) {
        const reason = !usernameValid ? 'bot_username_unavailable'
          : !shortNameValid ? 'mini_app_short_name_missing'
            : 'invalid_url';
        return res.json({
          success: true,
          configured: false,
          reason,
          botUsername: usernameValid ? botUsername : '',
          miniAppShortName: shortNameValid ? rawShortName : '',
          miniAppUrl: '',
          qrDestination: '',
        });
      }
      return res.json({
        success: true,
        configured: true,
        botUsername,
        miniAppShortName: rawShortName,
        miniAppUrl,
        qrDestination: miniAppUrl,
      });
    } catch (error) {
      console.error('Failed to resolve Telegram launch configuration:', error instanceof Error ? error.message : error);
      return res.status(503).json({ success: false, configured: false, reason: 'telegram_unavailable', miniAppUrl: '', qrDestination: '' });
    }
  });

  // Public Home-page statistics. This intentionally mirrors the admin KPI
  // definitions while keeping admin authentication and sensitive fields out
  // of the response.
  app.get('/api/public/statistics', async (_req: any, res) => {
    try {
      const adminPeriodStart = getAdminPeriodStart().toISOString();
      const results = await Promise.allSettled([
        db.select({ count: sql<number>`count(*)` }).from(users),
        db.select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), '0')` }).from(earnings).where(and(eq(earnings.currency, 'GRAM'), sql`CAST(${earnings.amount} AS NUMERIC) > 0`)),
        db.select({ total: sql<string>`COALESCE(SUM(${withdrawals.amount}), '0')` }).from(withdrawals).where(and(sql`${withdrawals.status} IN ('completed', 'success', 'paid', 'Approved')`, sql`UPPER(COALESCE(${withdrawals.payoutCurrency}, ${withdrawals.method}, '')) = 'GRAM'`)),
        db.select({ count: sql<number>`count(distinct ${earnings.userId})` }).from(earnings).where(sql`${earnings.createdAt} >= ${adminPeriodStart}::timestamptz`),
        db.select({ count: sql<number>`count(*)` }).from(advertiserTasks),
        db.select({ count: sql<number>`count(*)` }).from(transactions).where(eq(transactions.source, 'task_creation')),
        db.select({ count: sql<number>`count(*)` }).from(taskCompletions),
        db.select({ count: sql<number>`count(*)` }).from(dailyTaskCompletions).where(eq(dailyTaskCompletions.completed, true)),
        db.select({ count: sql<number>`count(*)` }).from(promotionClaims),
        db.select({ count: sql<number>`count(*)` }).from(earnings).where(inArray(earnings.source, [
          'task_completion', 'daily_task_completion', 'task_share', 'task_channel', 'task_community',
          'gigapub_short_link', 'mission_check_for_updates', 'mission_daily_checkin',
          'mission_share_referral', 'mission_share_story', 'mission_ad', 'mission_name_tag', 'mission_referral_bio',
        ])),
      ]);
      const resultAt = <T,>(index: number, fallback: T): T => results[index].status === 'fulfilled' ? results[index].value as T : fallback;
      const totalUsers = resultAt(0, [{ count: 0 }]);
      const totalEarned = resultAt(1, [{ total: '0' }]);
      const totalWithdrawn = resultAt(2, [{ total: '0' }]);
      const activeToday = resultAt(3, [{ count: 0 }]);
      const tasksCreated = resultAt(4, [{ count: 0 }]);
      const taskCreationHistory = resultAt(5, [{ count: 0 }]);
      const taskCompletionsCount = resultAt(6, [{ count: 0 }]);
      const dailyTaskCompletionsCount = resultAt(7, [{ count: 0 }]);
      const promotionClaimsCount = resultAt(8, [{ count: 0 }]);
      const taskEarningsCount = resultAt(9, [{ count: 0 }]);
      const completionRecords = Number(taskCompletionsCount[0]?.count || 0) + Number(dailyTaskCompletionsCount[0]?.count || 0) + Number(promotionClaimsCount[0]?.count || 0);
      res.set('Cache-Control', 'no-store');
      res.json({
        totalUsers: Number(totalUsers[0]?.count || 0),
        activeToday: Number(activeToday[0]?.count || 0),
        usdEarned: totalEarned[0]?.total || '0',
        totalWithdrawalUsd: totalWithdrawn[0]?.total || '0',
        taskCreated: Math.max(Number(tasksCreated[0]?.count || 0), Number(taskCreationHistory[0]?.count || 0)),
        // Earnings is the canonical all-user completion ledger. The table
        // counts remain as a compatibility fallback for older deployments.
        taskCompleted: Math.max(completionRecords, Number(taskEarningsCount[0]?.count || 0)),
      });
    } catch (error) {
      console.error('Error fetching public statistics:', error);
      res.status(500).json({ message: 'Failed to fetch statistics' });
    }
  });

  // App access no longer requires membership in configured Telegram channels/groups.
  app.get('/api/telegram/join-status', (_req: any, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ required: false, verified: true, resources: [] });
  });

  // Secure check-membership endpoint for initial app load
  // Simplified check-membership endpoint (only ban checks)
  app.get('/api/check-membership', async (req: any, res) => {
    try {
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) return res.json({ success: true, isVerified: true });

      const telegramData = req.headers['x-telegram-data'] || req.query.tgData;
      if (!telegramData) return res.json({ success: true, isVerified: true });

      const { verifyTelegramWebAppData } = await import('./auth');
      const { isValid, user: telegramUser } = verifyTelegramWebAppData(telegramData, botToken);
      if (!isValid || !telegramUser?.id) return res.json({ success: true, isVerified: true });

      const user = await storage.getUserByTelegramId(telegramUser.id.toString());
      if (user?.banned) {
        return res.json({ success: true, banned: true, reason: user.bannedReason, isVerified: true });
      }
      res.json({ success: true, isVerified: true });
    } catch (error) {
      res.json({ success: true, isVerified: true });
    }
  });

  // Mandatory membership: status (cached) and explicit re-check (live).
  // Both are exempt from the membership gate itself (see auth.ts).
  const membershipPayload = (snapshot: any) => ({
    success: true,
    required: snapshot.required,
    verification: snapshot.verification,
    retryAfterSeconds: snapshot.retryAfterSeconds,
    failure: snapshot.failure,
    channel: snapshot.channel,
    group: snapshot.group,
    completed: snapshot.channel.joined && snapshot.group.joined,
  });

  app.get('/api/membership/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = resolveTelegramUserId(req);
      const snapshot = await getMembershipSnapshot(String(userId || ''));
      res.set('Cache-Control', 'no-store');
      res.json(membershipPayload(snapshot));
    } catch (error) {
      console.error('Membership status error:', error);
      res.status(503).json({ success: false, errorType: 'membership_verification_unavailable', retry: true });
    }
  });

  app.post('/api/membership/check', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = resolveTelegramUserId(req);
      if (checkRateLimit(`membership:${userId || req.ip}`, 12)) {
        return res.status(429).json({ success: false, errorType: 'rate_limit', message: 'Too many checks. Please wait a minute.' });
      }
      const snapshot = await getMembershipSnapshot(userId, { force: true });
      res.set('Cache-Control', 'no-store');
      res.json(membershipPayload(snapshot));
    } catch (error) {
      console.error('Membership check error:', error);
      res.status(503).json({ success: false, errorType: 'membership_verification_unavailable', retry: true });
    }
  });

  // Legacy endpoint for compatibility - always returns verified
  app.post('/api/user/language', authenticateTelegram, async (req: any, res) => {
    try {
      const { language } = req.body;
      const validLanguages = ['en', 'ru'];
      if (!language || !validLanguages.includes(language)) {
        return res.status(400).json({ success: false, message: 'Invalid language' });
      }
      const telegramUser = req.telegramUser;
      if (telegramUser?.id) {
        const dbUser = await storage.getUserByTelegramId(telegramUser.id.toString());
        if (dbUser) {
          await storage.updateUserLanguage(dbUser.id, language);
        }
      }
      res.json({ success: true, language });
    } catch (error) {
      res.json({ success: true }); // Non-critical, don't fail
    }
  });


  // Debug route to check database columns
  app.get('/api/debug/db-schema', authenticateAdmin, async (req: any, res) => {
    try {
      const { pool } = await import('./db');

      // Check what columns exist in users table
      const result = await pool.query(`
        SELECT column_name, data_type
        FROM information_schema.columns
        WHERE table_name = 'users'
        ORDER BY ordinal_position;
      `);

      res.json({
        success: true,
        columns: result.rows,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('❌ Schema check failed:', error);
      res.status(500).json({
        success: false,
        error: (error as Error).message
      });
    }
  });

  // Removed deprecated manual database setup - use proper Drizzle migrations instead

  // Removed deprecated schema fix routes - use Drizzle migrations instead

  // Telegram Bot Webhook endpoint - MUST be first to avoid Vite catch-all interference
  app.post('/api/telegram/webhook', (req: any, res) => {
    // Telegram echoes the secret_token configured by setWebhook. Without a
    // valid secret, anyone could forge bot commands (including admin ones).
    const receivedSecret = req.get('x-telegram-bot-api-secret-token');
    if (!verifyTelegramWebhookSecret(receivedSecret, getSessionSecret())) {
      console.warn('🚫 Rejected Telegram webhook with missing/invalid secret token');
      return res.status(401).json({ ok: false });
    }

    const update = req.body;
    const updateId = Number(update?.update_id);
    const now = Date.now();

    // Keep the cache bounded and only retain IDs for one hour.
    for (const [id, seenAt] of telegramUpdateCache) {
      if (now - seenAt > 60 * 60 * 1000) telegramUpdateCache.delete(id);
    }

    if (Number.isSafeInteger(updateId) && telegramUpdateCache.has(updateId)) {
      res.status(200).json({ ok: true, duplicate: true });
      return;
    }
    if (Number.isSafeInteger(updateId)) telegramUpdateCache.set(updateId, now);

    // Telegram only needs a fast 2xx response. Do not hold the webhook open
    // while DB queries, Telegram API calls, or admin broadcasts run.
    res.status(200).json({ ok: true });

    void (async () => {
      try {
        // Never log full update payloads: they can contain WebApp initData,
        // phone numbers, and admin command arguments.
        console.log(`📨 Received Telegram update id=${Number.isSafeInteger(updateId) ? updateId : 'unknown'} kind=${update?.callback_query ? 'callback' : update?.message ? 'message' : 'other'}`);
        const handled = await handleTelegramMessage(update);
        console.log('✅ Message handled:', handled ? 'yes' : 'no');
      } catch (error) {
        console.error('❌ Telegram webhook background error:', error);
      }
    })();
  });

  // New Telegram WebApp authentication route
  app.post('/api/auth/telegram', authRateLimit, async (req: any, res) => {
    try {
      const { initData, startParam } = req.body;
      // req.ip honours the app's trust-proxy setting; raw forwarding headers
      // are client-controlled.
      const clientIp = (typeof req.ip === 'string' && req.ip.trim())
        ? req.ip.trim()
        : (req.socket?.remoteAddress || 'unknown');

      // ── Known-bot signature — hard block before anything else ────────────
      // This route (unlike authenticateTelegram in auth.ts) is the actual
      // entry point confirmed automation scripts hit first. It previously
      // didn't inspect device headers at all, so a known-signature request
      // sailed through here with a 200 regardless of what auth.ts checked.
      {
        const rawDeviceId = req.headers['x-device-id'] as string | undefined;
        const rawFingerprint = req.headers['x-device-fingerprint'] as string | undefined;
        let fingerprint: any = null;
        try {
          fingerprint = rawFingerprint ? JSON.parse(rawFingerprint) : null;
        } catch {
          fingerprint = null;
        }
        const knownBot = checkKnownBotSignature(rawDeviceId, fingerprint);
        if (knownBot.isKnownBot) {
          console.log(`🚫 Blocked at /api/auth/telegram — known bot signature: ${knownBot.label} (deviceId=${rawDeviceId}) ip=${clientIp}`);
          setImmediate(async () => {
            try {
              await db.execute(sql`
                UPDATE users SET
                  banned = true,
                  banned_reason = ${`Known bot signature: ${knownBot.label}`},
                  banned_at = NOW(),
                  suspicion_score = 100,
                  flagged = true,
                  flag_reason = 'Known bot signature match (auth entry block)',
                  updated_at = NOW()
                WHERE device_id = ${rawDeviceId}
              `);
            } catch (e) {
              console.error('⚠️ Failed to ban known-bot device on auth entry:', e);
            }
          });
          return res.status(403).json({
            banned: true,
            message: "Your account has been banned due to suspicious multi-account activity",
            reason: "Automated access detected",
          });
        }
      }

      const refererUrl = req.headers['referer'] || req.headers['referrer'] || '';
      console.log(`🔐 Auth request received - initData: ${initData ? 'YES' : 'NO'}, startParam: ${startParam || 'NONE'}, referer: ${refererUrl}`);

      // Telegram can expose the deep-link payload in the request body, initData
      // (`start_param`), or the browser/referrer URL depending on how the Mini App
      // was opened. Normalize all supported forms before processing attribution.
      const normalizeStartParam = (value: unknown): string | undefined => {
        if (typeof value !== 'string') return undefined;
        let normalized = value.trim();
        if (!normalized) return undefined;
        try { normalized = decodeURIComponent(normalized); } catch { /* keep raw value */ }
        const embedded = normalized.match(/(?:^|[?&])(?:startapp|tgWebAppStartParam|start_param)=([^&#]+)/i);
        return (embedded?.[1] || normalized).trim() || undefined;
      };

      let effectiveStartParam = normalizeStartParam(startParam);
      if (!effectiveStartParam && initData) {
        try {
          const initParams = new URLSearchParams(initData);
          effectiveStartParam = normalizeStartParam(initParams.get('start_param'));
          if (effectiveStartParam) {
            console.log(`📎 Extracted start_param from Telegram initData: ${effectiveStartParam}`);
          }
        } catch (e) {
          console.warn('⚠️ Could not parse Telegram initData for start_param:', e);
        }
      }
      if (!effectiveStartParam && refererUrl) {
        try {
          const refUrl = new URL(refererUrl);
          effectiveStartParam = normalizeStartParam(
            refUrl.searchParams.get('startapp') ||
            refUrl.searchParams.get('tgWebAppStartParam') ||
            refUrl.searchParams.get('start_param')
          );
          if (effectiveStartParam) {
            console.log(`📎 Extracted startParam from referer URL: ${effectiveStartParam}`);
          }
        } catch (e) {}
      }

      if (!initData) {
        // ── SECURITY: x-user-id header bypass removed ──────────────────────
        // Previously this endpoint accepted an x-user-id header and returned
        // success without any authentication.  That allowed attackers to impersonate
        // any user by supplying an arbitrary UUID header.  Removed.
        //
        // If the session already contains an authenticated user, allow the call
        // to succeed as a lightweight session-existence check.
        if (req.session?.user?.user?.id) {
          const sessionUserId = req.session.user.user.id;
          console.log(`🔄 Auth check — valid session for user ${sessionUserId} ip=${clientIp}`);
          return res.json({ success: true, user: sessionUserId, referralProcessed: false });
        }

        console.log(`⚠️ Auth request without initData and no session ip=${clientIp}`);
        return res.status(401).json({
          success: false,
          message: 'Authentication required. Please open this app from Telegram.',
          telegram_required: true,
          error_code: 'NO_INIT_DATA',
        });
      }

      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) {
        return res.status(500).json({ message: 'Bot token not configured' });
      }

      // Verify the initData with HMAC-SHA256 and a bounded auth_date
      const { isValid, user: telegramUser, authDate } = verifyTelegramWebAppData(initData, botToken);

      if (!isValid || !telegramUser) {
        return res.status(401).json({ message: 'Invalid Telegram authentication data' });
      }

      // Apply the same-device policy before upserting a Telegram account. A
      // shared IP alone is not enough evidence (Wi-Fi, hotspots and mobile
      // carriers commonly share IPs), so device identity remains the hard
      // signal and IP is retained only as supporting telemetry.
      const rawDeviceId = req.headers['x-device-id'] as string | undefined;
      const rawFingerprint = req.headers['x-device-fingerprint'] as string | undefined;
      let deviceFingerprint: any = null;
      try { deviceFingerprint = rawFingerprint ? JSON.parse(rawFingerprint) : null; } catch { deviceFingerprint = null; }
      if (rawDeviceId || clientIp !== 'unknown') {
        const duplicate = await validateDeviceAndDetectDuplicate(telegramUser.id.toString(), {
          deviceId: rawDeviceId || `ip_${clientIp}`,
          fingerprint: deviceFingerprint,
          ip: clientIp,
          userAgent: req.headers['user-agent'] as string | undefined,
        });
        if (duplicate.redirectToPrimary && duplicate.primaryAccountId) {
          const [primaryUser] = await db.select().from(users).where(eq(users.id, duplicate.primaryAccountId)).limit(1);
          if (primaryUser && !primaryUser.banned) {
            const primaryContext = {
              telegramUser,
              user: primaryUser,
              secondaryAccountBlocked: true,
              primaryAccountName: primaryUser.firstName || primaryUser.username || 'your primary account',
              primaryTelegramId: primaryUser.telegram_id,
            };
            await establishAuthenticatedSession(req, primaryContext, authDate);
            return res.json({
              ...primaryUser,
              secondaryAccountBlocked: true,
              primaryAccountName: primaryContext.primaryAccountName,
              primaryTelegramId: primaryUser.telegram_id,
              referralProcessed: false,
            });
          }
        }
      }

      // Use upsertTelegramUser method which properly handles telegram_id
      const { user: upsertedUser, isNewUser } = await storage.upsertTelegramUser(telegramUser.id.toString(), {
        email: `${telegramUser.username || telegramUser.id}@telegram.user`,
        firstName: telegramUser.first_name,
        lastName: telegramUser.last_name,
        username: telegramUser.username,
        profileImageUrl: (telegramUser as any).photo_url || '',
        personalCode: telegramUser.username || telegramUser.id.toString(),
        totalEarnings: '0',
        adsWatched: 0,
        dailyAdsWatched: 0,
        dailyEarnings: '0',
        level: 1,
        flagged: false,
        banned: false,
        referralCode: '',
      });

      // Reject already-banned accounts — this route previously returned a
      // plain 200 with user data regardless of banned status.
      if (upsertedUser.banned) {
        console.log(`🚫 Banned user attempted /api/auth/telegram: ${upsertedUser.id} (Telegram: ${telegramUser.id})`);
        return res.status(403).json({
          banned: true,
          message: "Your account has been banned due to suspicious multi-account activity",
          reason: upsertedUser.bannedReason || "Account banned",
        });
      }

      // Attribute a user once when they have no existing referrer. This covers
      // Mini App launches where Telegram creates the user/session before the auth
      // request reaches this endpoint, while still preventing re-referral.
      let referralProcessed = false;
      const finalStartParam = normalizeStartParam(effectiveStartParam || startParam);

      // Send welcome message to new users — include referral code so the Open App button keeps it
      if (isNewUser) {
        try {
          await sendWelcomeMessage(telegramUser.id.toString(), finalStartParam || undefined);
        } catch (welcomeError) {
          console.error('Error sending welcome message:', welcomeError);
          // Don't fail authentication if welcome message fails
        }
      }
      const existingUserReferrer = (upsertedUser as any).referredBy ?? (upsertedUser as any).referred_by;
      if (finalStartParam && finalStartParam !== telegramUser.id.toString() && !existingUserReferrer) {
        console.log(`🔄 Processing Mini App referral: referralCode=${finalStartParam}, user=${telegramUser.id}, isNewUser=${isNewUser}`);
        try {
          // First, find the referrer by referral code
          const referrer = await storage.getUserByReferralCode(finalStartParam);

          if (!referrer) {
            console.log(`❌ Invalid referral code from Mini App: ${finalStartParam}`);
          } else if (referrer.id === upsertedUser.id) {
            console.log(`⚠️ Self-referral prevented: ${upsertedUser.id}`);
          } else {
            // CANONICAL CHECK: Use referrals table as source of truth to check if referral exists
            const existingReferral = await storage.getReferralByUsers(referrer.id, upsertedUser.id);

            if (existingReferral) {
              console.log(`ℹ️ Referral already exists in referrals table: ${referrer.id} -> ${upsertedUser.id}`);
            } else {
              console.log(`👤 Found referrer via Mini App: ${referrer.id} (${referrer.firstName || 'No name'})`);
              await storage.createReferral(referrer.id, upsertedUser.id);
              console.log(`✅ Referral created via Mini App: ${referrer.id} -> ${upsertedUser.id}`);
              referralProcessed = true;
            }
          }
        } catch (referralError) {
          console.error('❌ Mini App referral processing failed:', referralError);
          // Don't fail authentication if referral processing fails
        }
      }

      await establishAuthenticatedSession(
        req,
        { telegramUser, user: upsertedUser },
        authDate,
      );
      res.json({ ...upsertedUser, referralProcessed });
    } catch (error) {
      console.error('Telegram authentication error:', error);
      res.status(500).json({ message: 'Authentication failed' });
    }
  });

  // Session token endpoint for WebSocket authentication.
  // The raw Express session id is never exposed: it would allow a leaked log
  // or response body to hijack the HTTP session. Instead issue a short-lived
  // HMAC-signed token scoped to the user id.
  app.get('/api/auth/session-token', authenticateTelegram, async (req: any, res) => {
    try {
      let sessionToken: string;

      if (process.env.NODE_ENV === 'development' && !process.env.TELEGRAM_BOT_TOKEN) {
        sessionToken = 'test-session';
      } else {
        const userId = req.user?.user?.id || req.session?.user?.user?.id;
        if (!userId) {
          return res.status(401).json({ message: 'Authentication required' });
        }
        sessionToken = createWsToken(String(userId), getSessionSecret());
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        sessionToken,
        message: 'Session token generated successfully'
      });
    } catch (error) {
      console.error('❌ Error generating session token:', error);
      res.status(500).json({ message: 'Failed to generate session token' });
    }
  });

  // Auth routes
  app.get('/api/auth/user', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id; // Use the database UUID, not Telegram ID
      let user = await storage.getUser(userId);

      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      if (Number(user.pendingReferralBonus || 0) > 0) {
        await storage.creditPendingReferralBonus(userId);
        user = await storage.getUser(userId);
        if (!user) return res.status(404).json({ message: "User not found" });
      }

      // Ensure referralCode exists
      if (!user.referralCode) {
        await storage.generateReferralCode(userId);
        const updatedUser = await storage.getUser(userId);
        user.referralCode = updatedUser?.referralCode || '';
      }

      // Friends count as active only after the configured number of rewarded AdsGram ads.
      const friendsInvited = await storage.getValidReferralCount(userId);

      // Update DB if count is different (sync)
      if (user.friendsInvited !== friendsInvited) {
        await db
          .update(users)
          .set({ friendsInvited: friendsInvited })
          .where(eq(users.id, userId));
      }

      // Add referral link - bot username cached to avoid hitting Telegram API on every request
      const botUsername = await getCachedBotUsername();
      const referralLink = `https://t.me/${botUsername}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}`;
      const isAdminUser = await isAdminAsync(String(user.telegram_id || ''));

      res.json({
        ...user,
        friendsInvited,
        referralLink,
        isAdmin: isAdminUser,
        secondaryAccountBlocked: Boolean(req.user.secondaryAccountBlocked),
        primaryAccountName: req.user.primaryAccountName || undefined,
        primaryTelegramId: req.user.primaryTelegramId || undefined,
      });
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Balance refresh endpoint - used after conversion to sync frontend
  app.get('/api/user/balance/refresh', authenticateTelegram, async (req: any, res) => {
    try {
      // Get userId from session or req.user (lenient check)
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        console.log('⚠️ Balance refresh requested without session - sending empty response');
        return res.json({
          success: true,
          skipAuth: true,
          gramBalance: '0',
          tonBalance: '0'
        });
      }

      const user = await storage.getUser(userId);

      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      console.log(`🔄 Balance refresh for user ${userId}: GRAM=${user.gramBalance}, TON=${user.tonBalance}`);

      res.json({
        success: true,
        gramBalance: user.gramBalance,
        tonBalance: user.tonBalance
      });
    } catch (error) {
      console.error("Error refreshing balance:", error);
      res.status(500).json({ message: "Failed to refresh balance" });
    }
  });

  // Bot info endpoint - returns real bot username from Telegram API
  app.get('/api/bot-info', async (req: any, res) => {
    try {
      const { getBotUsername } = await import('./telegram');
      const username = await getBotUsername();
      res.json({ username: username || '' });
    } catch (error) {
      res.json({ username: '' });
    }
  });

  // Get current app settings (public endpoint for frontend to fetch ad limits and all dynamic settings)
  app.get('/api/app-settings', async (req: any, res) => {
    try {
      // Fetch all admin settings at once
      const allSettings = await db.select().from(adminSettings);

      // Helper function to get setting value with default
      const getSetting = (key: string, defaultValue: string): string => {
        const setting = allSettings.find(s => s.settingKey === key);
        return setting?.settingValue || defaultValue;
      };

      const getUsdSetting = (usdKey: string, defaultValue: string): number => {
        const value = Number(getSetting(usdKey, defaultValue));
        return Number.isFinite(value) && value >= 0 ? value : Number(defaultValue);
      };

      // Parse all settings with GRAM defaults
      const dailyAdLimit = parseInt(getSetting('daily_ad_limit', '510'));
      const hourlyAdLimit = parseInt(getSetting('hourly_ad_limit', '63'));
      const rewardPerAd = getUsdSetting('reward_per_ad_usd',  '0.01');
      const seasonBroadcastActive = getSetting('season_broadcast_active', 'false') === 'true';
      const affiliateCommission = parseFloat(getSetting('affiliate_commission', '10'));
      const minimumWithdrawalGRAM = parseFloat(getSetting('minimum_withdrawal_usd', '500')); // Minimum GRAM withdrawal
      const withdrawalFeeGRAM = parseFloat(getSetting('withdrawal_fee_usd', '7')); // GRAM withdrawal fee %

      // Separate channel and bot task costs (in GRAM for admin, TON for users)
      const channelTaskCostGRAM = parseFloat(getSetting('channel_task_cost_usd', '0.003')); // Default 0.003 per click
      const botTaskCostGRAM = parseFloat(getSetting('bot_task_cost_usd', '0.003')); // Default 0.003 per click

      // TON costs for regular users
      const channelTaskCostTON = parseFloat(getSetting('channel_task_cost_ton', '0.0003')); // Default 0.0003 TON per click
      const botTaskCostTON = parseFloat(getSetting('bot_task_cost_ton', '0.0003')); // Default 0.0003 TON per click

      // Task reward settings are GRAM decimals; legacy values are normalized once.
      const channelTaskRewardUsd = getUsdSetting('task_reward_no_verify_usd',  '0.001');
      const botTaskRewardUsd = getUsdSetting('task_reward_no_verify_usd',  '0.001');
      const taskRewardWithVerify = getUsdSetting('task_reward_with_verify_usd',  '0.005');


      // Minimum clicks for task creation
      const minimumClicks = parseInt(getSetting('minimum_clicks', '500')); // Default 500 clicks

      const withdrawalCurrency = getSetting('withdrawal_currency', 'GRAM');

      // Referral reward settings
      const referralJoinRewardGRAM = getUsdSetting('referral_reward_join_usd',  '0.0005');
      const referralActiveRewardGRAM = getUsdSetting('referral_reward_active_usd',  '0.002');
      const referralAdsRequired = Math.max(0, parseInt(getSetting('referral_ads_required', '15')) || 0);
      const l1CommissionPercent = Math.min(100, Math.max(0, parseFloat(getSetting('l1_commission_percent', '5')) || 0));

      // Daily task rewards (for TaskSection.tsx)
      const streakReward = getUsdSetting('streak_reward_usd',  '0.0001');
      const shareTaskReward = getUsdSetting('share_task_reward_usd',  '0.0001');
      const communityTaskReward = getUsdSetting('community_task_reward_usd',  '0.0001');

      // Partner task reward (highest tier, always verified)
      const partnerTaskReward = getUsdSetting('partner_task_reward_usd',  '0.0002');

      // Withdrawal requirement settings
      const withdrawalAdRequirementEnabled = getSetting('withdrawal_ad_requirement_enabled', 'true') === 'true';
      const minimumAdsForWithdrawal = parseInt(getSetting('minimum_ads_for_withdrawal', '100'));
      const withdrawalInviteRequirementEnabled = getSetting('withdrawal_invite_requirement_enabled', 'true') === 'true';
      const minimumInvitesForWithdrawal = parseInt(getSetting('minimum_invites_for_withdrawal', '3'));
      const withdrawalTaskRequirementEnabled = getSetting('withdrawal_task_requirement_enabled', 'true') === 'true';
      const minimumTasksForWithdrawal = parseInt(getSetting('minimum_tasks_for_withdrawal', '10'));

      const activePromoCode = getSetting('active_promo_code', ''); // Current active promo code

      // Per-provider ad limits and rewards
      const adsgramAdLimit        = parseInt(getSetting('adsgram_ad_limit',        '40'));
      const adsgramRewardPerAd = getUsdSetting('adsgram_reward_per_ad_usd',  '0.02');
      const adsgramEnabled        = getSetting('adsgram_enabled', 'true') === 'true';
      const monetagAdLimit        = parseInt(getSetting('monetag_ad_limit',         '30'));
      const monetagRewardPerAd = getUsdSetting('monetag_reward_per_ad_usd',  '0.01');
      const monetagEnabled        = getSetting('monetag_enabled', 'true') === 'true' && hasTrustedRewardCallback('monetag');
      const gigapubAdLimit        = parseInt(getSetting('gigapub_ad_limit',         '30'));
      const gigapubRewardPerAd = getUsdSetting('gigapub_reward_per_ad_usd',  '0.01');
      const gigapubEnabled        = getSetting('gigapub_enabled', 'true') === 'true' && hasTrustedRewardCallback('gigapub');
      const usladsAdLimit         = parseInt(getSetting('uslads_ad_limit',          '20'));
      const usladsRewardPerAd = getUsdSetting('uslads_reward_per_ad_usd',  '0.01');
      const usladsEnabled         = getSetting('uslads_enabled', 'true') === 'true' && hasTrustedRewardCallback('uslads');

      // Legacy compatibility - keep old values for backwards compatibility
      const taskCostPerClick = channelTaskCostGRAM; // Use channel cost as default
      const minimumWithdrawal = minimumWithdrawalGRAM; // GRAM-only minimum

      // Settings must be fresh immediately after an admin update. React Query
      // handles deduplication on the client, so do not let an old browser/proxy
      res.set('Cache-Control', 'no-store');
      res.json({
        dailyAdLimit,
        hourlyAdLimit,
        rewardPerAd,
        seasonBroadcastActive,
        autumnEventEnabled: getSetting('autumn_event_enabled', 'false') === 'true',
        gameNavigationEnabled: getSetting('game_navigation_enabled', 'true') === 'true',
        affiliateCommission,
        affiliateCommissionPercent: affiliateCommission,
        minimumWithdrawal,
        minimumWithdrawalGRAM,
        withdrawalFeeGRAM,
        channelTaskCostGRAM,
        botTaskCostGRAM,
        channelTaskCostTON,
        botTaskCostTON,
        taskCostPerClick,
        minimumClicks,
        withdrawalCurrency,
        referralJoinRewardGRAM,
        referralActiveRewardGRAM,
        referralAdsRequired,
        l1CommissionPercent,
        // Daily task rewards
        streakReward,
        shareTaskReward,
        communityTaskReward,
        partnerTaskReward,
        channelTaskReward: channelTaskRewardUsd,
        botTaskReward: botTaskRewardUsd,
        // Tiered task rewards used by the Missions page (bug: these were computed
        // above but never included in the response, so the client always fell back
        // to its hardcoded defaults regardless of what the admin configured)
        taskRewardNoVerify: channelTaskRewardUsd,
        taskRewardWithVerify,
        // Withdrawal requirement settings
        withdrawalAdRequirementEnabled,
        minimumAdsForWithdrawal,
        withdrawalInviteRequirementEnabled,
        minimumInvitesForWithdrawal,
        withdrawalTaskRequirementEnabled,
        minimumTasksForWithdrawal,
        activePromoCode,
        // Withdrawal packages (JSON array of {usd, bug} objects)
        withdrawalPackages: JSON.parse(getSetting('withdrawal_packages', '[{"usd":0.2},{"usd":0.4},{"usd":0.8}]')),
        // Weekly giveaway
        weeklyGiveawayAmount: parseFloat(getSetting('weekly_giveaway_amount', '10')),
        // Mission page ad platform settings
        monetagMissionReward: parseFloat(getSetting('monetag_mission_reward_usd', '0.01')),
        monetagMissionLimit: parseInt(getSetting('monetag_mission_limit', '25')),
        adexiumMissionReward: parseFloat(getSetting('adexium_mission_reward_usd', '0.01')),
        adexiumMissionLimit: parseInt(getSetting('adexium_mission_limit', '25')),
        gigaPubMissionReward: parseFloat(getSetting('giga_pub_mission_reward_usd', '0.01')),
        gigaPubMissionLimit: parseInt(getSetting('giga_pub_mission_limit', '25')),
        minimumWithdrawAmount: parseFloat(getSetting('minimumWithdrawAmount', '0.20')),
        maximumWithdrawAmount: parseFloat(getSetting('maximumWithdrawAmount', '0.50')),
        maxWithdrawalsPerDay: Math.max(1, parseInt(getSetting('max_withdrawals_per_day', getSetting('maxWithdrawalsPerDay', '1')), 10) || 1),
        // Per-provider ad settings
        adsgramAdLimit,
        adsgramRewardPerAd,
        adsgramEnabled,
        monetagAdLimit,
        monetagRewardPerAd,
        monetagEnabled,
        gigapubAdLimit,
        gigapubRewardPerAd,
        gigapubEnabled,
        usladsAdLimit,
        usladsRewardPerAd,
        usladsEnabled,
      });
    } catch (error) {
      console.error("Error fetching app settings:", error);
      res.status(500).json({ message: "Failed to fetch app settings" });
    }
  });

   // ── Pre-register ad session with server-authoritative adType ─────────────────
  /** GET /api/ads/turnstile-status
   *  Returns { required: boolean } — whether the NEXT ad claim requires a fresh
   *  Turnstile token.  Based on backend-authoritative adsTurnstileCount vs threshold.
   */
  app.get('/api/ads/turnstile-status', authenticateTelegram, async (req: any, res) => {
    // Cloudflare Turnstile verification has been disabled app-wide — never
    // require the challenge for ad claims.
    return res.json({ required: false });
  });

  // Client calls this BEFORE showing any ad SDK. The server stores the adType so
  // the /api/ads/watch claim endpoint never trusts the client-supplied field.
  app.post('/api/ads/register-session', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { sessionId, adType, context } = req.body as { sessionId?: string; adType?: string; context?: string };

      if (!sessionId || typeof sessionId !== 'string' || sessionId.length < 10) {
        return res.status(400).json({ message: "Invalid session ID", errorType: 'invalid_session' });
      }

      const allowedContexts = ['ads_watch', 'mission_ad', 'daily_checkin', 'mystery_box', 'promo_code', 'mini_game_double'];
      const normalizedContext = allowedContexts.includes(context ?? '') ? (context as string) : 'ads_watch';
      const allowedAdTypes =
        normalizedContext === 'mission_ad' ? ['monetag', 'gigapub']
        : normalizedContext === 'promo_code' ? ['monetag']
        : normalizedContext === 'daily_checkin' ? ['monetag']
        : normalizedContext === 'mystery_box' ? ['adsgram']
        : normalizedContext === 'mini_game_double' ? ['monetag'] : ['adsgram', 'monetag', 'gigapub', 'uslads'];
      const normalizedAdType = allowedAdTypes.includes(adType ?? '') ? (adType as string) : null;
      if (!normalizedAdType) {
        return res.status(400).json({ message: "Invalid ad type", errorType: 'invalid_ad_type' });
      }
      const adsgramUsesSdkCompletion = normalizedAdType === 'adsgram'
        && ['ads_watch', 'promo_code', 'daily_checkin', 'mystery_box', 'mini_game_double'].includes(normalizedContext);
      if (!hasTrustedRewardCallback(normalizedAdType) && !adsgramUsesSdkCompletion) {
        return res.status(503).json({
          message: `${normalizedAdType} rewards are paused until trusted server-side ad verification is configured.`,
          errorType: 'provider_verification_unavailable',
        });
      }

      if (normalizedAdType === 'adsgram') {
        const staleBefore = new Date(Date.now() - AD_SESSION_MAX_AGE_MS);
        await db.update(adSessions)
          .set({ status: 'failed', usedAt: new Date() })
          .where(and(
            eq(adSessions.userId, userId),
            eq(adSessions.adType, 'adsgram'),
            eq(adSessions.status, 'pending'),
            lt(adSessions.registeredAt, staleBefore),
          ));
        // Earlier builds could leave a pending AdsGram row behind when an
        // interstitial had no S2S Reward URL callback. Retire those abandoned
        // sessions after a short grace period so one failed claim cannot block
        // the user's next ad watch. Keep any session with provider proof intact.
        const abandonedBefore = new Date(Date.now() - 2 * 60_000);
        const abandonedSessions = await db.select({ id: adSessions.id })
          .from(adSessions)
          .where(and(
            eq(adSessions.userId, userId),
            eq(adSessions.adType, 'adsgram'),
            eq(adSessions.status, 'pending'),
            lt(adSessions.registeredAt, abandonedBefore),
            gte(adSessions.registeredAt, staleBefore),
          ));
        for (const abandoned of abandonedSessions) {
          const [callback] = await db.select({ id: adRewardCallbacks.id })
            .from(adRewardCallbacks)
            .where(and(
              eq(adRewardCallbacks.provider, 'adsgram'),
              eq(adRewardCallbacks.sessionId, abandoned.id),
            ))
            .limit(1);
          if (!callback) {
            await db.update(adSessions)
              .set({ status: 'failed', usedAt: new Date() })
              .where(and(
                eq(adSessions.id, abandoned.id),
                eq(adSessions.userId, userId),
                eq(adSessions.status, 'pending'),
              ));
          }
        }
        const activeAdsgramSessions = await db.select({ id: adSessions.id, context: adSessions.context })
          .from(adSessions)
          .where(and(
            eq(adSessions.userId, userId),
            eq(adSessions.adType, 'adsgram'),
            eq(adSessions.status, 'pending'),
            gte(adSessions.registeredAt, staleBefore),
          ));
        for (const activeSession of activeAdsgramSessions) {
          // Keep one pending AdsGram session per user, including the interval
          // between callback receipt and its claim consumption. AdsGram's
          // Reward URL may contain only userid, so this avoids attributing a
          // delayed/duplicate callback to a newer registered session.
          return res.status(409).json({ message: 'An AdsGram ad session is already pending. Complete or claim it before starting another ad.', errorType: 'ad_session_in_progress', context: activeSession.context });
        }
      }

      try {
        await db.insert(adSessions).values({
          id: sessionId,
          userId,
          context: normalizedContext,
          adType: normalizedAdType,
          status: 'pending',
        });
      } catch (insertErr: any) {
        // Unique PK violation = sessionId already registered (fresh or previously used)
        return res.status(400).json({ message: "Session already in use", errorType: 'duplicate_session' });
      }

      return res.json({ success: true });
    } catch (err) {
      console.error('❌ register-session error:', err);
      return res.status(500).json({ message: 'Internal error' });
    }
  });

  app.post('/api/ads/cancel-session', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    const sessionId = req.body?.sessionId;
    if (typeof sessionId !== 'string' || sessionId.length < 10 || sessionId.length > 180) {
      return res.status(400).json({ success: false, errorType: 'invalid_session' });
    }
    try {
      const [verifiedCallback] = await db.select({ id: adRewardCallbacks.id })
        .from(adRewardCallbacks)
        .where(eq(adRewardCallbacks.sessionId, sessionId))
        .limit(1);
      if (verifiedCallback) return res.status(409).json({ success: false, errorType: 'session_already_verified' });
      const [cancelled] = await db.update(adSessions)
        .set({ status: 'failed', usedAt: new Date() })
        .where(and(
          eq(adSessions.id, sessionId),
          eq(adSessions.userId, String(req.user.user.id)),
          eq(adSessions.status, 'pending'),
        ))
        .returning({ id: adSessions.id });
      return res.json({ success: true, cancelled: Boolean(cancelled) });
    } catch (error) {
      console.error('Failed to cancel ad session:', error);
      return res.status(500).json({ success: false, errorType: 'internal_error' });
    }
  });

  // GigaPub, USL/TowerAds, and AdsGram report SDK completion from the client.
  // AdsGram's watch/promo placements may be interstitials without an S2S Reward
  // URL callback, so accept completion only for an authenticated, pre-registered
  // session with the matching provider and context.
  app.post('/api/ads/provider-complete', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    const sessionId = req.body?.sessionId;
    const provider = req.body?.provider;
    if (typeof sessionId !== 'string' || sessionId.length < 10 || sessionId.length > 180) {
      return res.status(400).json({ success: false, errorType: 'invalid_session' });
    }
    if (provider !== 'gigapub' && provider !== 'uslads' && provider !== 'adsgram') {
      return res.status(400).json({ success: false, errorType: 'invalid_provider' });
    }
    try {
      const [session] = await db.select({
        id: adSessions.id,
        userId: adSessions.userId,
        adType: adSessions.adType,
        context: adSessions.context,
        status: adSessions.status,
        registeredAt: adSessions.registeredAt,
      }).from(adSessions).where(eq(adSessions.id, sessionId)).limit(1);
      if (!session || session.userId !== String(req.user.user.id)) {
        return res.status(404).json({ success: false, errorType: 'invalid_session' });
      }
      const allowedContexts = provider === 'adsgram'
        ? ['ads_watch', 'promo_code', 'daily_checkin', 'mystery_box', 'mini_game_double']
        : ['ads_watch', 'mini_game_double'];
      if (session.adType !== provider || !allowedContexts.includes(session.context)) {
        return res.status(400).json({ success: false, errorType: 'invalid_provider' });
      }
      if (session.status !== 'pending') {
        return res.status(409).json({ success: false, errorType: 'session_not_pending' });
      }
      if (Date.now() - new Date(session.registeredAt as any).getTime() > AD_SESSION_MAX_AGE_MS) {
        return res.status(400).json({ success: false, errorType: 'invalid_session' });
      }
      await db.insert(adRewardCallbacks).values({
        provider,
        eventKey: `${provider}:session:${sessionId}`,
        userId: session.userId,
        sessionId,
        eventType: 'reward',
        rewardEventType: 'valued',
      }).onConflictDoNothing();
      return res.json({ success: true });
    } catch (error) {
      console.error(`Failed to record ${provider} provider completion:`, error);
      return res.status(500).json({ success: false, errorType: 'internal_error' });
    }
  });

  // AdsGram server-side Reward URL callback.
  // Configure AdsGram with:
  // https://paidadz.xyz/api/adsgram/reward?userid=[userId]&token=YOUR_SECRET_KEY
  //
  // AdsGram documents userid as the guaranteed callback macro. Some dashboard
  // versions also expose a request/event id, so accept those names when
  // present; otherwise the recently registered AdsGram session is the
  // idempotency key.
  app.get('/api/adsgram/reward', async (req: any, res) => {
    const queryValue = (value: unknown): string | undefined => {
      if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : undefined;
      return typeof value === 'string' ? value : undefined;
    };

    const token = queryValue(req.query?.token);
    if (!matchesCallbackSecret(token, process.env.ADSGRAM_REWARD_SECRET)) {
      console.warn('⚠️ AdsGram reward callback rejected: invalid token');
      return res.status(403).send('Forbidden');
    }

    const telegramId = queryValue(req.query?.userid)
      || queryValue(req.query?.user_id)
      || queryValue(req.query?.telegram_id)
      || queryValue(req.query?.userId);
    if (!telegramId || !/^\d{5,20}$/.test(telegramId)) {
      console.warn('⚠️ AdsGram reward callback rejected: invalid userid');
      return res.status(400).send('Invalid userid');
    }

    try {
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        console.warn(`⚠️ AdsGram reward callback: user ${telegramId} not found`);
        return res.status(404).send('User not found');
      }
      if (user.banned) {
        console.warn(`⚠️ AdsGram reward callback ignored for banned user ${telegramId}`);
        return res.status(403).send('Forbidden');
      }

      const callbackId =
        queryValue(req.query?.callback_id) ||
        queryValue(req.query?.callbackId) ||
        queryValue(req.query?.request_id) ||
        queryValue(req.query?.requestId) ||
        queryValue(req.query?.event_id) ||
        queryValue(req.query?.eventId) ||
        queryValue(req.query?.id);
      const safeCallbackId = callbackId && callbackId.length <= 180 ? callbackId : undefined;
      const callbackKeyFromId = safeCallbackId ? `adsgram:${safeCallbackId}` : undefined;

      const [existingByCallback] = callbackKeyFromId
        ? await db.select().from(adRewardCallbacks)
            .where(and(eq(adRewardCallbacks.provider, 'adsgram'), eq(adRewardCallbacks.eventKey, callbackKeyFromId)))
            .limit(1)
        : [];
      if (existingByCallback) {
        console.info(`ℹ️ AdsGram duplicate callback acknowledged for user ${telegramId}`);
        return res.status(200).send('OK');
      }

      const now = Date.now();
      const recentCutoff = new Date(now - AD_SESSION_MAX_AGE_MS);
      const [recentSession] = await db.select().from(adSessions)
        .where(and(
          eq(adSessions.userId, user.id),
          inArray(adSessions.context, ['ads_watch', 'daily_checkin', 'mystery_box', 'promo_code', 'mini_game_double']),
          eq(adSessions.adType, 'adsgram'),
          gte(adSessions.registeredAt, recentCutoff),
        ))
        .orderBy(desc(adSessions.registeredAt))
        .limit(1);

      const [recentCallbackForSession] = recentSession
        ? await db.select().from(adRewardCallbacks)
            .where(and(eq(adRewardCallbacks.provider, 'adsgram'), eq(adRewardCallbacks.sessionId, recentSession.id)))
            .limit(1)
        : [];
      if (recentCallbackForSession) {
        console.info(`ℹ️ AdsGram duplicate session callback acknowledged for user ${telegramId}`);
        return res.status(200).send('OK');
      }

      // If the client already claimed the session, the normal ad-watch flow
      // already credited the balance. A postback is confirmation only.
      if (recentSession?.status === 'used') {
        console.info(`ℹ️ AdsGram callback confirmed existing client claim for user ${telegramId}`);
        return res.status(200).send('OK');
      }

      // The callback must correlate to a server-registered AdsGram session.
      // AdsGram documents userid, but not a universally available event ID;
      // the session is therefore the fallback idempotency key and also
      // prevents a valid token from minting rewards for arbitrary users.
      if (!recentSession) {
        console.warn(`⚠️ AdsGram callback has no matching active session for user ${telegramId}`);
        return res.status(400).send('No active ad session');
      }

      if (recentSession.status !== 'pending') return res.status(200).send('OK');

      // This only records provider confirmation. The authenticated claim route
      // remains the sole place that credits a reward.
      await db.insert(adRewardCallbacks).values({
        provider: 'adsgram',
        eventKey: callbackKeyFromId || `adsgram:session:${recentSession.id}`,
        userId: user.id,
        sessionId: recentSession.id,
        eventType: 'reward',
        rewardEventType: 'valued',
      }).onConflictDoNothing();
      console.info(`✅ AdsGram S2S callback confirmed session ${recentSession.id} for user ${telegramId}`);
      return res.status(200).send('OK');
    } catch (error) {
      console.error('❌ AdsGram reward callback processing failed:', error);
      return res.status(500).send('Internal server error');
    }
  });

  // Monetag S2S postback. Configure a Rewarded Interstitial/Popup postback
  // with ymid, zone_id, event_type, reward_event_type, telegram_id and a
  // server-only token query parameter. Only valued impressions confirm rewards.
  app.get('/api/monetag/postback', async (req: any, res) => {
    const queryValue = (value: unknown): string | undefined => {
      if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : undefined;
      return typeof value === 'string' ? value : undefined;
    };
    if (!hasTrustedRewardCallback('monetag')) return res.status(503).send('Postback verification is not configured');
    const callbackSecret = queryValue(req.query?.token)
      || queryValue(req.query?.secret)
      || queryValue(req.query?.key);
    if (!matchesCallbackSecret(callbackSecret, process.env.MONETAG_POSTBACK_SECRET)) {
      return res.status(403).send('Forbidden');
    }

    const ymid = queryValue(req.query?.ymid);
    const zoneId = queryValue(req.query?.zone_id) || queryValue(req.query?.zone);
    const eventType = (queryValue(req.query?.event_type) || queryValue(req.query?.event) || '').toLowerCase();
    const rewardEventType = (queryValue(req.query?.reward_event_type) || queryValue(req.query?.value) || '').toLowerCase();
    const telegramId = queryValue(req.query?.telegram_id)
      || queryValue(req.query?.telegramId)
      || queryValue(req.query?.user_id)
      || queryValue(req.query?.userid);
    if (!ymid || ymid.length > 180 || !zoneId || String(zoneId) !== String(config.ads.monetagZoneId)) {
      return res.status(400).send('Invalid postback parameters');
    }
    // Monetag sends valued impressions for rewarded views and valued clicks
    // for rewarded-interstitial interaction. Both are valid confirmation
    // signals; non-valued traffic is deliberately ignored.
    if (!['impression', 'click'].includes(eventType) || rewardEventType !== 'valued') return res.status(200).send('OK');

    try {
      let [session] = await db.select().from(adSessions)
        .where(and(
          eq(adSessions.id, ymid),
          eq(adSessions.adType, 'monetag'),
          eq(adSessions.status, 'pending'),
          gte(adSessions.registeredAt, new Date(Date.now() - AD_SESSION_MAX_AGE_MS)),
        ))
        .limit(1);
      // Monetag documents ymid as pass-through, but some SDK/dashboard
      // combinations omit or normalize it. If the optional Telegram ID is
      // present, safely fall back to the user's newest pending Monetag
      // session rather than dropping a valid valued callback.
      if (!session && telegramId && /^\d{5,20}$/.test(telegramId)) {
        const owner = await storage.getUserByTelegramId(telegramId);
        if (owner) {
          [session] = await db.select().from(adSessions)
            .where(and(
              eq(adSessions.userId, owner.id),
              eq(adSessions.adType, 'monetag'),
              eq(adSessions.status, 'pending'),
              gte(adSessions.registeredAt, new Date(Date.now() - AD_SESSION_MAX_AGE_MS)),
            ))
            .orderBy(desc(adSessions.registeredAt))
            .limit(1);
          if (session) console.warn(`⚠️ Monetag callback ymid mismatch; correlated ${ymid} to latest session ${session.id}`);
        }
      }
      if (!session) return res.status(404).send('No matching ad session');

      if (telegramId) {
        const owner = await storage.getUser(session.userId);
        const ownerTelegramId = String((owner as any)?.telegramId ?? (owner as any)?.telegram_id ?? '');
        if (!owner || (ownerTelegramId && ownerTelegramId !== telegramId)) {
          return res.status(403).send('Session owner mismatch');
        }
      }

      await db.insert(adRewardCallbacks).values({
        provider: 'monetag',
        eventKey: `monetag:${ymid}:${eventType}`,
        userId: session.userId,
        sessionId: session.id,
        eventType,
        rewardEventType,
      }).onConflictDoNothing();
      return res.status(200).send('OK');
    } catch (error) {
      console.error('Monetag S2S postback processing failed:', error);
      return res.status(500).send('Internal server error');
    }
  });

  // Ad watching endpoint - configurable daily limit and reward amount
  app.post('/api/ads/watch', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    try {
      const userId = req.user.user.id;

      // ── Conditional Turnstile counter — disabled app-wide ──────────────────
      // This used to require a fresh Turnstile token after every N ads
      // (random threshold 5–10). Left in place but neutered: it no longer
      // blocks on a missing token, since Cloudflare verification has been
      // removed everywhere else in the app too.
      // ───────────────────────────────────────────────────────────────────────


      // Get user to check daily ad limit
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Check if user is banned
      if (user.banned) {
        return res.status(403).json({
          banned: true,
          message: "Your account has been banned due to suspicious multi-account activity",
          reason: user.bannedReason
        });
      }

      // ── Anti-Fake Session Validation ──────────────────────────────────────
      const { sessionId, backgroundDuration, backgroundEntered, sessionStart } = req.body as {
        sessionId?: string;
        backgroundDuration?: number;
        backgroundEntered?: boolean;
        sessionStart?: number;
      };
      const userKey = String(userId);

      // 1. Session ID must be present and well-formed
      if (!sessionId || typeof sessionId !== 'string' || sessionId.length < 10) {
        return res.status(400).json({
          message: "Invalid session. Please start a new ad session.",
          errorType: 'invalid_session',
        });
      }

      // 2. Look up the DB-backed session row (persists across restarts / multiple
      //    instances — required for reliable duplicate-reward protection in prod).
      const [sessionRow] = await db.select().from(adSessions).where(eq(adSessions.id, sessionId)).limit(1);
      if (!sessionRow) {
        return res.status(400).json({
          message: "Session was not pre-registered. Please start the ad flow again.",
          errorType: 'invalid_session',
        });
      }
      if (sessionRow.userId !== String(userId)) {
        return res.status(403).json({
          message: "Session belongs to a different user.",
          errorType: 'invalid_session',
        });
      }
      if (sessionRow.context !== 'ads_watch') {
        return res.status(400).json({
          message: "Invalid session context. Please start a new ad session.",
          errorType: 'invalid_session',
        });
      }
      const monetagElapsedMs = Date.now() - new Date(sessionRow.registeredAt as any).getTime();
      if (sessionRow.adType === 'monetag' && (monetagElapsedMs < 5_000 || ((backgroundEntered === true || Number(backgroundDuration || 0) > 0) && Number(backgroundDuration || 0) < 5_000))) {
        return res.status(400).json({ message: 'Ad session ended before the five-second minimum.', errorType: 'monetag_minimum_duration' });
      }
      if (sessionRow.status !== 'pending') {
        if (sessionRow.adType === 'adsgram' && sessionRow.status === 'used') {
          // A server postback can atomically consume the session just before
          // its audit row is inserted. Treat an already-consumed AdsGram
          // session as acknowledged here; never mint a second reward.
          return res.json({
            success: true,
            alreadyRewarded: true,
            rewardGems: 0,
            message: 'AdsGram reward was already credited.',
          });
        }
        return res.status(400).json({
          message: "Session already used. Please watch a new ad.",
          errorType: 'duplicate_session',
        });
      }
      const sessionAge = Date.now() - new Date(sessionRow.registeredAt as any).getTime();
      if (sessionAge > AD_SESSION_MAX_AGE_MS) {
        return res.status(400).json({
          message: "Session expired. Please start a new ad session.",
          errorType: 'invalid_session',
        });
      }
      // adType is authoritative from the server — ignore client-supplied value
      const serverAdType = sessionRow.adType;
      const adsgramUsesSdkCompletion = serverAdType === 'adsgram' && sessionRow.context === 'ads_watch';
      if (!hasTrustedRewardCallback(serverAdType) && !adsgramUsesSdkCompletion) {
        return res.status(503).json({
          message: `${serverAdType} rewards are paused until trusted server-side ad verification is configured.`,
          errorType: 'provider_verification_unavailable',
        });
      }
      const providerCallback = await waitForProviderCallback(serverAdType, sessionRow.id);
      if (!providerCallback) {
        return res.status(202).json({
          success: false,
          pending: true,
          message: 'Waiting for ad network confirmation.',
          errorType: 'provider_verification_pending',
        });
      }

      // 3. Cooldown between rewards
      const lastRewardAt       = adUserCooldowns.get(userKey) || 0;
      const cooldownRemaining  = AD_REWARD_COOLDOWN_MS - (Date.now() - lastRewardAt);
      if (cooldownRemaining > 0) {
        return res.status(429).json({
          message: `Please wait ${Math.ceil(cooldownRemaining / 1000)}s before watching another ad.`,
          errorType: 'cooldown',
          secsLeft: Math.ceil(cooldownRemaining / 1000),
        });
      }

      const bgDuration = typeof backgroundDuration === 'number' ? backgroundDuration : 0;
      const bgEntered = backgroundEntered === true;
      const sessionAgeMs = typeof sessionStart === 'number' ? Date.now() - sessionStart : 0;
      console.log(`ℹ️ Ad session bg time for user ${userId}: entered=${bgEntered} duration=${bgDuration}ms (total: ${sessionAgeMs}ms)`);

      if (serverAdType === 'adsgram' && (!bgEntered || bgDuration < ADSGRAM_MIN_BACKGROUND_MS)) {
        return res.status(400).json({
          message: 'Please interact with ads.',
          errorType: 'adsgram_interaction_required',
        });
      }

      const adsgramRewardPercent = 100;

      // 6. Per-user rate limit: max 10 ad reward requests per minute (prevents replay spam)
      if (checkRateLimit(`ad:${userId}`, 10)) {
        return res.status(429).json({
          message: 'Too many requests. Please slow down.',
          errorType: 'rate_limit',
        });
      }

      // 7. Behavioral bot detection (non-blocking — runs after marking session used)
      //    HIGH/CRITICAL risk = flag user but still give reward for now.
      //    Blocking based on behavior alone would cause false positives.
      setImmediate(async () => {
        try {
          const behavior = await analyzeAdBehavior(userId);
          if (behavior.riskContribution >= 35) {
            console.log(`🤖 Behavioral risk detected for ${userId}: score=${behavior.riskContribution} — ${behavior.notes.join(', ')}`);
            // Persist updated risk score (behavior only, non-blocking)
            const clientIP = (typeof req.ip === 'string' && req.ip.trim())
              ? req.ip.trim()
              : (req.socket?.remoteAddress || 'unknown');
            const { db: dbInner } = await import('./db');
            const { users: usersTable } = await import('../shared/schema');
            const { eq: eqInner, sql: sqlInner } = await import('drizzle-orm');
            await dbInner.execute(sqlInner`
              UPDATE users SET
                suspicion_score = LEAST(100, COALESCE(suspicion_score, 0) + ${Math.round(behavior.riskContribution * 0.4)}),
                flagged = CASE WHEN LEAST(100, COALESCE(suspicion_score, 0) + ${Math.round(behavior.riskContribution * 0.4)}) >= 56 THEN true ELSE flagged END,
                flag_reason = CASE WHEN LEAST(100, COALESCE(suspicion_score, 0) + ${Math.round(behavior.riskContribution * 0.4)}) >= 56
                  THEN ${'Bot behavior: ' + behavior.notes.slice(0, 2).join('; ')}
                  ELSE flag_reason END,
                updated_at = NOW()
              WHERE id = ${userId}
            `);
          }
        } catch (behaviorErr) {
          // Never block ad reward on analysis failure
        }
      });

      // ✅ All checks passed — atomically claim the session (only succeeds if it's
      // still 'pending'), which prevents a duplicate/resumed request racing this
      // one from also being rewarded for the same session.
      const [claimed] = await db.update(adSessions)
        .set({ status: 'used', usedAt: new Date(), backgroundEntered: bgEntered, backgroundDurationMs: bgDuration })
        .where(and(eq(adSessions.id, sessionId), eq(adSessions.status, 'pending')))
        .returning({ id: adSessions.id });
      if (!claimed) {
        return res.status(400).json({
          message: "Session already used. Please watch a new ad.",
          errorType: 'duplicate_session',
        });
      }
      adUserCooldowns.set(userKey, Date.now());
      console.log(`✅ Ad session valid for user ${userId}: adType=${serverAdType} bgDuration=${bgDuration}ms`);
      // ─────────────────────────────────────────────────────────────────────

      // Use the server-authoritative adType from pre-registration (never trust client field)
      const normalizedAdType = serverAdType;

      // Reward settings are still stored in the legacy Gold-unit scale;
      // convert them before recording or crediting the GRAM wallet.
      let adRewardUsd = 0;

      // Fetch all admin settings once and pick per-provider values
      const allAdminSettings = await db.select().from(adminSettings);
      const getAdSetting = (key: string, def: string) =>
        allAdminSettings.find((s: any) => s.settingKey === key)?.settingValue || def;

      const defaultLimit = normalizedAdType === 'adsgram' ? '40' : normalizedAdType === 'monetag' || normalizedAdType === 'gigapub' ? '30' : '20';
      const DAILY_AD_LIMIT = parseInt(getAdSetting(`${normalizedAdType}_ad_limit`, defaultLimit));
      const defaultRewardUsd = normalizedAdType === 'adsgram' ? 0.0005 : normalizedAdType === 'monetag' || normalizedAdType === 'gigapub' ? 0.0003 : 0.0002;
      const explicitUsdReward = allAdminSettings.find((s: any) => s.settingKey === `${normalizedAdType}_reward_per_ad_usd`)?.settingValue;
      const rewardPerAdUsd = explicitUsdReward !== undefined && Number.isFinite(Number(explicitUsdReward))
        ? Number(explicitUsdReward)
        : defaultRewardUsd;
      const providerEnabled = getAdSetting(`${normalizedAdType}_enabled`, 'true') === 'true';

      if (!providerEnabled) {
        return res.status(403).json({
          message: `${normalizedAdType} ads are currently disabled by admin.`,
          errorType: 'provider_disabled',
        });
      }

      // Per-provider daily count — period-aware (resets at 12:00 AM IST and 12:00 PM IST)
      const now = new Date();
      const currentPeriod  = storage.getResetPeriod(now);
      const lastAdPeriod   = user.lastAdDate ? storage.getResetPeriod(new Date(user.lastAdDate as any)) : null;
      const isNewAdPeriod  = currentPeriod !== lastAdPeriod;

      let currentTypeWatched: number;
      if (normalizedAdType === 'adsgram') {
        // storage.incrementAdsWatched handles its own period reset; mirror that here for limit check
        currentTypeWatched = isNewAdPeriod ? 0 : (user.adsWatchedToday || 0);
      } else if (normalizedAdType === 'monetag') {
        currentTypeWatched = isNewAdPeriod ? 0 : ((user as any).monetagAdsWatchedToday || 0);
      } else if (normalizedAdType === 'gigapub') {
        currentTypeWatched = isNewAdPeriod ? 0 : ((user as any).gigapubAdsWatchedToday || 0);
      } else if (normalizedAdType === 'uslads') {
        currentTypeWatched = isNewAdPeriod ? 0 : ((user as any).usladsAdsWatchedToday || 0);
      } else {
        // Unknown provider — treat as fresh (no prior count to check against)
        currentTypeWatched = 0;
      }

      // Check per-provider daily limit
      if (currentTypeWatched >= DAILY_AD_LIMIT) {
        return res.status(429).json({
          message: `Daily limit reached (${DAILY_AD_LIMIT} ads/period for ${normalizedAdType}). Resets at 12:00 AM or 12:00 PM IST.`,
          limit: DAILY_AD_LIMIT,
          watched: currentTypeWatched,
          limitType: 'daily',
          adType: normalizedAdType,
        });
      }

      // New admin settings are stored as decimal GRAM; legacy Gold-unit values
      // are converted by the compatibility fallback above.
      adRewardUsd = rewardPerAdUsd;

      try {
        // Process reward with error handling to ensure success response
        // Capture the earning so we can reference its ID for referral commission tracking
        const adTypeDisplayNames: Record<string, string> = {
          adsgram:  ADSGRAM_AD_EARNING_DESCRIPTION,
          monetag:  'Monetag ad',
          gigapub:  'Gigapub ad',
          uslads:   'USL Ads ad',
        };
        const adDescription = adTypeDisplayNames[normalizedAdType] || `${normalizedAdType} ad`;
        const adWatchEarning = await storage.addEarning({
          userId,
          amount: adRewardUsd.toFixed(8),
          source: 'ad_watch',
          description: adDescription,
        });
        console.info('[AdReward] GRAM credited', { provider: normalizedAdType, amount: adRewardUsd, earningId: adWatchEarning.id });

        // Increment per-provider daily ads watched count (period-reset aware)
        if (normalizedAdType === 'adsgram') {
          await storage.incrementAdsWatched(userId); // handles period reset internally
        } else {
          const providerColumnMap: Record<string, string> = {
            monetag: 'monetag_ads_watched_today',
            gigapub: 'gigapub_ads_watched_today',
            uslads:  'uslads_ads_watched_today',
          };
          const col = providerColumnMap[normalizedAdType] || 'gigapub_ads_watched_today';
          // If this is a new reset period, start counter at 1; otherwise increment
          const newProviderCount = isNewAdPeriod ? 1 : (currentTypeWatched + 1);
          // Only this provider's own counter is touched. ads_watched /
          // ads_watched_today belong to AdsGram and are updated exclusively by
          // storage.incrementAdsWatched, so another network can never inflate
          // the AdsGram watch count.
          await db.execute(sql`
            UPDATE users SET
              ${sql.raw(col)} = ${newProviderCount},
              last_ad_date    = NOW(),
              updated_at      = NOW()
            WHERE id = ${userId}
          `);
        }

        // ── Increment Turnstile counter (backend-authoritative) ──────────────
        // Initialise threshold on first-ever claim (random 5–10 ads).
        // Counter is NOT reset here — it was reset when Turnstile was verified
        // above.  We only ever increment it; the reset happens upon verification.
        await db.execute(sql`
          UPDATE users SET
            ads_turnstile_count = COALESCE(ads_turnstile_count, 0) + 1,
            ads_turnstile_threshold = CASE
              WHEN COALESCE(ads_turnstile_threshold, 0) = 0
              THEN FLOOR(RANDOM() * 6 + 5)::integer
              ELSE ads_turnstile_threshold
            END,
            updated_at = NOW()
          WHERE id = ${userId}
        `);
        // ────────────────────────────────────────────────────────────────────


        // Check and activate referral bonuses
        try {
          const activatedReferrerIds = await storage.checkAndActivateReferralBonus(userId);
          // Push the updated GRAM/pending-bonus balance to a referrer whose friend just activated.
          for (const referrerId of activatedReferrerIds) {
            try {
              const referrerData = await storage.getUser(referrerId);
              sendRealtimeUpdate(referrerId, {
                type: 'balance_update',
                gramBalance: referrerData?.gramBalance,
                totalEarnings: referrerData?.totalEarnings,
              });
            } catch (_) {}
          }
        } catch (bonusError) {
          console.error("⚠️ Referral bonus processing failed (non-critical):", bonusError);
        }

        // Process the direct referral commission only. Level 2 is intentionally disabled.
        if (user.referredBy) {
          try {
            const l1Setting = await db.select().from(adminSettings).where(eq(adminSettings.settingKey, 'l1_commission_percent')).limit(1);
            const rawCommissionPercent = l1Setting[0]?.settingValue;
            const parsedCommissionPercent = rawCommissionPercent == null || rawCommissionPercent.trim() === '' ? 5 : Number(rawCommissionPercent);
            const commissionPercent = Number.isFinite(parsedCommissionPercent)
              ? Math.min(100, Math.max(0, parsedCommissionPercent))
              : 5;
            const l1Rate = commissionPercent / 100;
            const [activeReferral] = await db
              .select({ referrerId: referrals.referrerId })
              .from(referrals)
              .where(and(
                eq(referrals.refereeId, userId),
                inArray(referrals.status, ['completed', 'active']),
              ))
              .limit(1);
            const l1Referrer = activeReferral ? await storage.getUser(activeReferral.referrerId) : null;
            if (l1Referrer && !user.banned && l1Rate > 0) {
              const l1CommissionUsd = Math.ceil(adRewardUsd * l1Rate * 100000) / 100000;
              const credited = await db.transaction(async (tx) => {
                // Serialize on the original earning so retries/concurrent callbacks cannot pay twice.
                const [lockedEarning] = await tx
                  .select({ id: earnings.id, userId: earnings.userId, source: earnings.source })
                  .from(earnings)
                  .where(eq(earnings.id, adWatchEarning.id))
                  .for('update');
                if (!lockedEarning || lockedEarning.userId !== userId || lockedEarning.source !== 'ad_watch') return false;

                // Completed/active is a durable record of activation. Don't demote
                // historical active referrals when the current threshold changes.
                const [activeReferralRow] = await tx
                  .select({ id: referrals.id, refereeBanned: users.banned })
                  .from(referrals)
                  .innerJoin(users, eq(users.id, referrals.refereeId))
                  .where(and(
                    eq(referrals.referrerId, l1Referrer.id),
                    eq(referrals.refereeId, userId),
                    inArray(referrals.status, ['completed', 'active']),
                  ))
                  .limit(1);
                if (!activeReferralRow || activeReferralRow.refereeBanned === true) return false;

                const [alreadyCredited] = await tx
                  .select({ id: referralCommissions.id })
                  .from(referralCommissions)
                  .where(eq(referralCommissions.originalEarningId, adWatchEarning.id))
                  .limit(1);
                if (alreadyCredited) return false;

                await tx.insert(referralCommissions).values({
                  referrerId: l1Referrer.id,
                  referredUserId: userId,
                  originalEarningId: adWatchEarning.id,
                  commissionAmount: String(l1CommissionUsd),
                });
                await tx.update(users).set({
                  pendingReferralBonus: sql`COALESCE(${users.pendingReferralBonus}, 0) + ${l1CommissionUsd}`,
                  updatedAt: new Date(),
                }).where(eq(users.id, l1Referrer.id));
                return true;
              });

              if (credited) {
                await storage.creditPendingReferralBonus(l1Referrer.id);
                console.log(`💰 Direct referral commission: ${l1CommissionUsd} GRAM (${commissionPercent}%) → ${l1Referrer.id}`);
                try {
                  const l1Updated = await storage.getUser(l1Referrer.id);
                  sendRealtimeUpdate(l1Referrer.id, {
                    type: 'balance_update',
                    gramBalance: l1Updated?.gramBalance,
                    totalEarnings: l1Updated?.totalEarnings,
                  });
                } catch (_) {}
              }
            }
          } catch (commissionError) {
            console.error('⚠️ Direct referral commission failed (non-critical):', commissionError);
          }
        }
      } catch (earningError) {
        // SECURITY FIX: propagate the error so the outer catch returns HTTP 500 with no reward.
        // Silently swallowing here would acknowledge a reward that was never written to the DB.
        console.error("❌ Critical error adding earning — reward NOT granted:", earningError);
        throw earningError;
      }

      // Get updated balance (with fallback)
      let updatedUser = await storage.getUser(userId);
      if (!updatedUser) {
        updatedUser = user; // Fallback to original user data
      }
      // Use the per-provider column for the response counter
      const updatedTypeWatchedMap: Record<string, number | undefined> = {
        adsgram: updatedUser?.adsWatchedToday ?? undefined,
        monetag: (updatedUser as any)?.monetagAdsWatchedToday,
        gigapub: (updatedUser as any)?.gigapubAdsWatchedToday,
        uslads:  (updatedUser as any)?.usladsAdsWatchedToday,
      };
      const updatedTypeWatched: number =
        updatedTypeWatchedMap[normalizedAdType] ?? currentTypeWatched + 1;
      const newAdsWatched = updatedTypeWatched;

      // Send real-time update to user (non-blocking)
      try {
        sendRealtimeUpdate(userId, {
          type: 'balance_update',
          gramBalance: updatedUser?.gramBalance,
          amount: adRewardUsd.toFixed(8),
          message: 'Ad reward earned!',
          timestamp: new Date().toISOString()
        });
      } catch (wsError) {
        // WebSocket errors should not affect the response
        console.error("⚠️ WebSocket update failed (non-critical):", wsError);
      }

      // ALWAYS return success response to ensure reward notification shows
      const [finalUpdatedUser] = await db.select().from(users).where(eq(users.id, userId));
      res.json({
        success: true,
        rewardGRAM: adRewardUsd,
        currency: 'GRAM',
        rewardPercent: normalizedAdType === 'adsgram' ? adsgramRewardPercent : 100,
        newBalance: finalUpdatedUser.gramBalance,
        newUsdBalance: finalUpdatedUser.gramBalance,
        adsWatchedToday: finalUpdatedUser.adsWatchedToday,
        adType: normalizedAdType,
        adTypeWatchedToday: updatedTypeWatched,
      });
    } catch (error) {
      console.error("❌ Unexpected error in ad watch endpoint:", error);
      console.error("   Error details:", error instanceof Error ? error.message : String(error));
      console.error("   Stack trace:", error instanceof Error ? error.stack : 'N/A');
      // SECURITY FIX: Never silently reward on error. Returning a reward when the
      // actual DB write failed would credit users without a real earning record.
      res.status(500).json({
        success: false,
        message: "Reward processing failed. Please try again.",
        errorType: 'server_error',
      });
    }
  });

  app.get('/api/streak/check-membership', authenticateTelegram, async (req: any, res) => {
    try {
      const telegramId = req.user.user.telegram_id;
      const botToken = process.env.TELEGRAM_BOT_TOKEN;

      if (!botToken) {
        if (process.env.NODE_ENV === 'development') {
          return res.json({
            success: true,
            isMember: true,
            channelUsername: config.telegram.channelId,
            channelUrl: config.telegram.channelUrl,
            message: 'Development mode: membership check bypassed'
          });
        }

        console.error('❌ TELEGRAM_BOT_TOKEN not configured');
        return res.status(500).json({
          success: false,
          isMember: false,
          message: 'Channel verification is temporarily unavailable. Please try again later.',
          error_code: 'VERIFICATION_UNAVAILABLE'
        });
      }

      // Check membership for configured channel
      const isMember = await verifyChannelMembership(
        parseInt(telegramId),
        config.telegram.channelId,
        botToken
      );

      res.json({
        success: true,
        isMember,
        channelUsername: config.telegram.channelId,
        channelUrl: config.telegram.channelUrl
      });
    } catch (error) {
      console.error("Error checking channel membership:", error);
      res.json({
        success: false,
        isMember: false,
        message: 'Unable to verify channel membership. Please make sure you have joined the channel and try again.',
        error_code: 'VERIFICATION_ERROR'
      });
    }
  });

  // Streak claim endpoint (Claim Bonus - every 5 minutes, 1 Gold)
  app.post('/api/streak/claim', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const telegramId = req.user.user.telegram_id;
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const isDevMode = process.env.NODE_ENV === 'development';

      // Skip channel verification in development mode
      if (!isDevMode) {
        // Verify channel membership before allowing claim
        if (botToken) {
          const isMember = await verifyChannelMembership(
            parseInt(telegramId),
            config.telegram.channelId,
            botToken
          );

          if (!isMember) {
            return res.status(403).json({
              success: false,
              message: 'Please join our Telegram channel first to claim your bonus.',
              requiresChannelJoin: true,
              channelUsername: config.telegram.channelId,
              channelUrl: config.telegram.channelUrl
            });
          }
        } else {
          return res.status(500).json({
            success: false,
            message: 'Channel verification is temporarily unavailable. Please try again later.',
            error_code: 'VERIFICATION_UNAVAILABLE'
          });
        }
      }

      const result = await storage.updateUserStreak(userId);

      if (parseFloat(result.rewardEarned) === 0) {
        return res.status(400).json({
          success: false,
          message: 'Please wait 5 minutes before claiming again!'
        });
      }

      sendRealtimeUpdate(userId, {
        type: 'streak_reward',
        amount: result.rewardEarned,
        message: '✅ Bonus claimed!',
        timestamp: new Date().toISOString()
      });

      res.json({
        success: true,
        newStreak: result.newStreak,
        rewardEarned: result.rewardEarned,
        isBonusDay: result.isBonusDay,
        message: 'Bonus claimed successfully'
      });
    } catch (error) {
      console.error("Error processing bonus claim:", error);
      res.status(500).json({ message: "Failed to claim bonus" });
    }
  });

  // ─── Home page Daily Rewards: Check-In & Mystery Gift ──────────────────────
  // Both reset on a 12-hour schedule: 06:30 UTC and 18:30 UTC.
  const getResetPeriod = () => getResetPeriodKey();
  
  const utcDayKey = (d: Date | string | null | undefined) =>
    d ? new Date(d).toISOString().slice(0, 10) : null;

  // Admin-settings lookup helper for the Daily Rewards endpoints
  const getAdminSetting = async (key: string, defaultValue: string): Promise<string> => {
    try {
      const rows = await db.select().from(adminSettings).where(eq(adminSettings.settingKey, key));
      return rows[0]?.settingValue || defaultValue;
    } catch {
      return defaultValue;
    }
  };
  const getUsdAdminReward = async (usdKey: string, fallbackUsd: number): Promise<number> => {
    const explicit = await getAdminSetting(usdKey, '');
    if (explicit !== '') {
      const amount = Number(explicit);
      return Number.isFinite(amount) && amount >= 0 ? amount : fallbackUsd;
    }
    return fallbackUsd;
  };

  // Atomically consume a pre-registered ad session for a reward claim (inside
  // the caller's transaction). The session must be registered before the ad,
  // belong to this user + context, remain pending, be fresh, and be old enough
  // to plausibly contain an ad view. AdsGram additionally requires one
  // background/minimize event; Monetag sessions are verified by S2S callback.
  const consumeRewardAdSession = async (
    tx: any, userId: string, body: any, context: 'daily_checkin' | 'mystery_box' | 'promo_code',
  ): Promise<boolean | 'pending'> => {
    const sessionId = body?.sessionId;
    if (!sessionId || typeof sessionId !== 'string' || sessionId.length < 10) return false;
    const bgEntered = body?.backgroundEntered === true;
    const bgDuration = typeof body?.backgroundDuration === 'number' ? Math.max(0, body.backgroundDuration) : 0;

    const [session] = await tx
      .select({ adType: adSessions.adType, registeredAt: adSessions.registeredAt })
      .from(adSessions)
      .where(and(
        eq(adSessions.id, sessionId),
        eq(adSessions.userId, userId),
        eq(adSessions.context, context),
        eq(adSessions.status, 'pending'),
      ))
      .limit(1);

    if (!session) return false;
    const adsgramUsesSdkCompletion = session.adType === 'adsgram'
      && ['ads_watch', 'promo_code', 'daily_checkin', 'mystery_box'].includes(context);
    if (!hasTrustedRewardCallback(session.adType) && !adsgramUsesSdkCompletion) return false;
    if (session.adType === 'adsgram' && (!bgEntered || bgDuration < ADSGRAM_MIN_BACKGROUND_MS)) {
      return false;
    }

    const [providerCallback] = await tx
      .select({ id: adRewardCallbacks.id })
      .from(adRewardCallbacks)
      .where(and(
        eq(adRewardCallbacks.provider, session.adType),
        eq(adRewardCallbacks.sessionId, sessionId),
      ))
      .limit(1);
    if (!providerCallback) return 'pending';

    const consumed = await tx
      .update(adSessions)
      .set({ status: 'used', usedAt: new Date(), backgroundEntered: bgEntered, backgroundDurationMs: bgDuration })
      .where(and(
        eq(adSessions.id, sessionId),
        eq(adSessions.userId, userId),
        eq(adSessions.context, context),
        eq(adSessions.status, 'pending'),
        sql`registered_at >= NOW() - make_interval(secs => ${AD_SESSION_MAX_AGE_MS / 1000})`,
      ))
      .returning({ id: adSessions.id });
    return consumed.length > 0;
  };

  // POST /api/daily-checkin — once per UTC day, credits GRAM. Requires a
  // server-verified ad session (registered via /api/ads/register-session
  // with context 'daily_checkin' before the ad was shown).
  app.post('/api/daily-checkin', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      const nameTagCheck = await verifyDailyCheckinNameTag(String(userId));
      if (!nameTagCheck.ok) {
        return res.status(nameTagCheck.status).json({
          message: nameTagCheck.error,
          error: nameTagCheck.error,
          requiresNameTag: nameTagCheck.requiresNameTag,
        });
      }

      const periodKey = getCheckinDayKey();
      if (user.dailyCheckinClaimed && normalizeCheckinDayKey(user.dailyCheckinLastClaimDate || user.dailyTasksDate) === periodKey) {
        return res.status(400).json({ message: "Daily check-in already claimed for this period" });
      }

      const reward = 0.005;

      const outcome = await db.transaction(async (tx) => {
        const adVerified = await consumeRewardAdSession(tx, userId, req.body, 'daily_checkin');
        if (adVerified === 'pending') return { error: 'provider_verification_pending' as const };
        if (!adVerified) return { error: 'ad_not_verified' as const };

        // Atomic claim + credit — only succeeds if not already claimed today
        const updated = await tx
          .update(users)
          .set({
            dailyCheckinClaimed: true,
            dailyTasksDate: new Date(),
            lastResetPeriod: periodKey,
            dailyCheckinLastClaimDate: new Date(),
            gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${reward}`,
            totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${reward}`,
            totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${reward}`,
            updatedAt: new Date(),
          })
          .where(and(
            eq(users.id, userId),
            sql`NOT (daily_checkin_claimed = true AND daily_checkin_last_claim_date IS NOT NULL AND DATE(daily_checkin_last_claim_date AT TIME ZONE 'Asia/Kolkata') = ${periodKey})`,
          ))
          .returning({ gramBalance: users.gramBalance });
        if (updated.length === 0) return { error: 'already_claimed' as const };

        await tx.insert(transactions).values({
          userId,
          amount: reward.toFixed(4),
          type: 'addition',
          source: 'mission_daily_checkin',
          description: 'Daily check-in GRAM reward',
        });

        const [earning] = await tx.insert(earnings).values({
          userId,
          amount: reward.toFixed(4),
          source: 'mission_daily_checkin',
          description: 'Daily check-in GRAM reward',
          currency: 'GRAM',
        }).returning({ id: earnings.id });

        return { gramBalance: updated[0].gramBalance, earningId: earning.id };
      });

      if ('error' in outcome) {
        if (outcome.error === 'provider_verification_pending') {
          return res.status(202).json({ success: false, pending: true, errorType: 'provider_verification_pending' });
        }
        if (outcome.error === 'ad_not_verified') {
          return res.status(400).json({
            message: "Please interact with ads.",
            errorType: 'ad_not_verified',
          });
        }
        return res.status(400).json({ message: "Daily check-in already claimed today" });
      }

      res.json({ success: true, reward, currency: 'GRAM', gramBalance: outcome.gramBalance });
    } catch (error) {
      console.error("Error processing daily check-in:", error);
      res.status(500).json({ message: "Failed to process daily check-in" });
    }
  });

  // POST /api/mystery-box — one GRAM reward per reset period.
  // Requires a server-verified ad session (context 'mystery_box').
  app.post('/api/mystery-box', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      const MYSTERY_CLAIM_LIMIT = 1;
      const periodKey = getResetPeriod();
      const claimsToday = (user.mysteryBoxPeriod === periodKey ||
        (user.mysteryBoxPeriod == null && user.lastResetPeriod === periodKey && (user.mysteryBoxCount || 0) > 0)) ? 1 : 0;

      if (claimsToday >= MYSTERY_CLAIM_LIMIT) {
        return res.status(400).json({ message: "Mystery Gift limit reached for this period", claimsToday });
      }

      const usdSetting = async (usdKey: string, fallbackUsd: number) => {
        const explicit = await getAdminSetting(usdKey, '');
        if (explicit !== '') return Math.max(0, Number(explicit) || 0);
        return fallbackUsd;
      };
      const minRewardGRAM = await usdSetting('mystery_box_min_reward_usd',  0.0001);
      const maxRewardGRAM = Math.max(minRewardGRAM, await usdSetting('mystery_box_max_reward_usd',  0.001));
      const rewardGRAM = Math.round((minRewardGRAM + Math.random() * (maxRewardGRAM - minRewardGRAM)) * 100000000) / 100000000;

      const outcome = await db.transaction(async (tx) => {
        const adVerified = await consumeRewardAdSession(tx, userId, req.body, 'mystery_box');
        if (adVerified === 'pending') return { error: 'provider_verification_pending' as const };
        if (!adVerified) return { error: 'ad_not_verified' as const };

        // Atomic counter + balance credit — guards against concurrent double-open.
        // Counter, balance, earning record, and transaction log commit together.
        const updated = await tx
          .update(users)
          .set({
            mysteryBoxDate: new Date(),
            mysteryBoxPeriod: periodKey,
            mysteryBoxCount: 1,
            gramBalance: sql`COALESCE(usd_balance, 0) + ${rewardGRAM}`,
            totalEarned: sql`COALESCE(total_earned, 0) + ${rewardGRAM}`,
            totalEarnings: sql`COALESCE(total_earnings, 0) + ${rewardGRAM}`,
            updatedAt: new Date(),
          })
          .where(and(
            eq(users.id, userId),
            sql`(mystery_box_period IS NULL AND NOT (last_reset_period = ${periodKey} AND COALESCE(mystery_box_count, 0) > 0) OR mystery_box_period != ${periodKey})`,
          ))
          .returning({ mysteryBoxCount: users.mysteryBoxCount, gramBalance: users.gramBalance });
        if (updated.length === 0) return { error: 'limit_reached' as const };

        await tx.insert(earnings).values({
          userId,
          amount: rewardGRAM.toFixed(8),
          source: 'mystery_box',
          description: 'Mystery Gift reward',
          currency: 'GRAM',
        });
        await tx.insert(transactions).values({
          userId,
          amount: rewardGRAM.toFixed(8),
          type: 'addition',
          source: 'mystery_box',
          description: 'Mystery Gift reward',
        });
        return { claimsToday: updated[0].mysteryBoxCount, newBalance: updated[0].gramBalance };
      });

      if ('error' in outcome) {
        if (outcome.error === 'provider_verification_pending') {
          return res.status(202).json({ success: false, pending: true, errorType: 'provider_verification_pending' });
        }
        if (outcome.error === 'ad_not_verified') {
          return res.status(400).json({
            message: "Please interact with ads.",
            errorType: 'ad_not_verified',
          });
        }
        return res.status(400).json({ message: "Mystery Gift can only be claimed once per reset period", claimsToday: 1 });
      }

      res.json({
        success: true,
        reward: rewardGRAM,
        rewardGRAM,
        currency: 'GRAM',
        claimsToday: outcome.claimsToday,
        newBalance: outcome.newBalance || '0',
      });
    } catch (error) {
      console.error("Error opening mystery box:", error);
      res.status(500).json({ message: "Failed to open mystery box" });
    }
  });




  // Legacy task eligibility endpoint removed - using daily tasks system only

  // User stats endpoint
  app.get('/api/user/stats', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const stats = await storage.getUserStats(userId);
      res.json(stats);
    } catch (error) {
      console.error("Error fetching user stats:", error);
      res.status(500).json({ message: "Failed to fetch user stats" });
    }
  });

  // Quests progress and one-time reward claims.
  // Quest rewards are persisted through transactions so the client can safely
  // render claim state without adding a second quest-specific table.
  type QuestReward = { target: number; kind: 'checkin' | 'ads' | 'social' | 'game'; usdAmount: number };
  const QUEST_TARGETS = [10, 50, 100, 300, 500, 1000, 2000, 3000, 5000, 10000, 15000, 20000, 25000, 30000, 50000];
  const QUEST_REWARDS: Record<string, QuestReward> = {};
  for (const target of QUEST_TARGETS) {
    QUEST_REWARDS[`game_${target}`] = { target, kind: 'game', usdAmount: target * 10 };
    QUEST_REWARDS[`ads_${target}`] = { target, kind: 'ads', usdAmount: target * 10 };
    QUEST_REWARDS[`social_${target}`] = { target, kind: 'social', usdAmount: target * 10 };
  }
  const QUEST_CHECKIN_REWARDS: Array<[number, number, number]> = [
    [1, 100, 1], [5, 500, 5], [10, 1000, 10], [15, 3000, 30], [20, 5000, 50],
    [25, 10000, 100], [35, 20000, 200], [40, 30000, 300], [45, 50000, 500],
    [50, 100000, 1000], [55, 150000, 1500], [60, 200000, 2000], [75, 250000, 2500],
    [80, 300000, 3000], [85, 500000, 5000],
  ];
  for (const [target, usdAmount] of QUEST_CHECKIN_REWARDS) {
    QUEST_REWARDS[`checkin_${target}`] = { target, kind: 'checkin', usdAmount };
  }

  app.get('/api/quests/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      if (!userId) return res.json({ success: true, claimedQuestIds: [], socialCompleted: 0, gameCompleted: 0, streak: 0 });
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });

      const claimedRows = await db.select({ source: transactions.source, metadata: transactions.metadata })
        .from(transactions)
        .where(and(
          eq(transactions.userId, userId),
          sql`(${transactions.source} LIKE 'quest_claim_%' OR ${transactions.metadata}->>'questId' IS NOT NULL)`,
        ));
      const claimedQuestIds = Array.from(new Set(
        claimedRows
          .flatMap((row) => {
            const source = String(row.source || '');
            const metadataQuestId = row.metadata && typeof row.metadata === 'object'
              ? String((row.metadata as Record<string, unknown>).questId || '')
              : '';
            return [
              source.startsWith('quest_claim_') ? source.slice('quest_claim_'.length) : '',
              metadataQuestId,
            ];
          })
          .filter(Boolean),
      ));

      const socialResult = await db.execute(sql`
        SELECT COUNT(*)::int AS count
        FROM task_clicks tc
        INNER JOIN advertiser_tasks at ON at.id = tc.task_id
        WHERE tc.publisher_id = ${userId}
          AND tc.claimed_at IS NOT NULL
          AND LOWER(COALESCE(at.task_type, '')) IN ('channel', 'social', 'partner')
      `);
      const gameResult = await db.execute(sql`
        SELECT COUNT(*)::int AS count
        FROM task_clicks tc
        INNER JOIN advertiser_tasks at ON at.id = tc.task_id
        WHERE tc.publisher_id = ${userId}
          AND tc.claimed_at IS NOT NULL
          AND LOWER(COALESCE(at.task_type, '')) IN ('bot', 'game')
      `);

      res.json({
        success: true,
        claimedQuestIds,
        socialCompleted: Number((socialResult.rows[0] as any)?.count || 0),
        gameCompleted: Number((gameResult.rows[0] as any)?.count || 0),
        streak: Number(user.dailyCheckinStreak || user.currentStreak || 0),
      });
    } catch (error) {
      console.error('Error fetching quest status:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch quest status' });
    }
  });

  app.post('/api/quests/claim', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      const questId = String(req.body?.questId || '');
      const quest = QUEST_REWARDS[questId];
      if (!userId || !quest) return res.status(400).json({ success: false, message: 'Invalid quest' });

      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });

      const alreadyClaimed = await db.select({ id: transactions.id })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.source, `quest_claim_${questId}`)))
        .limit(1);
      if (alreadyClaimed.length) return res.status(400).json({ success: false, message: 'Quest already claimed' });

      let progress = 0;
      if (quest.kind === 'checkin') progress = Number(user.dailyCheckinStreak || user.currentStreak || 0);
      if (quest.kind === 'ads') progress = Number(user.adsWatched || 0);
      if (quest.kind === 'social' || quest.kind === 'game') {
        const taskTypes = quest.kind === 'game' ? ['bot', 'game'] : ['channel', 'social', 'partner'];
        const taskResult = await db.execute(sql`
          SELECT COUNT(*)::int AS count
          FROM task_clicks tc
          INNER JOIN advertiser_tasks at ON at.id = tc.task_id
          WHERE tc.publisher_id = ${userId}
            AND tc.claimed_at IS NOT NULL
            AND LOWER(COALESCE(at.task_type, '')) IN (${sql.join(taskTypes.map((type) => sql`${type}`), sql`, `)})
        `);
        progress = Number((taskResult.rows[0] as any)?.count || 0);
      }
      if (progress < quest.target) return res.status(400).json({ success: false, message: 'Quest requirement not reached' });

      if (quest.usdAmount > 0) {
        await storage.addEarning({
          userId,
          amount: String(quest.usdAmount),
          source: 'quest_reward',
          description: `Quest reward: ${questId}`,
        });
      }
      await db.insert(transactions).values({
        userId,
        amount: String(quest.usdAmount),
        type: 'addition',
        source: `quest_claim_${questId}`,
        description: `Quest claimed: ${questId}`,
        metadata: { questId, usdAmount: quest.usdAmount },
      });

      res.json({ success: true, questId, usdReward: quest.usdAmount });
    } catch (error) {
      console.error('Error claiming quest:', error);
      res.status(500).json({ success: false, message: 'Failed to claim quest' });
    }
  });

  // Referral stats endpoint - auth removed to prevent popup spam on affiliates page
  app.get('/api/referrals/stats', authenticateTelegram, async (req: any, res) => {
    try {
      // Get userId from session or req.user (lenient check)
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        console.log('⚠️ Referral stats requested without session - sending empty response');
        return res.json({
          success: true,
          skipAuth: true,
          totalInvites: 0,
          successfulInvites: 0,
          totalStarEarned: 0
        });
      }
      let user = await storage.getUser(userId);
      if (Number(user?.pendingReferralBonus || 0) > 0) {
        await storage.creditPendingReferralBonus(userId);
        user = await storage.getUser(userId);
      }

      // ── Friend count: use users.referred_by as primary source of truth ──
      // Some users may be missing referrals-table rows, so count directly from users table
      let totalInvitesCount = 0;
      let successfulInvitesCount = 0;
      if (user?.referralCode) {
        // Total L1 friends: anyone whose referred_by = my referral code
        // We prioritize the users table as the primary source of truth for "counting"
        // because it captures the link even if the referrals-table row fails to insert.
        const totalFromUsers = await db
          .select({ count: sql<number>`COUNT(*)` })
          .from(users)
          .where(eq(users.referredBy, user.referralCode));
        
        const totalFromReferrals = await storage.getTotalInvitesCount(userId);
        
        // Take MAX of both counts to never under-count
        totalInvitesCount = Math.max(
          Number(totalFromUsers[0]?.count || 0),
          totalFromReferrals
        );

        // Active friends are referrals that completed the admin-configured activation threshold.
        successfulInvitesCount = await storage.getValidReferralCount(userId);
      } else {
        totalInvitesCount = await storage.getTotalInvitesCount(userId);
        successfulInvitesCount = await storage.getValidReferralCount(userId);
      }

      // Gold earned: sum L1 commissions only from earnings table
      // (L2 commissions excluded from display)
      const powCommissionsResult = await db.execute(sql`
        SELECT COALESCE(SUM(CAST(amount AS DECIMAL)), 0) AS total
        FROM earnings
        WHERE user_id = ${userId}
          AND source IN ('referral_commission', 'referral')
      `);
      const totalPowEarned = Number((powCommissionsResult.rows[0] as any)?.total || 0);
      const claimedMilestoneRows = await db.select({ source: transactions.source }).from(transactions).where(and(eq(transactions.userId, userId), sql`${transactions.source} LIKE 'referral_milestone_%'`));
      const claimedMilestones = Object.fromEntries(claimedMilestoneRows.map(row => [String(row.source).replace('referral_milestone_', ''), true]));

      res.json({
        totalInvites: totalInvitesCount,
        successfulInvites: successfulInvitesCount,
        totalClaimed: user?.totalClaimedReferralBonus || '0',
        totalReferralBonusEarned: (totalPowEarned + Number(user?.pendingReferralBonus || 0)).toString(),
        totalPowEarned,
        totalL1Earned: totalPowEarned,
        claimedMilestones,
        // legacy field kept for compatibility
        totalStarEarned: totalPowEarned,
      });
    } catch (error) {
      console.error("Error fetching referral stats:", error);
      res.status(500).json({ message: "Failed to fetch referral stats" });
    }
  });

  // Claim a referral milestone reward once the invite threshold is reached.
  app.post('/api/referrals/milestones/claim', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      const inviteTarget = Number(req.body?.inviteTarget);
      const milestones: Record<number, number> = { 10: 100, 50: 500, 100: 1000, 300: 3000, 500: 5000, 1000: 10000, 2000: 20000, 3000: 30000, 5000: 50000, 10000: 100000, 15000: 150000, 20000: 200000, 25000: 250000, 30000: 300000, 50000: 500000 };
      if (!userId || !milestones[inviteTarget]) return res.status(400).json({ error: 'Invalid milestone' });
      const user = await storage.getUser(userId);
      if (!user?.referralCode) return res.status(400).json({ error: 'Referral code not found' });
      const countResult = await db.select({ count: sql<number>`COUNT(*)` }).from(users).where(eq(users.referredBy, user.referralCode));
      const inviteCount = Number(countResult[0]?.count || 0);
      if (inviteCount < inviteTarget) return res.status(400).json({ error: 'Invite milestone not reached' });
      const source = `referral_milestone_${inviteTarget}`;
      const existing = await db.select({ id: transactions.id }).from(transactions).where(and(eq(transactions.userId, userId), eq(transactions.source, source))).limit(1);
      if (existing.length) return res.status(400).json({ error: 'Milestone already claimed' });
      const usdReward = milestones[inviteTarget];
      await db.update(users).set({ gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${usdReward}`, updatedAt: new Date() }).where(eq(users.id, userId));
      await db.update(userBalances).set({ balance: sql`COALESCE(${userBalances.balance}, 0) + ${usdReward}`, updatedAt: new Date() }).where(eq(userBalances.userId, userId));
      await db.insert(transactions).values({ userId, amount: String(usdReward), type: 'addition', source, description: `Referral milestone: ${inviteTarget} invites` });
      return res.json({ success: true, usdReward });
    } catch (error) {
      console.error('Error claiming referral milestone:', error);
      return res.status(500).json({ error: 'Failed to claim milestone' });
    }
  });
  // Get valid referral count (friends whose activation is already recorded)
  app.get('/api/referrals/valid-count', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id || req.session?.user?.user?.id;

      if (!userId) {
        return res.json({ validReferralCount: 0 });
      }

      const validCount = await storage.getValidReferralCount(userId);
      res.json({ validReferralCount: validCount });
    } catch (error) {
      console.error("Error fetching valid referral count:", error);
      res.status(500).json({ message: "Failed to fetch valid referral count" });
    }
  });

  // Withdrawal eligibility - check if user has watched enough ads for this withdrawal
  app.get('/api/withdrawal-eligibility', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        return res.json({ adsWatchedSinceLastWithdrawal: 0, canWithdraw: false });
      }

      // Get user's total ads watched
      const user = await storage.getUser(userId);
      if (!user) {
        return res.json({ adsWatchedSinceLastWithdrawal: 0, canWithdraw: false });
      }

      // Requirements reset from the most recent submitted withdrawal request,
      // not only after admin approval.
      const lastWithdrawal = await db
        .select({ createdAt: withdrawals.createdAt })
        .from(withdrawals)
        .where(and(
          eq(withdrawals.userId, userId),
          sql`COALESCE(LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))), '') != 'rejected'`
        ))
        .orderBy(desc(withdrawals.createdAt))
        .limit(1);

      // Get admin settings for withdrawal requirements
      const allSettings = await db.select().from(adminSettings);
      const getSetting = (key: string, defaultValue: string): string => {
        const setting = allSettings.find(s => s.settingKey === key);
        return setting?.settingValue || defaultValue;
      };

      const withdrawalAdRequirementEnabled = getSetting('withdrawal_ad_requirement_enabled', 'true') === 'true';
      const MINIMUM_ADS_FOR_WITHDRAWAL = parseInt(getSetting('minimum_ads_for_withdrawal', '100'));
      let adsWatchedSinceLastWithdrawal = 0;

      if (lastWithdrawal.length === 0) {
        // No previous withdrawal - count all rewarded ad watches from history.
        const [adsCountResult] = await db
          .select({ count: sql<number>`count(*)` })
          .from(earnings)
          .where(and(eq(earnings.userId, userId), eq(earnings.source, 'ad_watch')));
        adsWatchedSinceLastWithdrawal = Number(adsCountResult?.count || 0);
      } else {
        // Count ads watched since last withdrawal
        // We use the earnings table to count ads since the last withdrawal
        const lastWithdrawalDate = lastWithdrawal[0].createdAt || new Date(0);
        const adsCountResult = await db
          .select({ count: sql<number>`count(*)` })
          .from(earnings)
          .where(and(
            eq(earnings.userId, userId),
            eq(earnings.source, 'ad_watch'),
            gte(earnings.createdAt, lastWithdrawalDate)
          ));

        adsWatchedSinceLastWithdrawal = adsCountResult[0]?.count || 0;
      }

      // Task-completion requirement — lifetime count of advertiser tasks completed
      const withdrawalTaskRequirementEnabled = getSetting('withdrawal_task_requirement_enabled', 'true') === 'true';
      const MINIMUM_TASKS_FOR_WITHDRAWAL = parseInt(getSetting('minimum_tasks_for_withdrawal', '10'));
      const tasksCompletedResult = await db
        .select({ count: sql<number>`count(*)` })
        .from(taskClicks)
        .where(eq(taskClicks.publisherId, userId));
      const tasksCompleted = tasksCompletedResult[0]?.count || 0;

      // Invite requirement
      const withdrawalInviteRequirementEnabled = getSetting('withdrawal_invite_requirement_enabled', 'true') === 'true';
      const MINIMUM_INVITES_FOR_WITHDRAWAL = parseInt(getSetting('minimum_invites_for_withdrawal', '3'));
      const friendsInvited = await storage.getValidReferralCount(userId);

      // Calendar-day withdrawal limit; keep this identical to the request route.
      const maxWithdrawalsPerDay = Math.max(1, parseInt(getSetting('max_withdrawals_per_day', getSetting('maxWithdrawalsPerDay', '1')), 10) || 1);
      const periodStart = new Date();
      periodStart.setUTCHours(0, 0, 0, 0);

      const todayWithdrawals = await db
        .select({ count: sql<number>`count(*)` })
        .from(withdrawals)
        .where(and(
          eq(withdrawals.userId, userId),
          gte(withdrawals.createdAt, periodStart),
          sql`COALESCE(LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))), '') != 'rejected'`
        ));
      const todayCount = Number(todayWithdrawals[0]?.count ?? 0);

      const [pendingWithdrawal] = await db.select({ id: withdrawals.id }).from(withdrawals).where(and(
        eq(withdrawals.userId, userId),
        sql`COALESCE(LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))), '') IN ('pending', 'processing', 'under_review')`,
      )).limit(1);

      const canWithdraw =
        (!withdrawalAdRequirementEnabled || adsWatchedSinceLastWithdrawal >= MINIMUM_ADS_FOR_WITHDRAWAL) &&
        (!withdrawalTaskRequirementEnabled || tasksCompleted >= MINIMUM_TASKS_FOR_WITHDRAWAL) &&
        (!withdrawalInviteRequirementEnabled || friendsInvited >= MINIMUM_INVITES_FOR_WITHDRAWAL) &&
        (todayCount < maxWithdrawalsPerDay) && !pendingWithdrawal;

      res.json({
        adsWatchedSinceLastWithdrawal,
        canWithdraw,
        requiredAds: MINIMUM_ADS_FOR_WITHDRAWAL,
        adRequirementEnabled: withdrawalAdRequirementEnabled,
        tasksCompleted,
        requiredTasks: MINIMUM_TASKS_FOR_WITHDRAWAL,
        taskRequirementEnabled: withdrawalTaskRequirementEnabled,
        friendsInvited,
        requiredInvites: MINIMUM_INVITES_FOR_WITHDRAWAL,
        inviteRequirementEnabled: withdrawalInviteRequirementEnabled,
        todayWithdrawalCount: todayCount,
        maxWithdrawalsPerDay,
        pendingWithdrawal: Boolean(pendingWithdrawal),
      });
    } catch (error) {
      console.error("Error checking withdrawal eligibility:", error);
      res.status(500).json({ message: "Failed to check withdrawal eligibility" });
    }
  });

  // Search referral by code endpoint - auth removed to prevent popup spam on affiliates page
  app.get('/api/referrals/search/:code', referralSearchRateLimit, async (req: any, res) => {
    try {
      // Get userId from session or req.user (lenient check)
      const currentUserId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!currentUserId) {
        console.log('⚠️ Referral search requested without session - skipping');
        return res.status(404).json({ message: "Referral not found", skipAuth: true });
      }
      const searchCode = req.params.code;

      // Find user by referral code
      const referralUser = await storage.getUserByReferralCode(searchCode);

      if (!referralUser) {
        return res.status(404).json({ message: "Referral not found" });
      }

      // Check if this referral belongs to the current user
      const referralRelationship = await storage.getReferralByUsers(currentUserId, referralUser.id);

      if (!referralRelationship) {
        return res.status(403).json({ message: "This referral does not belong to you" });
      }

      // Get referral stats
      const referralEarnings = await storage.getUserStats(referralUser.id);
      const referralCount = await storage.getUserReferrals(referralUser.id);

      res.json({
        id: searchCode,
        earnedToday: referralEarnings.todayEarnings || "0.00",
        allTime: referralUser.totalEarned || "0.00",
        invited: referralCount.length,
        joinedAt: referralRelationship.createdAt
      });
    } catch (error) {
      console.error("Error searching referral:", error);
      res.status(500).json({ message: "Failed to search referral" });
    }
  });

  // Combined user history for the Withdraw page. Earnings and transactions
  // overlap for many reward types, so pair matching rows before returning them.
  app.get('/api/user/history', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const [earningRows, transactionRows, withdrawalRows, withdrawalOrdinalRows] = await Promise.all([
        db.select().from(earnings).where(eq(earnings.userId, userId)).orderBy(desc(earnings.createdAt)).limit(200),
        db.select().from(transactions).where(and(eq(transactions.userId, userId), eq(transactions.type, 'addition'))).orderBy(desc(transactions.createdAt)).limit(200),
        db.select({
          id: withdrawals.id,
          amount: withdrawals.amount,
          usdValue: withdrawals.usdValue,
          payoutCurrency: withdrawals.payoutCurrency,
          method: withdrawals.method,
          status: withdrawals.status,
          details: withdrawals.details,
          transactionHash: withdrawals.transactionHash,
          createdAt: withdrawals.createdAt,
        }).from(withdrawals).where(eq(withdrawals.userId, userId)).orderBy(desc(withdrawals.createdAt)).limit(200),
        // Number only this user's real payouts so pending or rejected
        // withdrawal requests never consume a # ordinal.
        db.select({ id: withdrawals.id }).from(withdrawals)
          .where(and(
            eq(withdrawals.userId, userId),
            sql`LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))) IN ('approved', 'paid', 'success', 'completed', 'successfull')`,
          ))
          .orderBy(asc(sql`COALESCE(${withdrawals.updatedAt}, ${withdrawals.createdAt}, 'epoch'::timestamp)`), asc(withdrawals.id)),
      ]);
      const withdrawalNumbers = new Map(withdrawalOrdinalRows.map((row, index) => [row.id, index + 1]));

      const history: any[] = earningRows.map((row) => ({
        id: `earning-${row.id}`,
        kind: 'earning',
        amount: row.amount,
        currency: row.currency || 'GRAM',
        source: row.source,
        description: row.description,
        createdAt: row.createdAt,
      }));
      const matchedEarningIds = new Set<number>();
      for (const row of transactionRows) {
        const earningId = Number((row.metadata as any)?.earningId);
        if (Number.isFinite(earningId) && earningId > 0 && earningRows.some((earning) => earning.id === earningId)) {
          matchedEarningIds.add(earningId);
          continue;
        }
        const transactionTime = row.createdAt ? new Date(row.createdAt).getTime() : 0;
        const match = earningRows.find((earning) => !matchedEarningIds.has(earning.id)
          && earning.source === row.source
          && Math.abs(Number(earning.amount) - Number(row.amount)) < 0.0000001
          && Boolean(earning.createdAt)
          && Math.abs(new Date(earning.createdAt || 0).getTime() - transactionTime) <= 60_000);
        if (match) {
          matchedEarningIds.add(match.id);
          continue;
        }
        const text = `${row.description || ''} ${(row.metadata as any)?.currency || (row.metadata as any)?.rewardType || ''}`;
        const currency = String((row.metadata as any)?.currency || (row.metadata as any)?.rewardType || (text.match(/\b(GRAM|GRAM|TON)\b/i)?.[1] ?? 'GRAM')).toUpperCase();
        history.push({
          id: `transaction-${row.id}`,
          kind: 'earning',
          amount: row.amount,
          currency,
          source: row.source,
          description: row.description,
          metadata: row.metadata,
          createdAt: row.createdAt,
        });
      }
      for (const row of withdrawalRows) {
        history.push({ ...row, kind: 'payout', source: 'withdrawal', withdrawalNumber: withdrawalNumbers.get(row.id) ?? null });
      }
      history.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      return res.json({ history });
    } catch (error) {
      console.error('Error fetching user history:', error);
      return res.status(500).json({ message: 'Failed to fetch history' });
    }
  });

  // Earnings history endpoint
  app.get('/api/earnings', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      if (req.query.category !== undefined) {
        const category = String(req.query.category || 'all').toLowerCase();
        const sourceGroups: Record<string, string[]> = {
          ads: ['ad_watch'],
          missions: [
            'mission_ad', 'task_completion', 'daily_task_completion', 'task_share', 'task_channel',
            'task_community', 'task_claim', 'gigapub_short_link', 'mission_daily_checkin',
            'mission_share_story', 'mission_share_referral', 'mission_check_for_updates', 'mission_name_tag', 'mission_referral_bio',
          ],
          friends: ['referral', 'referral_commission'],
        };
        if (category !== 'all' && !sourceGroups[category]) {
          return res.status(400).json({ message: 'Invalid earning category' });
        }

        const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
        const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
        const conditions = [eq(earnings.userId, userId)];
        if (category !== 'all') conditions.push(inArray(earnings.source, sourceGroups[category]));
        const where = and(...conditions);
        const [rows, countRows] = await Promise.all([
          db.select().from(earnings).where(where).orderBy(desc(earnings.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
          db.select({ total: sql<number>`COUNT(*)` }).from(earnings).where(where),
        ]);

        let historyRows: any[] = rows;
        if (category === 'friends' && rows.some((row) => row.source === 'referral_commission')) {
          const commissionRows = await db.select({
            id: referralCommissions.id,
            commissionAmount: referralCommissions.commissionAmount,
            createdAt: referralCommissions.createdAt,
            friendName: users.firstName,
            friendUsername: users.telegramUsername,
          }).from(referralCommissions)
            .innerJoin(users, eq(users.id, referralCommissions.referredUserId))
            .where(eq(referralCommissions.referrerId, userId))
            .orderBy(desc(referralCommissions.createdAt))
            .limit(1000);

          const matchedCommissionIds = new Set<string>();
          historyRows = rows.map((row) => {
            if (row.source !== 'referral_commission') return row;
            const rowTime = row.createdAt ? new Date(row.createdAt).getTime() : 0;
            const match = commissionRows
              .filter((candidate) => !matchedCommissionIds.has(candidate.id)
                && Boolean(candidate.createdAt)
                && Math.abs(Number(candidate.commissionAmount) - Number(row.amount)) < 0.0000001
                && Math.abs(new Date(candidate.createdAt || 0).getTime() - rowTime) <= 120000)
              .sort((a, b) => Math.abs(new Date(a.createdAt || 0).getTime() - rowTime) - Math.abs(new Date(b.createdAt || 0).getTime() - rowTime))[0];
            if (!match) return row;
            matchedCommissionIds.add(match.id);
            return { ...row, friendName: match.friendName || match.friendUsername || 'Friend', friendUsername: match.friendUsername || null };
          });
        }

        const total = Number(countRows[0]?.total || 0);
        return res.json({ earnings: historyRows, page, limit: pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
      }
      const limit = parseInt(req.query.limit as string) || 20;
      const userEarnings = await storage.getUserEarnings(userId, limit);
      res.json(userEarnings);
    } catch (error) {
      console.error("Error fetching earnings:", error);
      res.status(500).json({ message: "Failed to fetch earnings" });
    }
  });

  // Leaderboard (read-only): top earners by lifetime USD earned + caller's rank.
  app.get('/api/leaderboard', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const top = await db.select({
        id: users.id,
        firstName: users.firstName,
        displayName: users.displayName,
        username: users.username,
        profileImageUrl: users.profileImageUrl,
        totalEarned: users.totalEarned,
        level: users.level,
      }).from(users)
        .where(eq(users.banned, false))
        .orderBy(desc(users.totalEarned))
        .limit(20);
      const [me] = await db.select({ totalEarned: users.totalEarned }).from(users).where(eq(users.id, userId)).limit(1);
      const myAmount = Number(me?.totalEarned || 0);
      const [above] = await db.select({ count: sql<number>`COUNT(*)::int` }).from(users)
        .where(and(eq(users.banned, false), sql`${users.totalEarned} > ${myAmount}`));
      const rank = Number(above?.count || 0) + 1;
      let toPass: number | null = null;
      if (rank > 1) {
        const [next] = await db.select({ totalEarned: users.totalEarned }).from(users)
          .where(eq(users.banned, false))
          .orderBy(desc(users.totalEarned))
          .offset(rank - 2).limit(1);
        if (next) toPass = Math.max(0, Number(next.totalEarned || 0) - myAmount);
      }
      res.json({
        top: top.map((u: any) => ({
          id: u.id,
          name: u.displayName || u.firstName || u.username || 'User',
          profileImageUrl: u.profileImageUrl || null,
          totalEarned: Number(u.totalEarned || 0),
          level: u.level ?? 1,
          isMe: u.id === userId,
        })),
        me: { rank, totalEarned: myAmount, toPass },
      });
    } catch (error) {
      console.error("Error fetching leaderboard:", error);
      res.status(500).json({ message: "Failed to fetch leaderboard" });
    }
  });

  // ── Bonus Spin Wheel (admin-configurable, USD-only, server-validated caps) ──
  type SpinSegment = { label: string; type: 'cash' | 'miss' | 'extra_spin' | 'lucky'; amountUsd?: number; minUsd?: number; maxUsd?: number; weight: number; rarity: string; color: string };
  const SPIN_MAX_SEGMENT_USD = 0.10;
  const SPIN_MAX_EV_USD = 0.02;
  const SPIN_DEFAULT_SEGMENTS: SpinSegment[] = [
    { label: 'LUCKY', type: 'lucky', minUsd: 0.008, maxUsd: 0.10, weight: 2, rarity: 'LEGENDARY', color: '#f5c542' },
    { label: 'MISS', type: 'miss', weight: 20, rarity: 'COMMON', color: '#64748b' },
    { label: '$0.01', type: 'cash', amountUsd: 0.01, weight: 18, rarity: 'COMMON', color: '#5eead4' },
    { label: '$0.01', type: 'cash', amountUsd: 0.012, weight: 14, rarity: 'COMMON', color: '#f472b6' },
    { label: '$0.03', type: 'cash', amountUsd: 0.032, weight: 10, rarity: 'RARE', color: '#a3e635' },
    { label: '$0.05', type: 'cash', amountUsd: 0.048, weight: 7, rarity: 'RARE', color: '#a78bfa' },
    { label: '$0.10', type: 'cash', amountUsd: 0.10, weight: 5, rarity: 'RARE', color: '#38bdf8' },
    { label: '+1 SPIN', type: 'extra_spin', weight: 8, rarity: 'COMMON', color: '#fb923c' },
    { label: '$0.01', type: 'cash', amountUsd: 0.008, weight: 16, rarity: 'COMMON', color: '#fb7185' },
  ];

  function validateSpinSegments(raw: unknown): SpinSegment[] | null {
    let arr: any;
    try { arr = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
    if (!Array.isArray(arr) || arr.length < 3 || arr.length > 12) return null;
    const segs: SpinSegment[] = [];
    let totalWeight = 0;
    let evNumerator = 0;
    for (const s of arr) {
      if (!s || typeof s.label !== 'string' || !s.label.trim()) return null;
      const weight = Number(s.weight);
      if (!Number.isFinite(weight) || weight <= 0) return null;
      const rarity = typeof s.rarity === 'string' && s.rarity.trim() ? s.rarity.trim().toUpperCase().slice(0, 16) : 'COMMON';
      const color = typeof s.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : '#326B9C';
      const base = { label: s.label.trim().slice(0, 24), weight, rarity, color };
      if (s.type === 'miss') segs.push({ ...base, type: 'miss' });
      else if (s.type === 'extra_spin') segs.push({ ...base, type: 'extra_spin' });
      else if (s.type === 'lucky') {
        const minUsd = Number(s.minUsd); const maxUsd = Number(s.maxUsd);
        if (!Number.isFinite(minUsd) || !Number.isFinite(maxUsd) || minUsd < 0 || maxUsd <= minUsd || maxUsd > SPIN_MAX_SEGMENT_USD) return null;
        segs.push({ ...base, type: 'lucky', minUsd, maxUsd });
        evNumerator += weight * ((minUsd + maxUsd) / 2);
      } else if (s.type === 'cash') {
        const amountUsd = Number(s.amountUsd);
        if (!Number.isFinite(amountUsd) || amountUsd <= 0 || amountUsd > SPIN_MAX_SEGMENT_USD) return null;
        segs.push({ ...base, type: 'cash', amountUsd });
        evNumerator += weight * amountUsd;
      } else return null;
      totalWeight += weight;
    }
    if (totalWeight <= 0 || evNumerator / totalWeight > SPIN_MAX_EV_USD) return null;
    return segs;
  }

  async function getSpinConfig() {
    const rows = await db.select({ settingKey: adminSettings.settingKey, settingValue: adminSettings.settingValue })
      .from(adminSettings)
      .where(inArray(adminSettings.settingKey, ['spin_enabled', 'spin_free_per_day', 'spin_bonus_on_referral', 'spin_segments_json']));
    const map = new Map(rows.map((r: any) => [r.settingKey, r.settingValue]));
    const clampInt = (v: string | undefined, dflt: number, max: number) => {
      const n = parseInt(String(v ?? ''), 10);
      return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : dflt;
    };
    const segments = validateSpinSegments(map.get('spin_segments_json')) ?? SPIN_DEFAULT_SEGMENTS;
    return {
      enabled: String(map.get('spin_enabled') ?? 'false').trim() === 'true',
      freePerDay: clampInt(map.get('spin_free_per_day'), 1, 3),
      bonusOnReferral: clampInt(map.get('spin_bonus_on_referral'), 0, 1),
      segments,
    };
  }

  async function ensureSpinRow(userId: string, grant: number) {
    const spinDate = getResetPeriodKey();
    await db.insert(bonusSpins)
      .values({ userId, spinDate, granted: grant, used: 0 })
      .onConflictDoNothing({ target: [bonusSpins.userId, bonusSpins.spinDate] });
    const [row] = await db.select().from(bonusSpins)
      .where(and(eq(bonusSpins.userId, userId), eq(bonusSpins.spinDate, spinDate))).limit(1);
    return row;
  }

  async function spinDailyGrant(userId: string, cfg: Awaited<ReturnType<typeof getSpinConfig>>) {
    let grant = cfg.freePerDay;
    if (cfg.bonusOnReferral > 0) {
      const [ref] = await db.select({ id: referrals.id }).from(referrals)
        .where(and(eq(referrals.referrerId, userId), inArray(referrals.status, ['completed', 'active']))).limit(1);
      if (ref) grant += cfg.bonusOnReferral;
    }
    return grant;
  }

  app.get('/api/bonus/spin/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getSpinConfig();
      const row = cfg.enabled ? await ensureSpinRow(userId, await spinDailyGrant(userId, cfg)) : null;
      const spinsLeft = row ? Math.max(0, row.granted - row.used) : 0;
      const jackpotMax = Math.max(0, ...cfg.segments.map(s => s.type === 'cash' ? (s.amountUsd ?? 0) : s.type === 'lucky' ? (s.maxUsd ?? 0) : 0));
      res.json({
        success: true,
        enabled: cfg.enabled,
        spinsLeft,
        jackpotMax,
        segments: cfg.segments.map(({ label, type, rarity, color, amountUsd, minUsd, maxUsd }) => ({ label, type, rarity, color, amountUsd, minUsd, maxUsd })),
      });
    } catch (error) {
      console.error("Error fetching spin status:", error);
      res.status(500).json({ success: false, message: "Failed to load bonus wheel" });
    }
  });

  app.post('/api/bonus/spin', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getSpinConfig();
      if (!cfg.enabled) return res.status(403).json({ success: false, message: "Bonus wheel is turned off" });
      const spinDate = getResetPeriodKey();
      const outcome = await db.transaction(async (tx) => {
        await tx.insert(bonusSpins)
          .values({ userId, spinDate, granted: await spinDailyGrant(userId, cfg), used: 0 })
          .onConflictDoNothing({ target: [bonusSpins.userId, bonusSpins.spinDate] });
        const [row] = await tx.select().from(bonusSpins)
          .where(and(eq(bonusSpins.userId, userId), eq(bonusSpins.spinDate, spinDate)))
          .for('update').limit(1);
        if (!row) return { error: 'spin_unavailable' as const };
        if (row.used >= row.granted) return { error: 'no_spins_left' as const };

        const totalWeight = cfg.segments.reduce((s, x) => s + x.weight, 0);
        let pick = Math.random() * totalWeight;
        let segmentIndex = 0;
        for (let i = 0; i < cfg.segments.length; i++) {
          pick -= cfg.segments[i].weight;
          if (pick <= 0) { segmentIndex = i; break; }
          if (i === cfg.segments.length - 1) segmentIndex = i;
        }
        const seg = cfg.segments[segmentIndex];
        let amount = 0;
        if (seg.type === 'cash') amount = seg.amountUsd ?? 0;
        else if (seg.type === 'lucky') amount = Math.round(((seg.minUsd ?? 0) + Math.random() * ((seg.maxUsd ?? 0) - (seg.minUsd ?? 0))) * 100000000) / 100000000;
        amount = Math.round(amount * 100000000) / 100000000;

        if (amount > 0) {
          await tx.update(users).set({
            gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${amount}`,
            totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${amount}`,
            totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${amount}`,
            updatedAt: new Date(),
          }).where(eq(users.id, userId));
          await tx.insert(earnings).values({
            userId,
            amount: amount.toFixed(8),
            source: 'bonus_spin',
            description: `Bonus wheel: ${seg.label}`,
            currency: 'GRAM',
          });
          await tx.insert(userNotifications).values({ userId, type: 'spin_win', title: `Bonus wheel: +${amount.toFixed(2)} DOGS`, body: seg.label });
        }
        const granted = row.granted + (seg.type === 'extra_spin' ? 1 : 0);
        await tx.update(bonusSpins)
          .set({ used: row.used + 1, granted, updatedAt: new Date() })
          .where(eq(bonusSpins.id, row.id));
        return { segmentIndex, label: seg.label, type: seg.type, amountUsd: amount, spinsLeft: granted - (row.used + 1) };
      });
      if ('error' in outcome) {
        return res.status(outcome.error === 'no_spins_left' ? 409 : 500).json({ success: false, message: outcome.error === 'no_spins_left' ? "No spins left today" : "Bonus wheel unavailable" });
      }
      res.json({ success: true, ...outcome });
    } catch (error) {
      console.error("Error spinning bonus wheel:", error);
      res.status(500).json({ success: false, message: "Spin failed, please try again" });
    }
  });

  // ── Boosters (fixed USD bonus model; progress from verified ad_watch earnings) ──
  type BoosterDef = { key: string; label: string; description: string; adsRequired: number; bonusUsd: number; durationHours: number };
  const BOOSTER_MAX_BONUS_USD = 0.10;
  const BOOSTER_DEFAULTS: BoosterDef[] = [
    { key: 'surge', label: 'Surge', description: 'A quick lift — bank 3 rewarded ads for a bonus.', adsRequired: 3, bonusUsd: 0.02, durationHours: 4 },
    { key: 'overdrive', label: 'Overdrive', description: 'More value, for one extra ad.', adsRequired: 4, bonusUsd: 0.032, durationHours: 4 },
    { key: 'hyperdrive', label: 'Hyperdrive', description: 'The strongest bonus, and it runs twice as long.', adsRequired: 5, bonusUsd: 0.06, durationHours: 8 },
    { key: 'allday', label: 'All-day session', description: 'One bonus for a full day of watching.', adsRequired: 5, bonusUsd: 0.04, durationHours: 24 },
  ];

  function validateBoosters(raw: unknown): BoosterDef[] | null {
    let arr: any;
    try { arr = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
    if (!Array.isArray(arr) || arr.length < 1 || arr.length > 8) return null;
    const seen = new Set<string>();
    const out: BoosterDef[] = [];
    for (const b of arr) {
      if (!b || typeof b.key !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(b.key) || seen.has(b.key)) return null;
      seen.add(b.key);
      const adsRequired = parseInt(String(b.adsRequired), 10);
      const bonusUsd = Number(b.bonusUsd);
      const durationHours = parseInt(String(b.durationHours), 10);
      if (!Number.isFinite(adsRequired) || adsRequired < 1 || adsRequired > 20) return null;
      if (!Number.isFinite(bonusUsd) || bonusUsd <= 0 || bonusUsd > BOOSTER_MAX_BONUS_USD) return null;
      if (!Number.isFinite(durationHours) || durationHours < 1 || durationHours > 24) return null;
      out.push({
        key: b.key,
        label: typeof b.label === 'string' && b.label.trim() ? b.label.trim().slice(0, 32) : b.key,
        description: typeof b.description === 'string' ? b.description.trim().slice(0, 160) : '',
        adsRequired, bonusUsd, durationHours,
      });
    }
    return out;
  }

  async function getBoostersConfig() {
    const rows = await db.select({ settingKey: adminSettings.settingKey, settingValue: adminSettings.settingValue })
      .from(adminSettings)
      .where(inArray(adminSettings.settingKey, ['boosters_enabled', 'boosters_json']));
    const map = new Map(rows.map((r: any) => [r.settingKey, r.settingValue]));
    return {
      enabled: String(map.get('boosters_enabled') ?? 'false').trim() === 'true',
      boosts: validateBoosters(map.get('boosters_json')) ?? BOOSTER_DEFAULTS,
    };
  }

  async function boosterProgress(userId: string, cycleStart: Date) {
    const [row] = await db.select({ c: sql<number>`COUNT(*)::int` }).from(earnings)
      .where(and(eq(earnings.userId, userId), eq(earnings.source, 'ad_watch'), gte(earnings.createdAt, cycleStart)));
    return Number(row?.c || 0);
  }

  app.get('/api/boosters/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getBoostersConfig();
      if (!cfg.enabled) return res.json({ success: true, enabled: false, boosts: [], selectedKey: null });
      const rows = await db.select().from(userBoosters).where(eq(userBoosters.userId, userId));
      const byKey = new Map(rows.map((r: any) => [r.boostKey, r]));
      const selected = rows.find((r: any) => r.selected) ?? null;
      const boosts = await Promise.all(cfg.boosts.map(async (b) => {
        const row: any = byKey.get(b.key);
        const isSelected = !!row?.selected;
        const progress = isSelected && row ? await boosterProgress(userId, row.cycleStartedAt) : 0;
        return { ...b, progress: Math.min(progress, b.adsRequired), selected: isSelected, creditedAt: row?.creditedAt ?? null, lastAdAt: row?.lastAdAt ?? null };
      }));
      let todayBonus = 0;
      const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
      const [sumRow] = await db.select({ s: sql<string>`COALESCE(SUM(amount),0)` }).from(earnings)
        .where(and(eq(earnings.userId, userId), eq(earnings.source, 'booster_bonus'), gte(earnings.createdAt, startOfToday)));
      todayBonus = Number(sumRow?.s || 0);
      res.json({ success: true, enabled: true, boosts, selectedKey: selected?.boostKey ?? null, todayBonusUsd: todayBonus });
    } catch (error) {
      console.error("Error fetching boosters:", error);
      res.status(500).json({ success: false, message: "Failed to load boosters" });
    }
  });

  app.post('/api/boosters/select', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getBoostersConfig();
      if (!cfg.enabled) return res.status(403).json({ success: false, message: "Boosters are turned off" });
      const key = String(req.body?.boostKey || '');
      if (!cfg.boosts.some(b => b.key === key)) return res.status(400).json({ success: false, message: "Unknown booster" });
      await db.transaction(async (tx) => {
        await tx.update(userBoosters).set({ selected: false, updatedAt: new Date() }).where(eq(userBoosters.userId, userId));
        const [existing] = await tx.select().from(userBoosters)
          .where(and(eq(userBoosters.userId, userId), eq(userBoosters.boostKey, key))).limit(1);
        if (existing) {
          await tx.update(userBoosters).set({ selected: true, updatedAt: new Date() }).where(eq(userBoosters.id, existing.id));
        } else {
          await tx.insert(userBoosters).values({ userId, boostKey: key, selected: true, cycleStartedAt: new Date() });
        }
      });
      res.json({ success: true, selectedKey: key });
    } catch (error) {
      console.error("Error selecting booster:", error);
      res.status(500).json({ success: false, message: "Could not select booster" });
    }
  });

  app.post('/api/boosters/evaluate', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getBoostersConfig();
      if (!cfg.enabled) return res.json({ success: true, enabled: false, creditedBonusUsd: 0 });
      const result = await db.transaction(async (tx) => {
        const [row] = await tx.select().from(userBoosters)
          .where(and(eq(userBoosters.userId, userId), eq(userBoosters.selected, true)))
          .for('update').limit(1);
        if (!row) return { creditedBonusUsd: 0 };
        const def = cfg.boosts.find(b => b.key === row.boostKey);
        if (!def) return { creditedBonusUsd: 0 };
        const countRow = await tx.select({ c: sql<number>`COUNT(*)::int` }).from(earnings)
          .where(and(eq(earnings.userId, userId), eq(earnings.source, 'ad_watch'), gte(earnings.createdAt, row.cycleStartedAt)));
        const progress = Number(countRow[0]?.c || 0);
        const [lastAd] = await tx.select({ createdAt: earnings.createdAt }).from(earnings)
          .where(and(eq(earnings.userId, userId), eq(earnings.source, 'ad_watch'), gte(earnings.createdAt, row.cycleStartedAt)))
          .orderBy(desc(earnings.createdAt)).limit(1);
        // Already credited for the current cycle? (credit sets cycleStartedAt = creditedAt,
        // so a fresh cycle after a credit has cycleStartedAt >= creditedAt and may earn again.)
        const alreadyCreditedThisCycle = !!row.creditedAt && new Date(row.cycleStartedAt).getTime() < new Date(row.creditedAt).getTime();
        // 24h hold: partial progress expires if the last ad is older than 24h.
        if (!alreadyCreditedThisCycle && progress > 0 && progress < def.adsRequired && lastAd?.createdAt && Date.now() - new Date(lastAd.createdAt).getTime() > 24 * 3600 * 1000) {
          await tx.update(userBoosters).set({ cycleStartedAt: new Date(), lastAdAt: null, updatedAt: new Date() }).where(eq(userBoosters.id, row.id));
          return { creditedBonusUsd: 0 };
        }
        if (progress >= def.adsRequired && !alreadyCreditedThisCycle) {
          const amount = Math.round(def.bonusUsd * 100000000) / 100000000;
          await tx.update(users).set({
            gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${amount}`,
            totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${amount}`,
            totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${amount}`,
            updatedAt: new Date(),
          }).where(eq(users.id, userId));
          await tx.insert(earnings).values({ userId, amount: amount.toFixed(8), source: 'booster_bonus', description: `Booster bonus: ${def.label}`, currency: 'GRAM' });
          await tx.insert(userNotifications).values({ userId, type: 'booster', title: `Booster complete: ${def.label}`, body: `+${amount.toFixed(2)} DOGS credited to your balance.` });
          await tx.update(userBoosters).set({ creditedAt: new Date(), lastAdAt: lastAd?.createdAt ?? null, cycleStartedAt: new Date(), updatedAt: new Date() }).where(eq(userBoosters.id, row.id));
          return { creditedBonusUsd: amount, boostKey: def.key };
        }
        if (lastAd?.createdAt && (!row.lastAdAt || new Date(lastAd.createdAt).getTime() !== new Date(row.lastAdAt).getTime())) {
          await tx.update(userBoosters).set({ lastAdAt: lastAd.createdAt, updatedAt: new Date() }).where(eq(userBoosters.id, row.id));
        }
        return { creditedBonusUsd: 0 };
      });
      res.json({ success: true, enabled: true, ...result });
    } catch (error) {
      console.error("Error evaluating booster:", error);
      res.status(500).json({ success: false, message: "Could not check booster progress" });
    }
  });

  // ── XP / Levels / Achievements / Notifications (lazy evaluation, USD-only) ──
  // XP is derived from lifetime earning counters and watermarked in users.xp on
  // each status call, so no existing earning path needs modification. Level-up
  // and achievement rewards are credited exactly once (unique rows + tx locks).
  type XpConfig = {
    enabled: boolean; perAd: number; perTask: number; perCheckin: number; perReferral: number;
    thresholds: number[];
    levelRewards: Array<{ level: number; usd: number }>;
    achievements: Array<{ key: string; label: string; metric: string; target: number; rewardUsd: number }>;
  };
  const XP_DEFAULT_THRESHOLDS: number[] = (() => {
    const out: number[] = []; let v = 180;
    for (let i = 0; i < 20; i++) { out.push(Math.round(v)); v *= 1.5; }
    return out;
  })();
  const XP_DEFAULT_LEVEL_REWARDS = Array.from({ length: 20 }, (_, i) => ({ level: i + 2, usd: Math.min(0.40, 0.08 + i * 0.02) }));
  const XP_DEFAULT_ACHIEVEMENTS: XpConfig['achievements'] = [
    { key: 'first_ad', label: 'First Ad', metric: 'ads_watched', target: 1, rewardUsd: 0.02 },
    { key: 'ads_10', label: '10 Ads Watched', metric: 'ads_watched', target: 10, rewardUsd: 0.04 },
    { key: 'ads_100', label: '100 Ads Watched', metric: 'ads_watched', target: 100, rewardUsd: 0.12 },
    { key: 'first_task', label: 'First Task', metric: 'tasks_completed', target: 1, rewardUsd: 0.02 },
    { key: 'checkin_7', label: '7-Day Streak', metric: 'checkin_days', target: 7, rewardUsd: 0.08 },
    { key: 'first_referral', label: 'First Referral', metric: 'referrals_active', target: 1, rewardUsd: 0.08 },
    { key: 'referrals_10', label: '10 Referrals', metric: 'referrals_active', target: 10, rewardUsd: 0.20 },
    { key: 'first_withdrawal', label: 'First Withdrawal', metric: 'withdrawals_completed', target: 1, rewardUsd: 0.08 },
  ];
  const XP_TASK_SOURCES = ['mission_ad', 'task_completion', 'daily_task_completion', 'task_share', 'task_channel', 'task_community', 'task_claim', 'gigapub_short_link', 'mission_daily_checkin', 'mission_share_story', 'mission_share_referral', 'mission_check_for_updates', 'mission_name_tag', 'mission_referral_bio'];
  const XP_METRICS = new Set(['ads_watched', 'tasks_completed', 'checkin_days', 'referrals_active', 'withdrawals_completed', 'total_earned_usd']);

  function validateThresholds(raw: unknown): number[] | null {
    let arr: any;
    try { arr = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
    if (!Array.isArray(arr) || arr.length < 1 || arr.length > 50) return null;
    const out = arr.map((v: any) => parseInt(String(v), 10));
    if (out.some((n: number) => !Number.isFinite(n) || n <= 0 || n > 10000000)) return null;
    for (let i = 1; i < out.length; i++) if (out[i] <= out[i - 1]) return null;
    return out;
  }
  function validateLevelRewards(raw: unknown): XpConfig['levelRewards'] | null {
    let arr: any;
    try { arr = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
    if (!Array.isArray(arr) || arr.length < 1 || arr.length > 99) return null;
    const seen = new Set<number>(); const out: XpConfig['levelRewards'] = [];
    for (const r of arr) {
      const level = parseInt(String(r?.level), 10); const usd = Number(r?.usd);
      if (!Number.isFinite(level) || level < 2 || level > 100 || seen.has(level)) return null;
      if (!Number.isFinite(usd) || usd < 0 || usd > 0.40) return null;
      seen.add(level); out.push({ level, usd });
    }
    return out.sort((a, b) => a.level - b.level);
  }
  function validateAchievements(raw: unknown): XpConfig['achievements'] | null {
    let arr: any;
    try { arr = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
    if (!Array.isArray(arr) || arr.length < 1 || arr.length > 50) return null;
    const seen = new Set<string>(); const out: XpConfig['achievements'] = [];
    for (const a of arr) {
      if (!a || typeof a.key !== 'string' || !/^[a-z0-9_-]{1,64}$/.test(a.key) || seen.has(a.key)) return null;
      seen.add(a.key);
      const target = Number(a.target); const rewardUsd = Number(a.rewardUsd);
      if (!XP_METRICS.has(String(a.metric))) return null;
      if (!Number.isFinite(target) || target <= 0) return null;
      if (!Number.isFinite(rewardUsd) || rewardUsd <= 0 || rewardUsd > 0.40) return null;
      out.push({ key: a.key, label: typeof a.label === 'string' && a.label.trim() ? a.label.trim().slice(0, 64) : a.key, metric: String(a.metric), target, rewardUsd });
    }
    return out;
  }

  async function getXpConfig(): Promise<XpConfig> {
    const rows = await db.select({ settingKey: adminSettings.settingKey, settingValue: adminSettings.settingValue })
      .from(adminSettings)
      .where(inArray(adminSettings.settingKey, ['xp_enabled', 'xp_per_ad', 'xp_per_task', 'xp_per_checkin', 'xp_per_referral_active', 'level_thresholds_json', 'level_rewards_json', 'achievements_json']));
    const map = new Map(rows.map((r: any) => [r.settingKey, r.settingValue]));
    const num = (k: string, dflt: number) => {
      const n = Number(map.get(k));
      return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : dflt;
    };
    return {
      enabled: String(map.get('xp_enabled') ?? 'false').trim() === 'true',
      perAd: num('xp_per_ad', 1),
      perTask: num('xp_per_task', 5),
      perCheckin: num('xp_per_checkin', 10),
      perReferral: num('xp_per_referral_active', 25),
      thresholds: validateThresholds(map.get('level_thresholds_json')) ?? XP_DEFAULT_THRESHOLDS,
      levelRewards: validateLevelRewards(map.get('level_rewards_json')) ?? XP_DEFAULT_LEVEL_REWARDS,
      achievements: validateAchievements(map.get('achievements_json')) ?? XP_DEFAULT_ACHIEVEMENTS,
    };
  }

  async function creditUsd(tx: any, userId: string, amount: number, source: string, description: string) {
    const amt = Math.round(amount * 100000000) / 100000000;
    if (amt <= 0) return amt;
    await tx.update(users).set({
      gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${amt}`,
      totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${amt}`,
      totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${amt}`,
      updatedAt: new Date(),
    }).where(eq(users.id, userId));
    await tx.insert(earnings).values({ userId, amount: amt.toFixed(8), source, description, currency: 'GRAM' });
    return amt;
  }

  async function notifyUser(tx: any, userId: string, type: string, title: string, body = '') {
    await tx.insert(userNotifications).values({ userId, type, title, body });
  }

  function levelFromXp(xp: number, thresholds: number[]) {
    let level = 1;
    for (const t of thresholds) if (xp >= t) level += 1;
    return level;
  }

  app.get('/api/xp/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getXpConfig();
      if (!cfg.enabled) return res.json({ success: true, enabled: false });

      const payload = await db.transaction(async (tx) => {
        const [u] = await tx.select({ xp: users.xp, level: users.level, totalEarned: users.totalEarned }).from(users).where(eq(users.id, userId)).for('update').limit(1);
        if (!u) return null;
        const countWhere = (cond: any) => tx.select({ c: sql<number>`COUNT(*)::int` }).from(earnings).where(cond);
        const [adC] = await countWhere(and(eq(earnings.userId, userId), eq(earnings.source, 'ad_watch')));
        const [taskC] = await countWhere(and(eq(earnings.userId, userId), inArray(earnings.source, XP_TASK_SOURCES)));
        const [checkinC] = await countWhere(and(eq(earnings.userId, userId), eq(earnings.source, 'mission_daily_checkin')));
        const [refC] = await tx.select({ c: sql<number>`COUNT(*)::int` }).from(referrals)
          .where(and(eq(referrals.referrerId, userId), inArray(referrals.status, ['completed', 'active'])));
        const [wdC] = await tx.select({ c: sql<number>`COUNT(*)::int` }).from(withdrawals)
          .where(and(eq(withdrawals.userId, userId), sql`LOWER(${withdrawals.status}) IN ('paid','completed','approved')`));

        const metrics: Record<string, number> = {
          ads_watched: Number(adC?.c || 0),
          tasks_completed: Number(taskC?.c || 0),
          checkin_days: Number(checkinC?.c || 0),
          referrals_active: Number(refC?.c || 0),
          withdrawals_completed: Number(wdC?.c || 0),
          total_earned_usd: Number(u.totalEarned || 0),
        };
        const computedXp = Math.round(
          metrics.ads_watched * cfg.perAd +
          metrics.tasks_completed * cfg.perTask +
          metrics.checkin_days * cfg.perCheckin +
          metrics.referrals_active * cfg.perReferral,
        );
        const storedXp = Math.max(0, Number((u as any).xp || 0));
        const newXp = Math.max(storedXp, computedXp);
        const oldLevel = Math.max(1, Number(u.level || 1));
        const newLevel = Math.max(oldLevel, levelFromXp(newXp, cfg.thresholds));

        let creditedThisTx = 0;
        if (newLevel > oldLevel) {
          for (let lvl = oldLevel + 1; lvl <= newLevel; lvl++) {
            const def = cfg.levelRewards.find(r => r.level === lvl);
            if (!def || def.usd <= 0) continue;
            const inserted = await tx.insert(userLevelRewards)
              .values({ userId, level: lvl, amountUsd: def.usd.toFixed(8) })
              .onConflictDoNothing({ target: [userLevelRewards.userId, userLevelRewards.level] })
              .returning({ id: userLevelRewards.id });
            if (inserted.length) {
              creditedThisTx += await creditUsd(tx, userId, def.usd, 'level_up', `Level ${lvl} reward`);
              await notifyUser(tx, userId, 'level_up', `Level ${lvl} reached`, `+${def.usd.toFixed(2)} DOGS credited to your balance.`);
            }
          }
        }
        metrics.total_earned_usd += creditedThisTx;

        for (const def of cfg.achievements) {
          if ((metrics[def.metric] ?? 0) < def.target) continue;
          const inserted = await tx.insert(userAchievements)
            .values({ userId, achievementKey: def.key, rewardUsd: def.rewardUsd.toFixed(8) })
            .onConflictDoNothing({ target: [userAchievements.userId, userAchievements.achievementKey] })
            .returning({ id: userAchievements.id });
          if (inserted.length) {
            creditedThisTx += await creditUsd(tx, userId, def.rewardUsd, 'achievement', `Achievement: ${def.label}`);
            await notifyUser(tx, userId, 'achievement', `Achievement unlocked: ${def.label}`, `+${def.rewardUsd.toFixed(2)} DOGS credited to your balance.`);
          }
        }
        metrics.total_earned_usd += 0; // achievement credits counted above via creditedThisTx for display totals

        if (newXp !== storedXp || newLevel !== oldLevel) {
          await tx.update(users).set({ xp: newXp, level: newLevel, updatedAt: new Date() }).where(eq(users.id, userId));
        }
        return { xp: newXp, level: newLevel, metrics, creditedThisTx };
      });

      if (!payload) return res.status(404).json({ success: false, message: "User not found" });
      const [unlockedRows, levelRows] = await Promise.all([
        db.select({ achievementKey: userAchievements.achievementKey }).from(userAchievements).where(eq(userAchievements.userId, userId)),
        db.select({ level: userLevelRewards.level, amountUsd: userLevelRewards.amountUsd }).from(userLevelRewards).where(eq(userLevelRewards.userId, userId)),
      ]);
      const unlocked = new Set(unlockedRows.map((r: any) => r.achievementKey));
      const claimedLevels = new Set(levelRows.map((r: any) => Number(r.level)));
      const thresholds = cfg.thresholds;
      const level = payload.level;
      const currentThreshold = level >= 2 ? thresholds[level - 2] : 0;
      const nextThreshold = thresholds[level - 1] ?? null;
      res.json({
        success: true,
        enabled: true,
        xp: payload.xp,
        level,
        xpIntoLevel: Math.max(0, payload.xp - (currentThreshold ?? 0)),
        xpForNext: nextThreshold != null ? Math.max(0, nextThreshold - (currentThreshold ?? 0)) : null,
        nextLevelAt: nextThreshold,
        creditedThisCallUsd: payload.creditedThisTx,
        levelRewards: cfg.levelRewards.map(r => ({ level: r.level, usd: r.usd, claimed: claimedLevels.has(r.level) })),
        achievements: cfg.achievements.map(a => ({
          ...a,
          current: a.metric === 'total_earned_usd' ? payload.metrics[a.metric] : (payload.metrics[a.metric] ?? 0),
          unlocked: unlocked.has(a.key),
        })),
      });
    } catch (error) {
      console.error("Error evaluating XP:", error);
      res.status(500).json({ success: false, message: "Failed to load progress" });
    }
  });

  app.get('/api/notifications', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '30'), 10) || 30));
      const rows = await db.select().from(userNotifications)
        .where(eq(userNotifications.userId, userId))
        .orderBy(desc(userNotifications.createdAt)).limit(limit);
      const [unread] = await db.select({ c: sql<number>`COUNT(*)::int` }).from(userNotifications)
        .where(and(eq(userNotifications.userId, userId), eq(userNotifications.isRead, false)));
      res.json({ success: true, notifications: rows, unreadCount: Number(unread?.c || 0) });
    } catch (error) {
      console.error("Error fetching notifications:", error);
      res.status(500).json({ success: false, message: "Failed to load notifications" });
    }
  });

  app.post('/api/notifications/read', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const id = req.body?.id ? String(req.body.id) : null;
      if (id) {
        await db.update(userNotifications).set({ isRead: true })
          .where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId)));
      } else {
        await db.update(userNotifications).set({ isRead: true })
          .where(and(eq(userNotifications.userId, userId), eq(userNotifications.isRead, false)));
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error marking notifications read:", error);
      res.status(500).json({ success: false, message: "Failed to update notifications" });
    }
  });

  app.post('/api/profile/update', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const updates: Record<string, any> = { updatedAt: new Date() };
      if (req.body?.displayName !== undefined) {
        const name = String(req.body.displayName ?? '').trim();
        if (name === '') updates.displayName = null;
        else {
          if (name.length > 40 || !/^[\p{L}][\p{L}\s.'-]*$/u.test(name)) {
            return res.status(400).json({ success: false, message: "Display name must be 1-40 letters, spaces, dots, apostrophes or hyphens." });
          }
          updates.displayName = name.slice(0, 64);
        }
      }
      if (req.body?.displayPhotoUrl !== undefined) {
        const url = String(req.body.displayPhotoUrl ?? '').trim();
        if (url === '') updates.displayPhotoUrl = null;
        else {
          if (url.length > 500) return res.status(400).json({ success: false, message: "Photo URL is too long." });
          let parsed: URL;
          try { parsed = new URL(url); } catch { return res.status(400).json({ success: false, message: "Photo URL must be a valid https URL." }); }
          if (parsed.protocol !== 'https:') return res.status(400).json({ success: false, message: "Photo URL must be a valid https URL." });
          updates.displayPhotoUrl = url;
        }
      }
      if (Object.keys(updates).length <= 1) return res.status(400).json({ success: false, message: "Nothing to update" });
      await db.update(users).set(updates).where(eq(users.id, userId));
      res.json({ success: true });
    } catch (error) {
      console.error("Error updating profile:", error);
      res.status(500).json({ success: false, message: "Failed to update profile" });
    }
  });

  // ── Shop: TON-purchased plans with capped USD accrual claims ──
  type ShopPlan = { key: string; label: string; kind: 'rig' | 'pack' | 'forever' | 'membership'; thsLabel?: string; durationDays: number | null; priceTon: number; dailyUsdRate: number; purchaseBonusPct: number; perks: string[] };
  const SHOP_DEFAULT_PLANS: ShopPlan[] = [
    { key: 'starter_rig', label: 'Starter Rig', kind: 'rig', thsLabel: '3.0 TH/s', durationDays: 7, priceTon: 0.2, dailyUsdRate: 0.04, purchaseBonusPct: 0, perks: [] },
    { key: 'turbo_pack', label: 'Turbo Pack', kind: 'pack', durationDays: 30, priceTon: 1, dailyUsdRate: 0.16, purchaseBonusPct: 5, perks: [] },
    { key: 'burst_pack', label: 'Burst Pack', kind: 'pack', durationDays: 30, priceTon: 2, dailyUsdRate: 0.24, purchaseBonusPct: 7, perks: [] },
    { key: 'pro_miner', label: 'Pro Miner', kind: 'rig', thsLabel: '21 TH/s', durationDays: 90, priceTon: 4, dailyUsdRate: 0.32, purchaseBonusPct: 7, perks: [] },
    { key: 'omega_pack', label: 'Omega Pack', kind: 'pack', durationDays: 30, priceTon: 3, dailyUsdRate: 0.36, purchaseBonusPct: 9, perks: [] },
    { key: 'forever_miner', label: 'Forever Miner', kind: 'forever', thsLabel: '20 TH/s', durationDays: null, priceTon: 10, dailyUsdRate: 0.40, purchaseBonusPct: 8, perks: ['Runs forever. No renewals.'] },
    { key: 'member_30', label: 'Premium Membership', kind: 'membership', durationDays: 30, priceTon: 2.5, dailyUsdRate: 0, purchaseBonusPct: 0, perks: ['Premium badge on your account', 'Priority rewards label'] },
  ];
  const SHOP_KINDS = new Set(['rig', 'pack', 'forever', 'membership']);

  function validateShopPlans(raw: unknown): ShopPlan[] | null {
    let arr: any;
    try { arr = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
    if (!Array.isArray(arr) || arr.length < 1 || arr.length > 12) return null;
    const seen = new Set<string>();
    const out: ShopPlan[] = [];
    for (const p of arr) {
      if (!p || typeof p.key !== 'string' || !/^[a-z0-9_-]{1,64}$/.test(p.key) || seen.has(p.key)) return null;
      seen.add(p.key);
      if (!SHOP_KINDS.has(String(p.kind))) return null;
      const priceTon = Number(p.priceTon);
      const dailyUsdRate = Number(p.dailyUsdRate ?? 0);
      const purchaseBonusPctRaw = Number(p.purchaseBonusPct ?? 0);
      const durationDays = p.durationDays == null ? null : parseInt(String(p.durationDays), 10);
      if (!Number.isFinite(priceTon) || priceTon <= 0 || priceTon > 1000) return null;
      if (!Number.isFinite(dailyUsdRate) || dailyUsdRate < 0 || dailyUsdRate > 2) return null;
      if (!Number.isFinite(purchaseBonusPctRaw) || purchaseBonusPctRaw < 0 || purchaseBonusPctRaw > 50) return null;
      if (dailyUsdRate * (1 + purchaseBonusPctRaw / 100) > 2) return null;
      if (durationDays !== null && (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650)) return null;
      if (p.kind === 'forever' && durationDays !== null) return null;
      if (p.kind !== 'forever' && durationDays === null) return null;
      const perks = Array.isArray(p.perks) ? p.perks.filter((x: any) => typeof x === 'string').map((x: string) => x.slice(0, 120)).slice(0, 8) : [];
      out.push({
        key: p.key,
        label: typeof p.label === 'string' && p.label.trim() ? p.label.trim().slice(0, 48) : p.key,
        kind: p.kind,
        thsLabel: typeof p.thsLabel === 'string' && p.thsLabel.trim() ? p.thsLabel.trim().slice(0, 24) : undefined,
        durationDays,
        priceTon,
        dailyUsdRate,
        purchaseBonusPct: purchaseBonusPctRaw,
        perks,
      });
    }
    return out;
  }

  async function getShopConfig() {
    const rows = await db.select({ settingKey: adminSettings.settingKey, settingValue: adminSettings.settingValue })
      .from(adminSettings)
      .where(inArray(adminSettings.settingKey, ['shop_enabled', 'shop_plans_json', 'shop_per_user_daily_cap_usd', 'shop_global_daily_cap_usd']));
    const map = new Map(rows.map((r: any) => [r.settingKey, r.settingValue]));
    const cap = (k: string, dflt: number, max: number) => {
      const n = Number(map.get(k));
      return Number.isFinite(n) && n > 0 && n <= max ? n : dflt;
    };
    return {
      enabled: String(map.get('shop_enabled') ?? 'false').trim() === 'true',
      plans: validateShopPlans(map.get('shop_plans_json')) ?? SHOP_DEFAULT_PLANS,
      perUserDailyCapUsd: cap('shop_per_user_daily_cap_usd', 0.80, 4),
      globalDailyCapUsd: cap('shop_global_daily_cap_usd', 200, 100000),
    };
  }

  function planView(p: ShopPlan) {
    const effectiveRate = Math.round(p.dailyUsdRate * (1 + p.purchaseBonusPct / 100) * 100000000) / 100000000;
    return { ...p, effectiveRate };
  }

  app.get('/api/shop/catalogue', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getShopConfig();
      if (!cfg.enabled) return res.json({ success: true, enabled: false, plans: [], activePlans: [] });
      const now = new Date();
      const rows = await db.select().from(userPlans).where(eq(userPlans.userId, userId));
      const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
      const [todayRow] = await db.select({ s: sql<string>`COALESCE(SUM(amount),0)` }).from(earnings)
        .where(and(eq(earnings.userId, userId), eq(earnings.source, 'shop_accrual'), gte(earnings.createdAt, startOfToday)));
      const activePlans = rows.filter((r: any) => !r.endsAt || new Date(r.endsAt) > now).map((r: any) => {
        const plan = cfg.plans.find(p => p.key === r.planKey);
        const effectiveRate = Number(r.effectiveRate || 0);
        const elapsedDays = Math.max(0, (now.getTime() - new Date(r.lastClaimAt).getTime()) / 86400000);
        const remainingDays = r.endsAt ? Math.max(0, (new Date(r.endsAt).getTime() - now.getTime()) / 86400000) : null;
        const accrued = effectiveRate * (remainingDays == null ? elapsedDays : Math.min(elapsedDays, remainingDays));
        return {
          planKey: r.planKey,
          label: plan?.label ?? r.planKey,
          kind: plan?.kind ?? 'rig',
          effectiveRate,
          endsAt: r.endsAt ?? null,
          lastClaimAt: r.lastClaimAt,
          accruedUsd: Math.round(accrued * 100000000) / 100000000,
          remainingDays: remainingDays == null ? null : Math.round(remainingDays * 10) / 10,
        };
      });
      res.json({
        success: true,
        enabled: true,
        plans: cfg.plans.map(planView),
        activePlans,
        perUserDailyCapUsd: cfg.perUserDailyCapUsd,
        globalDailyCapUsd: cfg.globalDailyCapUsd,
        claimedTodayUsd: Number(todayRow?.s || 0),
        hasMembership: activePlans.some((p: any) => p.kind === 'membership'),
        tonBalance: Number((await db.select({ tonBalance: users.tonBalance }).from(users).where(eq(users.id, userId)).limit(1))[0]?.tonBalance || 0),
      });
    } catch (error) {
      console.error("Error fetching shop catalogue:", error);
      res.status(500).json({ success: false, message: "Failed to load shop" });
    }
  });

  app.post('/api/shop/purchase', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getShopConfig();
      if (!cfg.enabled) return res.status(403).json({ success: false, message: "Shop is turned off" });
      const planKey = String(req.body?.planKey || '');
      const plan = cfg.plans.find(p => p.key === planKey);
      if (!plan) return res.status(400).json({ success: false, message: "Unknown plan" });
      const result = await db.transaction(async (tx) => {
        const [u] = await tx.select({ tonBalance: users.tonBalance }).from(users).where(eq(users.id, userId)).for('update').limit(1);
        if (!u) return { error: 'user_not_found' as const };
        const balance = Number(u.tonBalance || 0);
        if (balance < plan.priceTon) return { error: 'insufficient_ton' as const, needed: plan.priceTon, balance };
        const now = new Date();
        const existing = await tx.select().from(userPlans)
          .where(and(eq(userPlans.userId, userId), eq(userPlans.planKey, plan.key))).for('update');
        const activeExisting = existing.find((r: any) => !r.endsAt || new Date(r.endsAt) > now);
        if (plan.durationDays == null && activeExisting) return { error: 'already_active' as const };
        await tx.update(users).set({ tonBalance: (balance - plan.priceTon).toFixed(8), updatedAt: now }).where(eq(users.id, userId));
        const effectiveRate = Math.round(plan.dailyUsdRate * (1 + plan.purchaseBonusPct / 100) * 100000000) / 100000000;
        if (activeExisting && plan.durationDays != null && activeExisting.endsAt) {
          const newEnd = new Date(new Date(activeExisting.endsAt).getTime() + plan.durationDays * 86400000);
          await tx.update(userPlans).set({ endsAt: newEnd, priceTon: (Number(activeExisting.priceTon) + plan.priceTon).toFixed(8) }).where(eq(userPlans.id, activeExisting.id));
        } else {
          await tx.insert(userPlans).values({
            userId, planKey: plan.key, priceTon: plan.priceTon.toFixed(8), dailyUsdRate: plan.dailyUsdRate.toFixed(8), effectiveRate: effectiveRate.toFixed(8),
            endsAt: plan.durationDays == null ? null : new Date(now.getTime() + plan.durationDays * 86400000),
            lastClaimAt: now,
          });
        }
        await tx.insert(userNotifications).values({ userId, type: 'shop_purchase', title: `Activated: ${plan.label}`, body: `${plan.priceTon} TON spent. Daily accrual ${effectiveRate.toFixed(2)} DOGS.` });
        return { ok: true as const, effectiveRate };
      });
      if ('error' in result) {
        if (result.error === 'insufficient_ton') return res.status(402).json({ success: false, message: `Not enough TON (need ${result.needed}, you have ${result.balance}). Deposit TON first.` });
        if (result.error === 'already_active') return res.status(409).json({ success: false, message: "This forever plan is already active." });
        return res.status(500).json({ success: false, message: "Purchase failed" });
      }
      res.json({ success: true, message: `Activated ${plan.label}`, effectiveRate: result.effectiveRate });
    } catch (error) {
      console.error("Error purchasing plan:", error);
      res.status(500).json({ success: false, message: "Purchase failed" });
    }
  });

  app.post('/api/shop/claim', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const cfg = await getShopConfig();
      if (!cfg.enabled) return res.status(403).json({ success: false, message: "Shop is turned off" });
      const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
      const result = await db.transaction(async (tx) => {
        const [globalRow] = await tx.select({ s: sql<string>`COALESCE(SUM(amount),0)` }).from(earnings)
          .where(and(eq(earnings.source, 'shop_accrual'), gte(earnings.createdAt, startOfToday)));
        const globalToday = Number(globalRow?.s || 0);
        if (globalToday >= cfg.globalDailyCapUsd) return { error: 'global_cap' as const, globalToday };
        const [userRow] = await tx.select({ s: sql<string>`COALESCE(SUM(amount),0)` }).from(earnings)
          .where(and(eq(earnings.userId, userId), eq(earnings.source, 'shop_accrual'), gte(earnings.createdAt, startOfToday)));
        let userRemaining = Math.max(0, cfg.perUserDailyCapUsd - Number(userRow?.s || 0));
        let globalRemaining = Math.max(0, cfg.globalDailyCapUsd - globalToday);
        const now = new Date();
        const rows = await tx.select().from(userPlans)
          .where(and(eq(userPlans.userId, userId), sql`(${userPlans.endsAt} IS NULL OR ${userPlans.endsAt} > ${now})`))
          .for('update');
        let totalCredited = 0;
        for (const row of rows as any[]) {
          const rate = Number(row.effectiveRate || 0);
          if (rate <= 0) continue;
          const elapsedDays = Math.max(0, (now.getTime() - new Date(row.lastClaimAt).getTime()) / 86400000);
          const remainingDays = row.endsAt ? Math.max(0, (new Date(row.endsAt).getTime() - now.getTime()) / 86400000) : elapsedDays;
          const claimableDays = Math.min(elapsedDays, remainingDays);
          let due = Math.round(rate * claimableDays * 100000000) / 100000000;
          due = Math.min(due, userRemaining, globalRemaining);
          if (due <= 0) continue;
          const creditedDays = due / rate;
          totalCredited += await creditUsd(tx, userId, due, 'shop_accrual', `Plan accrual: ${row.planKey}`);
          userRemaining -= due; globalRemaining -= due;
          await tx.update(userPlans).set({ lastClaimAt: new Date(new Date(row.lastClaimAt).getTime() + creditedDays * 86400000) }).where(eq(userPlans.id, row.id));
        }
        if (totalCredited > 0) await notifyUser(tx, userId, 'shop_accrual', `Plan rewards claimed`, `+${totalCredited.toFixed(2)} DOGS credited.`);
        return { creditedUsd: totalCredited };
      });
      if ('error' in result) return res.status(429).json({ success: false, message: "Daily plan payout cap reached. Try again tomorrow." });
      res.json({ success: true, creditedUsd: result.creditedUsd });
    } catch (error) {
      console.error("Error claiming plan accrual:", error);
      res.status(500).json({ success: false, message: "Claim failed" });
    }
  });

  // ── Live market data (server-proxied, cached; never faked on failure) ──
  const marketCache = new Map<string, { at: number; data: any }>();
  async function cachedMarketFetch(key: string, ttlMs: number, url: string, parse: (j: any) => any) {
    const hit = marketCache.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.data;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const r = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(`upstream ${r.status}`);
      const data = parse(await r.json());
      marketCache.set(key, { at: Date.now(), data });
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/market/prices', authenticateTelegram, async (req: any, res) => {
    try {
      const rows = await cachedMarketFetch('prices', 120_000,
        'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=kaspa,bitcoin,ethereum,usd-coin,binancecoin,dogs-2&price_change_percentage=24h',
        (j: any) => (Array.isArray(j) ? j : []).map((c: any) => ({
          id: c.id, name: c.name, symbol: String(c.symbol || '').toUpperCase(),
          rank: c.market_cap_rank ?? null,
          priceUsd: Number(c.current_price || 0),
          change24h: Number(c.price_change_percentage_24h || 0),
        })));
      res.json({ success: true, coins: rows, fetchedAt: new Date().toISOString() });
    } catch (error) {
      console.error("Market prices unavailable:", error);
      res.status(502).json({ success: false, message: "Market data unavailable" });
    }
  });

  app.get('/api/market/chart', authenticateTelegram, async (req: any, res) => {
    try {
      const range = String(req.query.range || '1D').toUpperCase();
      const daysMap: Record<string, number> = { '1D': 1, '7D': 7, '30D': 30, '90D': 90 };
      const days = daysMap[range] ?? 1;
      const points = await cachedMarketFetch(`chart:${range}`, 120_000,
        `https://api.coingecko.com/api/v3/coins/kaspa/market_chart?vs_currency=usd&days=${days}`,
        (j: any) => (Array.isArray(j?.prices) ? j.prices : []).map((p: any) => [Number(p[0]), Number(p[1])]).filter((p: any) => Number.isFinite(p[1])));
      res.json({ success: true, range, points });
    } catch (error) {
      console.error("Market chart unavailable:", error);
      res.status(502).json({ success: false, message: "Market data unavailable" });
    }
  });

  app.get('/api/market/kaspa', authenticateTelegram, async (req: any, res) => {
    try {
      const data = await cachedMarketFetch('kaspa', 60_000, 'https://api.kaspa.org/info/hashrate', (j: any) => j);
      const [blockRewardRes, marketCapRes] = await Promise.allSettled([
        fetch('https://api.kaspa.org/info/blockreward').then(r => r.json()),
        fetch('https://api.kaspa.org/info/marketcap').then(r => r.json()),
      ]);
      res.json({
        success: true,
        hashrateThs: Number((data as any)?.hashrate || 0),
        blockReward: blockRewardRes.status === 'fulfilled' ? Number((blockRewardRes.value as any)?.blockreward || 0) : null,
        marketCapUsd: marketCapRes.status === 'fulfilled' ? Number((marketCapRes.value as any)?.marketcap || 0) : null,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Kaspa network data unavailable:", error);
      res.status(502).json({ success: false, message: "Network data unavailable" });
    }
  });

  app.get('/api/market/news', authenticateTelegram, async (req: any, res) => {
    try {
      const hit = marketCache.get('news');
      let text: string;
      if (hit && Date.now() - hit.at < 15 * 60_000) {
        text = String(hit.data);
      } else {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        try {
          const r = await fetch('https://cointelegraph.com/rss', { signal: ctrl.signal, headers: { 'user-agent': 'DogeshMinerBot/1.0' } });
          if (!r.ok) throw new Error(`upstream ${r.status}`);
          text = await r.text();
        } finally { clearTimeout(timer); }
        marketCache.set('news', { at: Date.now(), data: text });
      }
      const items: Array<{ title: string; link: string; publishedAt: string; category: string }> = [];
      const itemRe = /<item>([\s\S]*?)<\/item>/g;
      let m: RegExpExecArray | null;
      const clean = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
      while ((m = itemRe.exec(text)) && items.length < 20) {
        const block = m[1];
        const title = clean(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
        const linkRaw = clean(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '');
        const pub = clean(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '');
        const cat = clean(block.match(/<category>([\s\S]*?)<\/category>/)?.[1] || '');
        if (title && linkRaw.startsWith('http')) {
          items.push({ title, link: linkRaw.split('?')[0], publishedAt: pub ? new Date(pub).toISOString() : '', category: cat });
        }
      }
      res.json({ success: true, source: 'Cointelegraph', items });
    } catch (error) {
      console.error("News unavailable:", error);
      res.status(502).json({ success: false, message: "News unavailable" });
    }
  });

  // ── DOGS Mining (GH-based, 4-hour sessions; ported column: mining_started_at) ──
  // Rewards are computed server-side from elapsed time and mining power.
  // Referral GH is granted lazily idempotently: every active referral beyond
  // miningReferralGhGranted adds +1 GH exactly once.
  async function applyReferralGh(tx: any, userId: string): Promise<number> {
    const [u] = await tx.select({ power: users.miningPowerGh, granted: users.miningReferralGhGranted })
      .from(users).where(eq(users.id, userId)).for('update').limit(1);
    if (!u) return 1;
    const [ref] = await tx.select({ c: sql<number>`COUNT(*)::int` }).from(referrals)
      .where(and(eq(referrals.referrerId, userId), inArray(referrals.status, ['completed', 'active'])));
    const activeRefs = Number(ref?.c || 0);
    const already = Number(u.granted || 0);
    let power = Number(u.power ?? 1);
    if (activeRefs > already) {
      power = round8(power + (activeRefs - already));
      await tx.update(users).set({ miningPowerGh: power.toFixed(4), miningReferralGhGranted: activeRefs, updatedAt: new Date() }).where(eq(users.id, userId));
    }
    return power;
  }

  app.get('/api/mining/state', authenticateTelegram, async (req: any, res: any) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      if (!userId) return res.status(401).json({ message: 'Authentication required' });
      const data = await db.transaction(async (tx) => {
        const power = await applyReferralGh(tx, userId);
        const [u] = await tx.select({
          miningStartedAt: users.miningStartedAt,
          miningBonusLastAt: users.miningBonusLastAt,
        }).from(users).where(eq(users.id, userId)).limit(1);
        if (!u) return null;
        const now = Date.now();
        const startedAt = u.miningStartedAt ? new Date(u.miningStartedAt).getTime() : 0;
        const elapsed = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
        const bonusNextAt = u.miningBonusLastAt ? new Date(u.miningBonusLastAt).getTime() + MINING_BONUS_COOLDOWN_SECONDS * 1000 : 0;
        return {
          powerGh: power,
          perHourDogs: hourlyDogs(power),
          perSessionDogs: sessionDogs(power),
          isActive: Boolean(startedAt),
          isComplete: Boolean(startedAt && elapsed >= MINING_SESSION_SECONDS),
          startedAt: startedAt ? new Date(startedAt).toISOString() : null,
          elapsedSeconds: Math.min(elapsed, MINING_SESSION_SECONDS),
          remainingSeconds: startedAt ? Math.max(0, MINING_SESSION_SECONDS - elapsed) : MINING_SESSION_SECONDS,
          accruedDogs: startedAt ? accruedDogs(power, elapsed) : 0,
          sessionSeconds: MINING_SESSION_SECONDS,
          bonusAvailable: !bonusNextAt || now >= bonusNextAt,
          bonusNextAt: bonusNextAt && now < bonusNextAt ? new Date(bonusNextAt).toISOString() : null,
          bonusGh: MINING_DAILY_BONUS_GH,
        };
      });
      if (!data) return res.status(404).json({ message: 'User not found' });
      res.json({ success: true, ...data });
    } catch (error) {
      console.error('Mining state error:', error);
      res.status(500).json({ message: 'Could not load mining state' });
    }
  });

  app.post('/api/mining/start', authenticateTelegram, async (req: any, res: any) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      if (!userId) return res.status(401).json({ message: 'Authentication required' });
      const startedAt = await db.transaction(async (tx) => {
        await applyReferralGh(tx, userId);
        const [u] = await tx.select({ miningStartedAt: users.miningStartedAt }).from(users).where(eq(users.id, userId)).for('update').limit(1);
        if (!u) return null;
        if (u.miningStartedAt) {
          const elapsed = Math.floor((Date.now() - new Date(u.miningStartedAt).getTime()) / 1000);
          if (elapsed < MINING_SESSION_SECONDS) throw new Error('MINING_ACTIVE');
          throw new Error('CLAIM_FIRST');
        }
        const now = new Date();
        await tx.update(users).set({ miningStartedAt: now, miningLastAccrualAt: now, miningAccruedGold: '0', updatedAt: now }).where(eq(users.id, userId));
        return now;
      }).catch((e: any) => { throw e; });
      if (!startedAt) return res.status(404).json({ message: 'User not found' });
      res.json({ success: true, startedAt: startedAt.toISOString(), sessionSeconds: MINING_SESSION_SECONDS });
    } catch (error: any) {
      if (error?.message === 'MINING_ACTIVE') return res.status(409).json({ message: 'Mining session is already active' });
      if (error?.message === 'CLAIM_FIRST') return res.status(409).json({ message: 'Claim the completed session before starting another one' });
      console.error('Mining start error:', error);
      return res.status(500).json({ message: 'Could not start mining' });
    }
  });

  app.post('/api/mining/claim', authenticateTelegram, async (req: any, res: any) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      if (!userId) return res.status(401).json({ message: 'Authentication required' });
      const outcome = await db.transaction(async (tx) => {
        const power = await applyReferralGh(tx, userId);
        const [u] = await tx.select({ miningStartedAt: users.miningStartedAt }).from(users).where(eq(users.id, userId)).for('update').limit(1);
        if (!u?.miningStartedAt) return { error: 'no_session' as const };
        const elapsed = Math.max(0, Math.floor((Date.now() - new Date(u.miningStartedAt).getTime()) / 1000));
        const reward = accruedDogs(power, elapsed);
        if (reward <= 0) return { error: 'nothing_to_claim' as const };
        const updated = await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${reward}`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${reward}`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${reward}`,
          miningStartedAt: null,
          miningLastAccrualAt: null,
          updatedAt: new Date(),
        }).where(and(eq(users.id, userId), eq(users.miningStartedAt, u.miningStartedAt))).returning({ id: users.id, gramBalance: users.gramBalance });
        if (!updated.length) return { error: 'already_claimed' as const };
        await tx.insert(earnings).values({ userId, amount: reward.toFixed(8), source: 'mining', description: 'DOGS mining session reward', currency: 'GRAM' });
        await tx.insert(userNotifications).values({ userId, type: 'mining', title: 'Mining reward claimed', body: `+${reward.toFixed(2)} DOGS credited to your balance.` });
        return { reward, balance: Number(updated[0].gramBalance || 0) };
      });
      if ('error' in outcome) {
        const msg = outcome.error === 'no_session' ? 'No active mining session to claim' : outcome.error === 'already_claimed' ? 'This session was already claimed' : 'Nothing to claim yet';
        return res.status(outcome.error === 'already_claimed' ? 409 : 400).json({ message: msg });
      }
      res.json({ success: true, amountDogs: outcome.reward, balanceDogs: outcome.balance });
    } catch (error) {
      console.error('Mining claim error:', error);
      res.status(500).json({ message: 'Could not claim mining reward' });
    }
  });

  app.post('/api/mining/daily-bonus', authenticateTelegram, async (req: any, res: any) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      if (!userId) return res.status(401).json({ message: 'Authentication required' });
      const result = await db.transaction(async (tx) => {
        await applyReferralGh(tx, userId);
        const [u] = await tx.select({ miningPowerGh: users.miningPowerGh, miningBonusLastAt: users.miningBonusLastAt })
          .from(users).where(eq(users.id, userId)).for('update').limit(1);
        if (!u) return { error: 'not_found' as const };
        const now = Date.now();
        if (u.miningBonusLastAt && now - new Date(u.miningBonusLastAt).getTime() < MINING_BONUS_COOLDOWN_SECONDS * 1000) {
          return { error: 'cooldown' as const, nextAt: new Date(new Date(u.miningBonusLastAt).getTime() + MINING_BONUS_COOLDOWN_SECONDS * 1000).toISOString() };
        }
        const power = round8(Number(u.miningPowerGh ?? 1) + MINING_DAILY_BONUS_GH);
        await tx.update(users).set({ miningPowerGh: power.toFixed(4), miningBonusLastAt: new Date(now), updatedAt: new Date(now) }).where(eq(users.id, userId));
        await tx.insert(userNotifications).values({ userId, type: 'mining_bonus', title: 'Daily bonus claimed', body: `+${MINING_DAILY_BONUS_GH} GH added to your mining power.` });
        return { powerGh: power };
      });
      if ('error' in result) {
        if (result.error === 'cooldown') return res.status(429).json({ success: false, message: 'Daily bonus available again after the 24-hour cooldown', nextAt: (result as any).nextAt });
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      res.json({ success: true, powerGh: result.powerGh, bonusGh: MINING_DAILY_BONUS_GH });
    } catch (error) {
      console.error('Mining daily bonus error:', error);
      res.status(500).json({ success: false, message: 'Could not claim daily bonus' });
    }
  });

  // Earnings chart data endpoint - returns daily totals grouped by date
  app.get('/api/earnings/chart', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const period = req.query.period as string || 'week';
      const days = period === '30days' || period === 'month' ? 30 : period === '2weeks' ? 14 : 7;

      const result_raw = await db.execute(sql`
        SELECT
          TO_CHAR(DATE(created_at AT TIME ZONE 'UTC'), 'DD.MM') as date,
          COALESCE(SUM(amount), 0)::float as amount
        FROM earnings
        WHERE user_id = ${userId}
          AND currency = 'GRAM'
          AND source IS DISTINCT FROM 'withdrawal'
          AND created_at >= NOW() - INTERVAL '1 day' * ${days}
        GROUP BY DATE(created_at AT TIME ZONE 'UTC')
        ORDER BY DATE(created_at AT TIME ZONE 'UTC') ASC
      `);

      const rowsArr = Array.isArray(result_raw) ? result_raw : (result_raw as any).rows ?? [];
      const result = rowsArr.map((r: any) => ({
        date: r.date,
        amount: parseFloat(r.amount) || 0,
      }));

      res.json(result);
    } catch (error) {
      console.error("Error fetching earnings chart:", error);
      res.status(500).json({ message: "Failed to fetch earnings chart" });
    }
  });

  // Referral earnings chart data endpoint
  app.get('/api/referrals/earnings/chart', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const period = req.query.period as string || 'week';
      const days = period === 'month' ? 31 : period === '2weeks' ? 14 : 7;

      const result_raw2 = await db.execute(sql`
        SELECT
          TO_CHAR(DATE(created_at AT TIME ZONE 'UTC'), 'DD.MM') as date,
          (COALESCE(SUM(amount), 0) / 100000.0)::float as amount
        FROM earnings
        WHERE user_id = ${userId}
          AND source IN ('referral', 'referral_commission', 'referral_bonus')
          AND created_at >= NOW() - INTERVAL '1 day' * ${days}
        GROUP BY DATE(created_at AT TIME ZONE 'UTC')
        ORDER BY DATE(created_at AT TIME ZONE 'UTC') ASC
      `);

      const rowsArr2 = Array.isArray(result_raw2) ? result_raw2 : (result_raw2 as any).rows ?? [];
      const result = rowsArr2.map((r: any) => ({
        date: r.date,
        amount: parseFloat(r.amount) || 0,
      }));

      res.json(result);
    } catch (error) {
      console.error("Error fetching referral earnings chart:", error);
      res.status(500).json({ message: "Failed to fetch referral earnings chart" });
    }
  });





  // Debug endpoint for referral issues - auth removed to prevent popup spam
  app.get('/api/debug/referrals', authenticateAdmin, async (req: any, res) => {
    try {
      // Get userId from session or req.user (lenient check)
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        console.log('⚠️ Debug referrals requested without session - sending empty response');
        return res.json({ success: true, skipAuth: true, data: {} });
      }

      // Get user info
      const user = await storage.getUser(userId);

      // Get all earnings for this user
      const userEarnings = await db
        .select()
        .from(earnings)
        .where(eq(earnings.userId, userId))
        .orderBy(desc(earnings.createdAt));

      // Get referrals where user is referrer
      const myReferrals = await db
        .select()
        .from(referrals)
        .where(eq(referrals.referrerId, userId));

      // Get referrals where user is referee
      const referredBy = await db
        .select()
        .from(referrals)
        .where(eq(referrals.refereeId, userId));

      res.json({
        user: {
          id: user?.id,
          referralCode: user?.referralCode,
          gramBalance: user?.gramBalance,
          totalEarned: user?.totalEarned
        },
        earnings: userEarnings,
        myReferrals: myReferrals,
        referredBy: referredBy,
        counts: {
          totalEarnings: userEarnings.length,
          referralEarnings: userEarnings.filter(e => e.source === 'referral').length,
          commissionEarnings: userEarnings.filter(e => e.source === 'referral_commission').length,
          adEarnings: userEarnings.filter(e => e.source === 'ad_watch').length
        }
      });
    } catch (error) {
      console.error("Debug referrals error:", error);
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  // Production database fix endpoint - run once to fix referrals
  app.post('/api/fix-production-referrals', authenticateAdmin, async (req: any, res) => {
    try {
      console.log('🔧 Fixing production referral system...');

      // 1. Update existing referral bonuses from 0.50 to 0.01
      console.log('📝 Updating referral bonus amounts...');
      await db.execute(sql`
        UPDATE ${earnings}
        SET amount = '0.01',
            description = REPLACE(description, '0.50', '0.01')
        WHERE source = 'referral'
        AND amount = '0.50'
      `);

      // 2. Ensure referrals table has correct default
      console.log('🔧 Updating referrals table...');
      await db.execute(sql`
        ALTER TABLE ${referrals}
        ALTER COLUMN reward_amount SET DEFAULT 0.01
      `);

      // 3. Update existing pending referrals to new amount
      await db.execute(sql`
        UPDATE ${referrals}
        SET reward_amount = '0.01'
        WHERE reward_amount = '0.50'
      `);

      // 4. Generate referral codes for users who don't have them
      console.log('🔑 Generating missing referral codes...');
      const usersWithoutCodes = await db
        .select({ id: users.id })
        .from(users)
        .where(sql`${users.referralCode} IS NULL OR ${users.referralCode} = ''`);

      for (const user of usersWithoutCodes) {
        const referralCode = Math.random().toString(36).substring(2, 8).toUpperCase();
        await db
          .update(users)
          .set({ referralCode })
          .where(eq(users.id, user.id));
      }

      // 5. Get stats for response
      const totalReferralEarnings = await db
        .select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), '0')` })
        .from(earnings)
        .where(eq(earnings.source, 'referral'));

      const totalReferrals = await db
        .select({ count: sql<number>`count(*)` })
        .from(referrals);

      console.log('✅ Production referral system fixed successfully!');

      res.json({
        success: true,
        message: 'Production referral system fixed successfully!',
        changes: {
          updatedReferralBonuses: 'Changed from 0.50 to 0.01',
          totalReferralEarnings: totalReferralEarnings[0]?.total || '0',
          totalReferrals: totalReferrals[0]?.count || 0,
          generatedReferralCodes: usersWithoutCodes.length
        }
      });

    } catch (error) {
      console.error('❌ Error fixing production referrals:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });


  // Get user's daily tasks (new system) - DISABLED
  app.get('/api/tasks/daily', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;

      // Get user's current ads count
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      const adsWatchedToday = user?.adsWatchedToday || 0;

      // Get daily tasks
      const tasks = await storage.getUserDailyTasks(userId);

      res.json({
        success: true,
        tasks: tasks.map(task => ({
          id: task.id,
          level: task.taskLevel,
          title: `Watch ${task.required} ads`,
          description: `Watch ${task.required} ads to earn ${parseFloat(task.rewardAmount).toFixed(5)} GRAM`,
          required: task.required,
          progress: task.progress,
          completed: task.completed,
          claimed: task.claimed,
          rewardAmount: task.rewardAmount,
          canClaim: task.completed && !task.claimed,
        })),
        adsWatchedToday,
        resetInfo: {
          nextReset: "00:00 UTC",
          resetDate: new Date().toISOString().split('T')[0]
        }
      });

    } catch (error) {
      console.error('Error fetching daily tasks:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch daily tasks'
      });
    }
  });

  // Claim a task reward
  app.post('/api/tasks/claim/:taskLevel', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const taskLevel = parseInt(req.params.taskLevel);

      if (!taskLevel || taskLevel < 1 || taskLevel > 9) {
        return res.status(400).json({
          success: false,
          message: 'Invalid task level'
        });
      }

      const result = await storage.claimDailyTaskReward(userId, taskLevel);

      if (result.success) {
        res.json({
          success: true,
          message: result.message,
          rewardAmount: result.rewardAmount
        });
      } else {
        res.status(400).json({
          success: false,
          message: result.message
        });
      }

    } catch (error) {
      console.error('Error claiming task:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to claim task reward'
      });
    }
  });

  // Get daily task completion status
  app.get('/api/tasks/daily/status', async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        return res.json({ success: true, completedTasks: [] });
      }

      const [user] = await db
        .select({
          taskShareCompleted: users.taskShareCompletedToday,
          taskChannelCompleted: users.taskChannelCompletedToday,
          taskCommunityCompleted: users.taskCommunityCompletedToday,
          lastStreakDate: users.lastStreakDate,
          gigapubShortLink1Claimed: users.gigapubShortLink1Claimed,
          gigapubShortLink2Claimed: users.gigapubShortLink2Claimed,
          gigapubShortLink3Claimed: users.gigapubShortLink3Claimed,
        })
        .from(users)
        .where(eq(users.id, userId));

      const completedTasks = [];
      if (user?.taskShareCompleted) completedTasks.push('share-friends');
      if (user?.taskChannelCompleted) completedTasks.push('check-updates');
      if (user?.taskCommunityCompleted) completedTasks.push('join-community');

      if (user?.lastStreakDate) {
        const lastClaim = new Date(user.lastStreakDate);
        const hoursSinceLastClaim = (new Date().getTime() - lastClaim.getTime()) / (1000 * 60 * 60);
        if (hoursSinceLastClaim < 24) {
          completedTasks.push('claim-streak');
        }
      }

      if (user?.gigapubShortLink1Claimed) completedTasks.push('gigapub-short-link-1');
      if (user?.gigapubShortLink2Claimed) completedTasks.push('gigapub-short-link-2');
      if (user?.gigapubShortLink3Claimed) completedTasks.push('gigapub-short-link-3');

      res.json({
        success: true,
        completedTasks
      });

    } catch (error) {
      console.error('Error fetching task status:', error);
      res.json({ success: true, completedTasks: [] });
    }
  });

  // Gigapub short-link tasks. The server records the start time so the client
  // cannot claim immediately by skipping its visible countdown.
  const GIGAPUB_SHORT_LINKS = [
    'https://link.gigapub.tech/l/c8hd9h0d7',
    'https://link.gigapub.tech/l/9ttyplb0va',
    'https://link.gigapub.tech/l/vkcp91if6',
  ] as const;
  const GIGAPUB_SHORT_LINK_REWARD = '50';

  app.post('/api/tasks/gigapub-short-link/start', authenticateTelegram, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      const taskId = Number(req.body?.taskId);
      if (!userId || !Number.isInteger(taskId) || taskId < 1 || taskId > 3) {
        return res.status(400).json({ success: false, message: 'Invalid Gigapub task' });
      }

      const claimedColumn = [users.gigapubShortLink1Claimed, users.gigapubShortLink2Claimed, users.gigapubShortLink3Claimed][taskId - 1];
      const [user] = await db.select({ claimed: claimedColumn }).from(users).where(eq(users.id, userId));
      if (user?.claimed) return res.status(400).json({ success: false, message: 'Task already completed' });

      await db.update(users).set({ gigapubShortLinkStartedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId));
      res.json({ success: true, url: GIGAPUB_SHORT_LINKS[taskId - 1] });
    } catch (error) {
      console.error('Error starting Gigapub short-link task:', error);
      res.status(500).json({ success: false, message: 'Failed to start task' });
    }
  });

  app.post('/api/tasks/gigapub-short-link/claim', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      const taskId = Number(req.body?.taskId);
      if (!userId || !Number.isInteger(taskId) || taskId < 1 || taskId > 3) {
        return res.status(400).json({ success: false, message: 'Invalid Gigapub task' });
      }

      const claimedColumn = [users.gigapubShortLink1Claimed, users.gigapubShortLink2Claimed, users.gigapubShortLink3Claimed][taskId - 1];
      const [user] = await db.select({ claimed: claimedColumn, startedAt: users.gigapubShortLinkStartedAt }).from(users).where(eq(users.id, userId));
      if (user?.claimed) return res.status(400).json({ success: false, message: 'Task already completed' });
      if (!user?.startedAt || Date.now() - new Date(user.startedAt).getTime() < 3_000) {
        return res.status(400).json({ success: false, message: 'Please stay on the Gigapub page for at least 3 seconds' });
      }

      const claimUpdate = [
        { gigapubShortLink1Claimed: true },
        { gigapubShortLink2Claimed: true },
        { gigapubShortLink3Claimed: true },
      ][taskId - 1];
      const result = await db.transaction(async (tx) => {
        const updated = await tx.update(users).set({ ...claimUpdate, updatedAt: new Date() }).where(and(eq(users.id, userId), eq(claimedColumn, false))).returning({ id: users.id });
        if (updated.length === 0) return false;
        const usdReward = (Number(GIGAPUB_SHORT_LINK_REWARD) > 1 ? Number(GIGAPUB_SHORT_LINK_REWARD) / 100000 : Number(GIGAPUB_SHORT_LINK_REWARD)).toFixed(8);
        await tx.update(users).set({ gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${usdReward}`, totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${usdReward}`, totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${usdReward}` }).where(eq(users.id, userId));
        await tx.insert(earnings).values({ userId, amount: usdReward, source: 'gigapub_short_link', description: `Gigapub short-link task ${taskId} completed`, currency: 'GRAM' });
        return true;
      });
      if (!result) return res.status(400).json({ success: false, message: 'Task already completed' });
      res.json({ success: true, reward: Number(GIGAPUB_SHORT_LINK_REWARD) > 1 ? Number(GIGAPUB_SHORT_LINK_REWARD) / 100000 : Number(GIGAPUB_SHORT_LINK_REWARD), currency: 'GRAM', message: 'Gigapub task completed' });
    } catch (error) {
      console.error('Error claiming Gigapub short-link task:', error);
      res.status(500).json({ success: false, message: 'Failed to claim task' });
    }
  });

  // Unified home tasks API - shows ONLY advertiser/user-created tasks (no daily tasks)
  // Uses getActiveTasksForUser - same data source as Mission page (/api/advertiser-tasks)
  app.get('/api/tasks/home/unified', async (req: any, res) => {
    try {
      let userId = req.session?.user?.user?.id || req.user?.user?.id;

      // In development mode, use test user if no session
      if (!userId && process.env.NODE_ENV === 'development') {
        userId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
      }

      if (!userId) {
        return res.json({ success: true, tasks: [], completedTaskIds: [], totalAvailableTasks: 0 });
      }

      // Get user info for referral code
      const [user] = await db
        .select({
          referralCode: users.referralCode
        })
        .from(users)
        .where(eq(users.id, userId));

      // Get reward settings using the SAME keys that recordTaskClick (payout) uses.
      // Display must mirror payout exactly: partner → partner_task_reward,
      // verificationRequired → task_reward_with_verify, else → task_reward_no_verify.
      // (The old code read channel_task_reward / bot_task_reward which are legacy keys
      //  not updated by the admin panel, causing a display/payout mismatch.)
      const taskRewardSettingUsd = async (usdKey: string, fallback: string) => {
        const explicit = await storage.getAppSetting(usdKey, '');
        if (explicit !== '') return Number(explicit) || 0;
        return Number(fallback);
      };
      const partnerTaskReward = await taskRewardSettingUsd('partner_task_reward_usd',  '0.08');
      const taskRewardWithVerify = await taskRewardSettingUsd('task_reward_with_verify_usd',  '0.20');
      const taskRewardNoVerify = await taskRewardSettingUsd('task_reward_no_verify_usd',  '0.04');
      // Get ALL approved public tasks (admin-created AND user-created after admin approval)
      // Task eligibility: status = 'running' (approved/active), user hasn't completed, not their own task
      const advertiserTasks = await storage.getActiveTasksForUser(userId);
      const creatorIds = [...new Set(advertiserTasks.map((task: any) => String(task.advertiserId || '')).filter(Boolean))];
      const creatorRows = creatorIds.length
        ? await db.select({ id: users.id, telegramId: users.telegram_id }).from(users).where(inArray(users.id, creatorIds))
        : [];
      const creatorTelegramIds = creatorRows.map((creator) => creator.telegramId).filter((id): id is string => Boolean(id));
      const databaseAdminRows = creatorTelegramIds.length
        ? await db.select({ telegramId: adminRoles.telegramId }).from(adminRoles).where(inArray(adminRoles.telegramId, creatorTelegramIds))
        : [];
      const databaseAdminTelegramIds = new Set(databaseAdminRows.map((row) => row.telegramId));
      const adminTaskCreatorIds = new Set(creatorRows
        .filter((creator) => Boolean(creator.telegramId) && (
          isAdmin(creator.telegramId!) || databaseAdminTelegramIds.has(creator.telegramId!) ||
          (process.env.NODE_ENV === 'development' && creator.telegramId === process.env.DEV_ADMIN_ID)
        ))
        .map((creator) => creator.id));

      // Format advertiser tasks — reward calculation mirrors recordTaskClick exactly
      const formattedTasks = advertiserTasks.map(task => {
        let rewardGRAM = 0;
        if (task.taskType === 'channel' || task.taskType === 'bot') {
          rewardGRAM = DOGS_CHANNEL_BOT_TASK_REWARD;
        } else if (task.taskType === 'partner') {
          rewardGRAM = partnerTaskReward;
        } else if (task.verificationRequired) {
          rewardGRAM = taskRewardWithVerify;
        } else {
          rewardGRAM = taskRewardNoVerify;
        }

        return {
          id: task.id,
          type: 'advertiser',
          taskType: task.taskType,
          title: task.title,
          link: task.link,
          verificationRequired: task.verificationRequired,
          rewardGRAM,
          currency: 'GRAM',
          rewardSTAR: 0,
          rewardType: 'GEM',
          currentClicks: task.currentClicks ?? 0,
          totalClicksRequired: task.totalClicksRequired ?? 0,
          isAdminTask: adminTaskCreatorIds.has(String(task.advertiserId)),
          isAdvertiserTask: true,
          priority: 1
        };
      });

      res.json({
        success: true,
        tasks: formattedTasks,
        completedTaskIds: [],
        referralCode: user?.referralCode,
        totalAvailableTasks: formattedTasks.length
      });

    } catch (error) {
      console.error('Error fetching unified home tasks:', error);
      res.json({ success: true, tasks: [], completedTaskIds: [], totalAvailableTasks: 0 });
    }
  });

  // New simplified task completion endpoints with daily tracking
  app.post('/api/tasks/complete/share', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      const configuredReward = Number(await storage.getAppSetting('share_task_reward_usd', '0.0001'));
      const rewardAmount = String(configuredReward > 0 ? configuredReward : 0.0001);
      const description = 'Share with Friends task completed';

      const result = await db.transaction(async (tx) => {
        const [user] = await tx
          .select({ taskShareCompletedToday: users.taskShareCompletedToday })
          .from(users)
          .where(eq(users.id, userId))
          .for('update');

        if (!user) return 'not_found' as const;
        if (user.taskShareCompletedToday) return 'already_completed' as const;

        const [earning] = await tx.insert(earnings).values({
          userId,
          amount: rewardAmount,
          source: 'task_share',
          description,
          currency: 'GRAM',
        }).returning({ id: earnings.id });

        await tx.insert(transactions).values({
          userId,
          amount: rewardAmount,
          type: 'addition',
          source: 'task_share',
          description,
          metadata: { earningId: earning.id, currency: 'GRAM' },
        });

        const now = new Date();
        await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${rewardAmount}`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${rewardAmount}`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${rewardAmount}`,
          taskShareCompletedToday: true,
          updatedAt: now,
        }).where(eq(users.id, userId));

        return 'claimed' as const;
      });

      if (result === 'not_found') {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      if (result === 'already_completed') {
        return res.status(400).json({ success: false, message: 'Task already completed today' });
      }

      res.json({
        success: true,
        message: 'Task completed!',
        reward: Number(rewardAmount),
        rewardAmount,
        currency: 'GRAM',
      });

    } catch (error) {
      console.error('Error completing share task:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to complete task'
      });
    }
  });

  // Send rich share message with photo + caption + inline WebApp button
  app.post('/api/share/send-rich-message', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      // Get user data to find telegram ID and referral code
      const [user] = await db
        .select({
          telegramId: users.telegram_id,
          referralCode: users.referralCode
        })
        .from(users)
        .where(eq(users.id, userId));

      if (!user || !user.telegramId) {
        return res.status(400).json({
          success: false,
          message: 'Telegram ID not found for user'
        });
      }

      if (!user.referralCode) {
        return res.status(400).json({
          success: false,
          message: 'Referral code not found for user'
        });
      }

      // Get app URL for WebApp button
      const appUrl = process.env.RENDER_EXTERNAL_URL ||
                    (process.env.REPL_SLUG ? `https://${process.env.REPL_SLUG}.replit.app` : null) ||
                    (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : null) ||
                    'https://vuuug.onrender.com';

      // Build the referral URL - bot username fetched live from Telegram Bot API
      const { getBotUsername: getBotUsernameForShare } = await import('./telegram');
      const botUsername = await getBotUsernameForShare();
      const webAppUrl = `https://t.me/${botUsername}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}`;

      // Get share banner image URL
      const shareImageUrl = `${appUrl}/images/swagbux-invite-banner.png?v=swagbux-v1`;

      // Caption for the share message
      const caption = '🚀 <b>SwagBux - Earn GRAM right in Telegram!</b>\n\n✅ Earn <b>GRAM</b> by completing simple tasks &amp; watching ads!\n\n👇🏻 <b>Tap the button and start earning!</b>';

      // Send the photo message with inline button
      const result = await sendSharePhotoToChat(
        user.telegramId,
        shareImageUrl,
        caption,
        webAppUrl,
        '🚀 Start Earning'
      );

      if (result.success) {
        res.json({
          success: true,
          message: 'Share message sent! You can now forward it to friends.',
          messageId: result.messageId
        });
      } else {
        res.status(500).json({
          success: false,
          message: result.error || 'Failed to send share message'
        });
      }

    } catch (error: any) {
      console.error('Error sending rich share message:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to send share message'
      });
    }
  });

  app.post('/api/tasks/complete/channel', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      const telegramUserId = req.user?.telegramUser?.id?.toString();

      if (!userId) {
        return res.json({ success: true, skipAuth: true });
      }

      // Check if already completed today
      const [user] = await db
        .select({ taskChannelCompletedToday: users.taskChannelCompletedToday })
        .from(users)
        .where(eq(users.id, userId));

      if (user?.taskChannelCompletedToday) {
        return res.status(400).json({
          success: false,
          message: 'Task already completed today'
        });
      }

      // MANDATORY: VERIFY CHANNEL MEMBERSHIP BEFORE GIVING REWARD
      const botToken = process.env.TELEGRAM_BOT_TOKEN;

      if (!botToken || !telegramUserId) {
        console.error('❌ Channel task claim rejected: Missing bot token or telegram user ID');
        return res.status(401).json({
          success: false,
          message: 'Authentication error - please try again'
        });
      }

      // ALWAYS verify membership - no exceptions
      // verifyChannelMembership handles the actual Telegram API check
      const isMember = await verifyChannelMembership(
        parseInt(telegramUserId),
        config.telegram.channelId,
        botToken
      );

      if (!isMember) {
        console.log(`❌ User ${telegramUserId} tried to claim channel task but is not a member (verified via API)`);
        return res.status(403).json({
          success: false,
          message: `Please join the Telegram channel ${config.telegram.channelUrl || config.telegram.channelId} first to complete this task`,
          requiresChannelJoin: true,
          channelUsername: config.telegram.channelId,
          channelUrl: config.telegram.channelUrl
        });
      }

      // GRAM reward credited through the canonical earning pipeline.
      const rewardAmount = '0.0001';

      await db.transaction(async (tx) => {
        await tx.execute(sql`
          UPDATE users SET
            task_channel_completed_today = true,
            updated_at                   = NOW()
          WHERE id = ${userId}
        `);

        await storage.addEarning({
          userId,
          amount: rewardAmount,
          source: 'task_channel',
          description: 'Check for Updates task completed'
        });
      });

      res.json({
        success: true,
        message: 'Task completed!',
        rewardAmount
      });

    } catch (error) {
      console.error('Error completing channel task:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to complete task'
      });
    }
  });

  // Verify a user is a member of an advertiser channel task
  app.post('/api/tasks/verify-channel-membership', authenticateTelegram, async (req: any, res) => {
    try {
      const telegramUserId = req.user?.telegramUser?.id || req.session?.user?.telegramUser?.id;
      const { channelUsername } = req.body;

      if (!channelUsername) {
        return res.status(400).json({ success: false, message: 'Channel link required' });
      }

      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) {
        // Dev mode: assume membership
        return res.json({ success: true, verified: true, message: 'Dev mode: membership assumed' });
      }

      if (!telegramUserId) {
        return res.status(401).json({ success: false, message: 'Could not identify Telegram user' });
      }

      // Extract public channel username from URL; reject private invite links (+hash)
      let channelId = channelUsername.trim();
      const urlMatch = channelId.match(/t\.me\/([^/?]+)/);
      if (urlMatch && urlMatch[1]) {
        const segment = urlMatch[1];
        if (segment.startsWith('+') || segment.startsWith('joinchat')) {
          return res.status(400).json({ success: false, message: 'Private invite links cannot be verified. Use a public channel username link.' });
        }
        channelId = `@${segment}`;
      } else if (!channelId.startsWith('@')) {
        channelId = `@${channelId}`;
      }

      // Validate that the resulting identifier looks like a Telegram username
      if (!/^@[A-Za-z][A-Za-z0-9_]{2,31}$/.test(channelId)) {
        return res.status(400).json({ success: false, message: 'Invalid channel username format. Provide a public channel link like https://t.me/YourChannel.' });
      }

      const isMember = await verifyChannelMembership(
        parseInt(String(telegramUserId)),
        channelId,
        botToken
      );

      if (isMember) {
        return res.json({ success: true, verified: true, message: 'Membership verified' });
      } else {
        return res.json({
          success: false, verified: false,
          message: "You haven't joined the channel yet. Please join and try again."
        });
      }
    } catch (error) {
      console.error('Error verifying channel membership:', error);
      res.status(500).json({ success: false, message: 'Verification failed. Please try again.' });
    }
  });

  app.post('/api/tasks/complete/community', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      const telegramUserId = req.user?.telegramUser?.id?.toString();

      if (!userId) {
        return res.json({ success: true, skipAuth: true });
      }

      // Check if already completed today
      const [user] = await db
        .select({ taskCommunityCompletedToday: users.taskCommunityCompletedToday })
        .from(users)
        .where(eq(users.id, userId));

      if (user?.taskCommunityCompletedToday) {
        return res.status(400).json({
          success: false,
          message: 'Task already completed today'
        });
      }

      // MANDATORY: VERIFY GROUP/COMMUNITY MEMBERSHIP BEFORE GIVING REWARD
      const botToken = process.env.TELEGRAM_BOT_TOKEN;

      if (!botToken || !telegramUserId) {
        console.error('❌ Community task claim rejected: Missing bot token or telegram user ID');
        return res.status(401).json({
          success: false,
          message: 'Authentication error - please try again'
        });
      }

      // ALWAYS verify membership - no exceptions
      const isMember = await verifyChannelMembership(
        parseInt(telegramUserId),
        config.telegram.groupId,
        botToken
      );

      if (!isMember) {
        console.log(`❌ User ${telegramUserId} tried to claim community task but is not a member (verified via API)`);
        return res.status(403).json({
          success: false,
          message: `Please join the Telegram group ${config.telegram.groupUrl || config.telegram.groupId} first to complete this task`,
          requiresGroupJoin: true,
          groupUsername: config.telegram.groupId,
          groupUrl: config.telegram.groupUrl
        });
      }

      // GRAM reward credited through the canonical earning pipeline.
      const rewardAmount = '0.0001';

      await db.transaction(async (tx) => {
        await tx.execute(sql`
          UPDATE users SET
            task_community_completed_today = true,
            updated_at                     = NOW()
          WHERE id = ${userId}
        `);

        await storage.addEarning({
          userId,
          amount: rewardAmount,
          source: 'task_community',
          description: 'Join Community task completed'
        });
      });

      res.json({
        success: true,
        message: 'Task completed!',
        rewardAmount
      });

    } catch (error) {
      console.error('Error completing community task:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to complete task'
      });
    }
  });

  // Old task system removed - using daily tasks system only

  // ================================
  // NEW TASK SYSTEM ENDPOINTS
  // ================================

  // Get all task statuses for user
  app.get('/api/tasks/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;

      // Fallback daily tasks when the task DB is not configured yet — values
      // are read from environment variables (TELEGRAM_CHANNEL_LINK / BOT_USERNAME),
      // never hardcoded to a specific channel.
      const fallbackTimestamp = new Date('2025-09-18T11:15:16.000Z');
      const fallbackChannelLink = process.env.TELEGRAM_CHANNEL_LINK || '';
      const fallbackChannelUsername = (fallbackChannelLink.replace(/https?:\/\//, '').replace(/t\.me\//, '').replace('/', '').replace(/^@/, '')) || (process.env.BOT_USERNAME || '').replace('@', '');

      const hardcodedDailyTasks = [
        {
          id: 'channel-visit-check-update',
          type: 'channel_visit',
          title: 'Channel visit (Check Update)',
          description: 'Visit our Telegram channel for updates and news',
          rewardPerUser: '0.00015000', // 8-decimal format to match live API
          url: fallbackChannelLink || 'https://t.me/',
          limit: 100000,
          claimedCount: 0,
          status: 'active',
          isApproved: true,
          channelMessageId: null,
          createdAt: fallbackTimestamp
        },
        {
          id: 'app-link-share',
          type: 'share_link',
          title: 'App link share (Share link)',
          description: 'Share your affiliate link with friends',
          rewardPerUser: '0.00020000', // 8-decimal format to match live API
          url: 'share://referral',
          limit: 100000,
          claimedCount: 0,
          status: 'active',
          isApproved: true,
          channelMessageId: null,
          createdAt: fallbackTimestamp
        },
        {
          id: 'invite-friend-valid',
          type: 'invite_friend',
          title: 'Invite friend (valid)',
          description: 'Invite 1 valid friend to earn rewards',
          rewardPerUser: '0.00050000', // 8-decimal format to match live API
          url: 'invite://friend',
          limit: 100000,
          claimedCount: 0,
          status: 'active',
          isApproved: true,
          channelMessageId: null,
          createdAt: fallbackTimestamp
        },
        {
          id: 'ads-goal-mini',
          type: 'ads_goal_mini',
          title: 'Mini (Watch 15 ads)',
          description: 'Watch 15 ads to complete this daily goal',
          rewardPerUser: '0.00045000', // 8-decimal format to match live API
          url: 'watch://ads/mini',
          limit: 100000,
          claimedCount: 0,
          status: 'active',
          isApproved: true,
          channelMessageId: null,
          createdAt: fallbackTimestamp
        },
        {
          id: 'ads-goal-light',
          type: 'ads_goal_light',
          title: 'Light (Watch 25 ads)',
          description: 'Watch 25 ads to complete this daily goal',
          rewardPerUser: '0.00060000', // 8-decimal format to match live API
          url: 'watch://ads/light',
          limit: 100000,
          claimedCount: 0,
          status: 'active',
          isApproved: true,
          channelMessageId: null,
          createdAt: fallbackTimestamp
        },
        {
          id: 'ads-goal-medium',
          type: 'ads_goal_medium',
          title: 'Medium (Watch 45 ads)',
          description: 'Watch 45 ads to complete this daily goal',
          rewardPerUser: '0.00070000', // 8-decimal format to match live API
          url: 'watch://ads/medium',
          limit: 100000,
          claimedCount: 0,
          status: 'active',
          isApproved: true,
          channelMessageId: null,
          createdAt: fallbackTimestamp
        },
        {
          id: 'ads-goal-hard',
          type: 'ads_goal_hard',
          title: 'Hard (Watch 75 ads)',
          description: 'Watch 75 ads to complete this daily goal',
          rewardPerUser: '0.00080000', // 8-decimal format to match live API
          url: 'watch://ads/hard',
          limit: 100000,
          claimedCount: 0,
          status: 'active',
          isApproved: true,
          channelMessageId: null,
          createdAt: fallbackTimestamp
        }
      ];

      // Get active promotions from database (if any) - only show approved promotions
      let activeTasks: any[] = [];
      try {
        activeTasks = await db
          .select({
            id: promotions.id,
            type: promotions.type,
            url: promotions.url,
            rewardPerUser: promotions.rewardPerUser,
            limit: promotions.limit,
            claimedCount: promotions.claimedCount,
            title: promotions.title,
            description: promotions.description,
            channelMessageId: promotions.channelMessageId,
            createdAt: promotions.createdAt
          })
          .from(promotions)
          .where(and(
            eq(promotions.status, 'active'),
            eq(promotions.isApproved, true), // Only show admin-approved promotions
            sql`${promotions.claimedCount} < ${promotions.limit}`
          ))
          .orderBy(desc(promotions.createdAt));
      } catch (dbError) {
        console.log('⚠️ Database query failed, using hardcoded tasks only:', dbError);
        activeTasks = [];
      }

      // Use hardcoded tasks only if database has no active tasks
      let allTasks = [];

      if (activeTasks.length === 0) {
        console.log('🔄 Database empty, using hardcoded daily tasks fallback');
        allTasks = hardcodedDailyTasks;
      } else {
        allTasks = activeTasks;
      }

      // Check which tasks user has already completed
      const completedIds = new Set<string>();

      // Calculate current task date using 18:30 UTC (12:00 AM IST) reset logic
      const getCurrentTaskDate = (): string => {
        const now = new Date();
        // If current time is before 18:30 UTC, use yesterday's date
        if (now.getUTCHours() < 18 || (now.getUTCHours() === 18 && now.getUTCMinutes() < 30)) {
          now.setUTCDate(now.getUTCDate() - 1);
        }
        return now.toISOString().split('T')[0]; // Returns YYYY-MM-DD format
      };

      const currentTaskDate = getCurrentTaskDate();

      // Query non-daily task completions from taskCompletions table
      try {
        const nonDailyCompletions = await db
          .select({ promotionId: taskCompletions.promotionId })
          .from(taskCompletions)
          .where(eq(taskCompletions.userId, userId));

        // Add non-daily completed tasks (permanently hidden)
        for (const completion of nonDailyCompletions) {
          const task = allTasks.find(t => t.id === completion.promotionId);
          const isDailyTask = task && ['channel_visit', 'share_link', 'invite_friend', 'ads_goal_mini', 'ads_goal_light', 'ads_goal_medium', 'ads_goal_hard', 'daily'].includes(task.type);

          if (!isDailyTask) {
            // Only add non-daily tasks to completed set
            completedIds.add(completion.promotionId);
          }
        }
      } catch (dbError) {
        console.log('⚠️ Task completions query failed, continuing without completion check:', dbError);
      }

      // Query daily task completions from dailyTasks table for today only
      try {
        const dailyCompletions = await db
          .select({ promotionId: dailyTasks.id })
          .from(dailyTasks)
          .where(and(
            eq(dailyTasks.userId, userId),
            eq(dailyTasks.resetDate, currentTaskDate)
          ));

        // Add daily completed tasks (hidden until tomorrow's reset at 12:00 PM UTC)
        for (const completion of dailyCompletions) {
          completedIds.add(String(completion.promotionId));
        }
      } catch (dbError) {
        console.log('⚠️ Daily task completions query failed, continuing without daily completion check:', dbError);
      }

      // Filter out completed tasks and generate proper task links
      const availableTasks = allTasks
        .filter(task => !completedIds.has(task.id))
        .map(task => {
          // Extract username from URL for link generation
          const urlMatch = task.url?.match(/t\.me\/([^/?]+)/);
          const username = urlMatch ? urlMatch[1] : null;

          let channelPostUrl = null;
          let claimUrl = null;

          if (task.type === 'channel' && username) {
            // Use channel message ID if available, otherwise fallback to channel URL
            if (task.channelMessageId) {
              channelPostUrl = `https://t.me/${username}/${task.channelMessageId}`;
            } else {
              channelPostUrl = `https://t.me/${username}`;
            }
            claimUrl = channelPostUrl;
          } else if (task.type === 'bot' && username) {
            // Bot deep link with task ID
            claimUrl = `https://t.me/${username}?start=task_${task.id}`;
          } else if (task.type === 'daily' && username) {
            // Daily task using channel link
            claimUrl = `https://t.me/${username}`;
          } else if (task.type === 'channel_visit' && username) {
            // Channel visit task
            claimUrl = `https://t.me/${username}`;
          } else if (task.type === 'share_link' && username) {
            // Share link task
            claimUrl = `https://t.me/${username}`;
          } else if (task.type === 'invite_friend' && username) {
            // Invite friend task
            claimUrl = `https://t.me/${username}`;
          } else if (task.type.startsWith('ads_goal_')) {
            // Ads goal tasks don't need external URLs
            claimUrl = 'internal://ads-goal';
          }

          return {
            ...task,
            reward: task.rewardPerUser, // Map rewardPerUser to reward for frontend compatibility
            channelPostUrl,
            claimUrl,
            username // Include username for mobile fallback
          };
        });

      res.json({
        success: true,
        tasks: availableTasks,
        total: availableTasks.length
      });
    } catch (error) {
            console.error('❌ Error fetching tasks:', error);
      // Fallback: Return empty task list when the query fails (all tasks are DB-driven, no hardcoding)
      const hardcodedDailyTasks: any[] = [];
      const fallbackChannelUsername = '';
      const fallbackDailyTasks = hardcodedDailyTasks.map(task => ({
        ...task,
        reward: task.rewardPerUser, // Map rewardPerUser to reward for frontend compatibility
        channelPostUrl: task.type === 'channel_visit' ? task.url : null,
        claimUrl: task.type === 'channel_visit' ? task.url :
                  task.type.startsWith('ads_goal_') ? null : task.url,
        username: task.type === 'channel_visit' ? fallbackChannelUsername : null
      }));

      res.json({
        success: true,
        tasks: fallbackDailyTasks,
        total: fallbackDailyTasks.length
      });
    }
  });


  // CRITICAL: Public referral data repair endpoint (no auth needed for emergency fix)
  app.post('/api/emergency-fix-referrals', authenticateAdmin, async (req: any, res) => {
    try {
      console.log('🚨 EMERGENCY: Running referral data repair...');

      // Step 1: Run the referral data synchronization
      await storage.fixExistingReferralData();

      // Step 2: Ensure all users have referral codes
      await storage.ensureAllUsersHaveReferralCodes();

      // Step 3: Sync friendsInvited counts from database for withdrawal unlock
      await storage.syncFriendsInvitedCounts();

      // Step 4: Get repair summary
      const totalReferralsResult = await db
        .select({ count: sql<number>`count(*)` })
        .from(referrals);

      const completedReferralsResult = await db
        .select({ count: sql<number>`count(*)` })
        .from(referrals)
        .where(eq(referrals.status, 'completed'));

      const totalReferralEarningsResult = await db
        .select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), '0')` })
        .from(earnings)
        .where(sql`${earnings.source} IN ('referral', 'referral_commission')`);

      console.log('✅ Emergency referral repair completed successfully!');

      res.json({
        success: true,
        message: 'Emergency referral data repair completed successfully! Your friendsInvited count has been synced for withdrawal unlock.',
        summary: {
          totalReferrals: totalReferralsResult[0]?.count || 0,
          completedReferrals: completedReferralsResult[0]?.count || 0,
          totalReferralEarnings: totalReferralEarningsResult[0]?.total || '0',
          message: 'All missing referral data has been restored. Check your app now!'
        }
      });
    } catch (error) {
      console.error('❌ Error in emergency referral repair:', error);
      res.status(500).json({
        success: false,
        message: 'Emergency repair failed',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Admin routes



  // Setup webhook endpoint (call this once to register with Telegram)
  app.post('/api/telegram/setup-webhook', webhookSetupRateLimit, authenticateAdmin, async (req: any, res) => {
    try {
      const { webhookUrl } = req.body;

      if (!webhookUrl || typeof webhookUrl !== 'string') {
        return res.status(400).json({ message: 'Webhook URL is required' });
      }
      if (!isAllowedWebhookUrl(webhookUrl)) {
        return res.status(400).json({ message: 'Webhook URL must be an approved HTTPS origin ending in /api/telegram/webhook' });
      }

      const success = await setupTelegramWebhook(webhookUrl);

      if (success) {
        res.json({ success: true, message: 'Webhook set up successfully' });
      } else {
        res.status(500).json({ success: false, message: 'Failed to set up webhook' });
      }
    } catch (error) {
      console.error('Setup webhook error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // One-time production database fix endpoint
  app.get('/api/fix-production-db', authenticateAdmin, async (req: any, res) => {
    try {
      // @ts-ignore - fix-production-db.js is a runtime-only helper with no type declarations
      const { fixProductionDatabase } = await import('../server/fix-production-db.js');
      console.log('🔧 Running production database fix...');
      await fixProductionDatabase();
      res.json({
        success: true,
        message: 'Production database fixed successfully! Your app should work now.',
        instructions: 'Try using your Telegram bot - it should now send messages properly!'
      });
    } catch (error) {
      console.error('Fix production DB error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : String(error),
        message: 'Database fix failed. Check the logs for details.'
      });
    }
  });

  // Auto-setup webhook endpoint (automatically determines URL)
  app.get('/api/telegram/auto-setup', webhookSetupRateLimit, authenticateAdmin, async (req: any, res) => {
    try {
      // Get the current domain from the request
      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers.host;
      const webhookUrl = `${protocol}://${host}/api/telegram/webhook`;
      if (!isAllowedWebhookUrl(webhookUrl)) {
        return res.status(400).json({
          success: false,
          message: 'Request host is not an approved webhook origin. Set WEBHOOK_ALLOWED_ORIGINS or use the configured app URL.',
        });
      }

      console.log('Setting up Telegram webhook:', webhookUrl);

      const success = await setupTelegramWebhook(webhookUrl);

      if (success) {
        res.json({
          success: true,
          message: 'Webhook set up successfully',
          webhookUrl
        });
      } else {
        res.status(500).json({
          success: false,
          message: 'Failed to set up webhook',
          webhookUrl
        });
      }
    } catch (error) {
      console.error('Auto-setup webhook error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Test endpoint removed - bot uses inline buttons only
  app.get('/api/telegram/test/:chatId', async (req: any, res) => {
    res.json({
      success: false,
      message: 'Test endpoint removed - bot uses inline buttons only'
    });
  });

  // Admin identity check — returns whether the current user is an admin
  // Checks: SUPER_ADMIN_ID/TELEGRAM_ADMIN_ID env → TELEGRAM_ADMIN_IDS env → DB admin_roles table
  // Returns: { isAdmin, role, permissions, name }
  app.get('/api/admin/check', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) return res.json({ isAdmin: false, role: null, permissions: [], name: null });
      const user = await storage.getUser(userId);
      const telegramId = user?.telegram_id || '';
      const devStatus = process.env.NODE_ENV === 'development' && !!process.env.DEV_ADMIN_ID && telegramId === process.env.DEV_ADMIN_ID;

      // Check env vars + DB (isAdminAsync covers both)
      const adminStatus = devStatus || await isAdminAsync(telegramId);
      if (!adminStatus) {
        return res.json({ isAdmin: false, role: null, permissions: [], name: null });
      }

      const roleInfo = await getAdminRole(telegramId);
      if (!roleInfo && !devStatus) {
        return res.json({ isAdmin: false, role: null, permissions: [], name: null });
      }
      return res.json({
        isAdmin: true,
        role: roleInfo?.role ?? 'super_admin',
        permissions: roleInfo?.permissions ?? ALL_PERMISSIONS,
        name: roleInfo?.name ?? 'Admin',
      });
    } catch {
      return res.json({ isAdmin: false, role: null, permissions: [], name: null });
    }
  });

  // --- Admin Role Management ---

  // List all admins (super admin first, then sub-admins from TELEGRAM_ADMIN_IDS + DB)
  app.get('/api/admin/admins', authenticateAdmin, async (req: any, res) => {
    try {
      const callerTelegramId = req.user?.telegramUser?.id?.toString() || '';
      const callerRole = await getAdminRole(callerTelegramId);
      if (!callerRole?.permissions.includes('manage_admins')) {
        return res.status(403).json({ message: 'Permission denied: manage_admins required' });
      }

      // The one true super admin (TELEGRAM_ADMIN_ID or SUPER_ADMIN_ID)
      const superAdminId = (process.env.TELEGRAM_ADMIN_ID || process.env.SUPER_ADMIN_ID || '').trim();

      // Sub-admins from TELEGRAM_ADMIN_IDS env var
      const subAdminEnvIds = (process.env.TELEGRAM_ADMIN_IDS || '')
        .split(',').map(s => s.trim()).filter(Boolean);

      // DB admin records
      const dbRecords = await db.select().from(adminRoles).orderBy(adminRoles.createdAt);
      const dbById = new Map(dbRecords.map(r => [r.telegramId, r]));

      const list: any[] = [];

      // 1. Super admin entry (always first, always super_admin role)
      if (superAdminId) {
        const rec = dbById.get(superAdminId);
        list.push({
          telegramId: superAdminId,
          name: rec?.name || 'Super Admin',
          role: 'super_admin',
          permissions: ALL_PERMISSIONS,
          addedBy: null,
          isSuperAdmin: true,
          isPrimary: true,
          createdAt: rec?.createdAt || null,
        });
      }

      // 2. Sub-admins from TELEGRAM_ADMIN_IDS env var
      subAdminEnvIds.forEach(id => {
        if (id === superAdminId) return; // skip if same as super admin
        const rec = dbById.get(id);
        let perms: string[] = [];
        try { perms = JSON.parse(rec?.permissions || '[]'); } catch { perms = ROLE_DEFAULT_PERMISSIONS[rec?.role || 'moderator'] || []; }
        list.push({
          telegramId: id,
          name: rec?.name || 'Admin',
          role: rec?.role || 'moderator',
          permissions: perms,
          addedBy: rec?.addedBy || null,
          isSuperAdmin: false,
          isPrimary: true,
          createdAt: rec?.createdAt || null,
        });
      });

      // 3. DB-only admins (added via admin panel by super admin)
      dbRecords.forEach(rec => {
        if (rec.telegramId === superAdminId) return; // already listed
        if (subAdminEnvIds.includes(rec.telegramId)) return; // already listed
        let perms: string[] = [];
        try { perms = JSON.parse(rec.permissions || '[]'); } catch { perms = ROLE_DEFAULT_PERMISSIONS[rec.role] || []; }
        list.push({
          telegramId: rec.telegramId,
          name: rec.name || 'Admin',
          role: rec.role,
          permissions: perms,
          addedBy: rec.addedBy || null,
          isSuperAdmin: false,
          isPrimary: false,
          createdAt: rec.createdAt || null,
        });
      });

      res.json({ admins: list });
    } catch (error) {
      console.error('Error listing admins:', error);
      res.status(500).json({ message: 'Failed to list admins' });
    }
  });

  // Add or update an admin
  app.post('/api/admin/admins', authenticateAdmin, async (req: any, res) => {
    try {
      const callerTelegramId = req.user?.telegramUser?.id?.toString() || '';
      const callerRole = await getAdminRole(callerTelegramId);
      if (!callerRole?.permissions.includes('manage_admins')) {
        return res.status(403).json({ message: 'Permission denied: manage_admins required' });
      }

      const { telegramId, name, role, permissions } = req.body;
      if (!telegramId || !role) {
        return res.status(400).json({ message: 'telegramId and role are required' });
      }
      if (!['super_admin', 'finance', 'moderator', 'content'].includes(role)) {
        return res.status(400).json({ message: 'Invalid role' });
      }

      const permsToSave = Array.isArray(permissions)
        ? permissions
        : (ROLE_DEFAULT_PERMISSIONS[role] || []);

      await db.insert(adminRoles).values({
        telegramId: telegramId.toString(),
        name: name || 'Admin',
        role,
        permissions: JSON.stringify(permsToSave),
        addedBy: callerTelegramId,
      }).onConflictDoUpdate({
        target: adminRoles.telegramId,
        set: {
          name: name || 'Admin',
          role,
          permissions: JSON.stringify(permsToSave),
          updatedAt: new Date(),
        }
      });

      res.json({ success: true, message: 'Admin saved' });
    } catch (error) {
      console.error('Error saving admin:', error);
      res.status(500).json({ message: 'Failed to save admin' });
    }
  });

  // Remove an admin from DB (only DB-added admins can be removed; env admins just get reset to super_admin)
  app.delete('/api/admin/admins/:telegramId', authenticateAdmin, async (req: any, res) => {
    try {
      const callerTelegramId = req.user?.telegramUser?.id?.toString() || '';
      const callerRole = await getAdminRole(callerTelegramId);
      if (!callerRole?.permissions.includes('manage_admins')) {
        return res.status(403).json({ message: 'Permission denied: manage_admins required' });
      }

      const targetId = req.params.telegramId;

      // Prevent self-removal
      if (targetId === callerTelegramId) {
        return res.status(400).json({ message: 'Cannot remove yourself' });
      }

      // Super admin can never be removed
      if (isSuperAdmin(targetId)) {
        return res.status(400).json({ message: 'Cannot remove the super admin (TELEGRAM_ADMIN_ID / SUPER_ADMIN_ID).' });
      }

      // Sub-admins in TELEGRAM_ADMIN_IDS env var cannot be removed via UI either
      const subEnvIds = (process.env.TELEGRAM_ADMIN_IDS || '')
        .split(',').map(s => s.trim()).filter(Boolean);
      if (subEnvIds.includes(targetId)) {
        return res.status(400).json({ message: 'Cannot remove env-configured admin. Remove from TELEGRAM_ADMIN_IDS env var instead.' });
      }

      await db.delete(adminRoles).where(eq(adminRoles.telegramId, targetId));
      res.json({ success: true, message: 'Admin removed' });
    } catch (error) {
      console.error('Error removing admin:', error);
      res.status(500).json({ message: 'Failed to remove admin' });
    }
  });

  // ── Admin-day helpers ────────────────────────────────────────────────────
  // Admin statistics use a daily period that starts at 18:30 UTC (= 12:00 AM IST)
  // and runs for 24 hours — one reset per day, matching the midnight IST boundary.
  function getAdminPeriodStart(): Date {
    const now = new Date();
    const boundary = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 18, 30, 0, 0));
    if (now >= boundary) return boundary;
    // Before 18:30 UTC today → admin day started yesterday at 18:30 UTC
    boundary.setUTCDate(boundary.getUTCDate() - 1);
    return boundary;
  }
  // Returns a stable YYYY-MM-DD key for the current admin day (changes at 18:30 UTC)
  function getAdminDayKey(): string {
    return getAdminPeriodStart().toISOString().slice(0, 10);
  }

  // Admin stats endpoint
  app.get('/api/admin/stats', authenticateAdmin, async (req: any, res) => {
    try {
      console.log('📊 Admin stats requested by:', req.user?.telegramUser?.id);

      // Admin "today" starts at 06:30 UTC (once-daily reset, = 12:00 PM IST)
      const adminPeriodStart = getAdminPeriodStart().toISOString();

      // Get various statistics for admin dashboard using drizzle
      const totalUsersCount = await db.select({ count: sql<number>`count(*)` }).from(users);
      const totalEarningsSum = await db.select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), '0')` }).from(earnings).where(and(eq(earnings.currency, 'GRAM'), sql`CAST(${earnings.amount} AS NUMERIC) > 0`));

      // Fixed status filters to match database values exactly
      const validStatuses = ['completed', 'success', 'paid', 'Approved'];
      const totalWithdrawalsSum = await db.select({ total: sql<string>`COALESCE(SUM(${withdrawals.amount}), '0')` }).from(withdrawals).where(and(sql`${withdrawals.status} IN ('completed', 'success', 'paid', 'Approved')`, sql`UPPER(COALESCE(${withdrawals.payoutCurrency}, ${withdrawals.method}, '')) = 'GRAM'`));
      const pendingWithdrawalsCount = await db.select({ count: sql<number>`count(*)` }).from(withdrawals).where(eq(withdrawals.status, 'pending'));
      const successfulWithdrawalsCount = await db.select({ count: sql<number>`count(*)` }).from(withdrawals).where(sql`${withdrawals.status} IN ('completed', 'success', 'paid', 'Approved')`);
      const rejectedWithdrawalsCount = await db.select({ count: sql<number>`count(*)` }).from(withdrawals).where(sql`LOWER(${withdrawals.status}) = 'rejected'`);

      const activePromosCount = await db.select({ count: sql<number>`count(*)` }).from(promoCodes).where(eq(promoCodes.isActive, true));

      // Daily active users — counted from 06:30 UTC (admin day start)
      const dailyActiveCount = await db.select({ count: sql<number>`count(distinct ${earnings.userId})` })
        .from(earnings)
        .where(sql`${earnings.createdAt} >= ${adminPeriodStart}::timestamptz`);

      const totalAdsSum = await db.select({ total: sql<number>`COALESCE(SUM(${users.adsWatched}), 0)` }).from(users);
      // Ads watched since 06:30 UTC today (admin day boundary, once-daily reset)
      const todayAdsSum = await db.select({ total: sql<number>`COUNT(*)` }).from(earnings)
        .where(sql`${earnings.createdAt} >= ${adminPeriodStart}::timestamptz AND ${earnings.source} IN ('ad_watch', 'mission_ad')`);
      const usdWithdrawnSum = totalWithdrawalsSum;

      const stats = {
        totalUsers: Number(totalUsersCount[0]?.count || 0),
        totalEarnings: totalEarningsSum[0]?.total || '0',
        totalWithdrawals: totalWithdrawalsSum[0]?.total || '0',
        usdWithdrawn: usdWithdrawnSum[0]?.total || '0',
        pendingWithdrawals: Number(pendingWithdrawalsCount[0]?.count || 0),
        successfulWithdrawals: Number(successfulWithdrawalsCount[0]?.count || 0),
        rejectedWithdrawals: Number(rejectedWithdrawalsCount[0]?.count || 0),
        activePromos: Number(activePromosCount[0]?.count || 0),
        dailyActiveUsers: Number(dailyActiveCount[0]?.count || 0),
        totalAdsWatched: Number(totalAdsSum[0]?.total || 0),
        todayAdsWatched: Number(todayAdsSum[0]?.total || 0),
      };

      console.log('✅ Admin stats calculated:', stats);
      res.json(stats);
    } catch (error) {
      console.error("Error fetching admin stats:", error);
      res.status(500).json({
        message: "Failed to fetch admin stats",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get admin settings
  app.get('/api/admin/settings', authenticateAdmin, async (req: any, res) => {
    try {
      const settings = await db.select().from(adminSettings);

      // Helper function to get setting value
      const getSetting = (key: string, defaultValue: any) => {
        const setting = settings.find(s => s.settingKey === key);
        return setting?.settingValue || defaultValue;
      };
      const getUsdReward = (usdKey: string, fallback: string) => {
        const raw = Number(getSetting(usdKey, fallback));
        return Number.isFinite(raw) && raw >= 0 ? raw : Number(fallback);
      };

      // Return all settings in format expected by frontend with NEW defaults
      res.json({
        turnstileEnabled: getSetting('turnstile_enabled', 'true') === 'true',
        mandatoryMembershipEnabled: getSetting('mandatory_membership_enabled', 'false') === 'true',
        spinEnabled: getSetting('spin_enabled', 'false') === 'true',
        spinFreePerDay: parseInt(getSetting('spin_free_per_day', '1')),
        spinBonusOnReferral: parseInt(getSetting('spin_bonus_on_referral', '0')),
        spinSegmentsJson: getSetting('spin_segments_json', ''),
        boostersEnabled: getSetting('boosters_enabled', 'false') === 'true',
        boostersJson: getSetting('boosters_json', ''),
        xpEnabled: getSetting('xp_enabled', 'false') === 'true',
        xpPerAd: parseFloat(getSetting('xp_per_ad', '1')),
        xpPerTask: parseFloat(getSetting('xp_per_task', '5')),
        xpPerCheckin: parseFloat(getSetting('xp_per_checkin', '10')),
        xpPerReferralActive: parseFloat(getSetting('xp_per_referral_active', '25')),
        levelThresholdsJson: getSetting('level_thresholds_json', ''),
        levelRewardsJson: getSetting('level_rewards_json', ''),
        achievementsJson: getSetting('achievements_json', ''),
        shopEnabled: getSetting('shop_enabled', 'false') === 'true',
        shopPlansJson: getSetting('shop_plans_json', ''),
        shopPerUserDailyCapUsd: parseFloat(getSetting('shop_per_user_daily_cap_usd', '0.02')),
        shopGlobalDailyCapUsd: parseFloat(getSetting('shop_global_daily_cap_usd', '5')),
        gameNavigationEnabled: getSetting('game_navigation_enabled', 'true') === 'true',
        dailyAdLimit: parseInt(getSetting('daily_ad_limit', '50')),
        rewardPerAd: getUsdReward('reward_per_ad_usd',  '0.01'),
        affiliateCommission: parseFloat(getSetting('affiliate_commission', '10')),
        l1CommissionPercent: Math.min(100, Math.max(0, parseFloat(getSetting('l1_commission_percent', '5')) || 0)),
        minimumWithdrawalGRAM: parseFloat(getSetting('minimum_withdrawal_usd', '500')), // Min GRAM withdrawal
        withdrawalFeeGRAM: parseFloat(getSetting('withdrawal_fee_usd', '7')), // GRAM withdrawal fee %
        channelTaskCost: parseFloat(getSetting('channel_task_cost_usd', '0.003')), // NEW: Channel cost in GRAM (admin only)
        botTaskCost: parseFloat(getSetting('bot_task_cost_usd', '0.003')), // NEW: Bot cost in GRAM (admin only)
        channelTaskCostTON: parseFloat(getSetting('channel_task_cost_ton', '0.0003')), // TON cost for regular users
        botTaskCostTON: parseFloat(getSetting('bot_task_cost_ton', '0.0003')), // TON cost for regular users
        channelTaskReward: getUsdReward('task_reward_no_verify_usd',  '0.001'),
        botTaskReward: getUsdReward('task_reward_no_verify_usd',  '0.001'),
        partnerTaskReward: getUsdReward('partner_task_reward_usd',  '0.002'),
        taskRewardNoVerify: getUsdReward('task_reward_no_verify_usd',  '0.001'),
        taskRewardWithVerify: getUsdReward('task_reward_with_verify_usd',  '0.005'),
        mysteryBoxMinRewardGRAM: getUsdReward('mystery_box_min_reward_usd',  '0.0001'),
        mysteryBoxMaxRewardGRAM: getUsdReward('mystery_box_max_reward_usd',  '0.001'),
        minimumClicks: parseInt(getSetting('minimum_clicks', '500')), // NEW: Min clicks for task creation
        seasonBroadcastActive: getSetting('season_broadcast_active', 'false') === 'true',
        autumnEventEnabled: getSetting('autumn_event_enabled', 'false') === 'true',
        hourlyAdLimit: parseInt(getSetting('hourly_ad_limit', '63')),
        referralJoinRewardGRAM: getUsdReward('referral_reward_join_usd',  '0.005'),
        referralActiveRewardGRAM: getUsdReward('referral_reward_active_usd',  '0.02'),
        referralAdsRequired: Math.max(0, parseInt(getSetting('referral_ads_required', '15')) || 0),
        // Daily task rewards
        streakReward: getUsdReward('streak_reward_usd',  '0.001'),
        shareTaskReward: getUsdReward('share_task_reward_usd',  '0.001'),
        communityTaskReward: getUsdReward('community_task_reward_usd',  '0.001'),
        // Withdrawal requirements
        withdrawalAdRequirementEnabled: getSetting('withdrawal_ad_requirement_enabled', 'true') === 'true',
        minimumAdsForWithdrawal: parseInt(getSetting('minimum_ads_for_withdrawal', '100')),
        withdrawalInviteRequirementEnabled: getSetting('withdrawal_invite_requirement_enabled', 'true') === 'true',
        minimumInvitesForWithdrawal: parseInt(getSetting('minimum_invites_for_withdrawal', '3')),
        withdrawalTaskRequirementEnabled: getSetting('withdrawal_task_requirement_enabled', 'true') === 'true',
        minimumTasksForWithdrawal: parseInt(getSetting('minimum_tasks_for_withdrawal', '10')),
        // Withdrawal packages
        withdrawalPackages: JSON.parse(getSetting('withdrawal_packages', '[{"usd":0.2},{"usd":0.4},{"usd":0.8}]')),
        taskCreationCost: parseFloat(getSetting('channel_task_cost_usd', '0.003')),
        // Weekly giveaway
        weeklyGiveawayAmount: parseFloat(getSetting('weekly_giveaway_amount', '10')),
        // Mission page ad platform settings
        monetagMissionReward: parseFloat(getSetting('monetag_mission_reward_usd', '0.01')),
        monetagMissionLimit: parseInt(getSetting('monetag_mission_limit', '25')),
        adexiumMissionReward: parseFloat(getSetting('adexium_mission_reward_usd', '0.01')),
        adexiumMissionLimit: parseInt(getSetting('adexium_mission_limit', '25')),
        gigaPubMissionReward: parseFloat(getSetting('giga_pub_mission_reward_usd', '0.01')),
        gigaPubMissionLimit: parseInt(getSetting('giga_pub_mission_limit', '25')),
        minimumWithdrawAmount: parseFloat(getSetting('minimumWithdrawAmount', '0.20')),
        maximumWithdrawAmount: parseFloat(getSetting('maximumWithdrawAmount', '0.50')),
        maxWithdrawalsPerDay: Math.max(1, parseInt(getSetting('max_withdrawals_per_day', getSetting('maxWithdrawalsPerDay', '1')), 10) || 1),
        // Daily mission rewards
        shareReferralReward: getUsdReward('share_referral_reward_usd',  '0.01'),
        checkAnnouncementReward: getUsdReward('check_announcement_reward_usd',  '0.01'),
        adsgramCheckinReward: getUsdReward('adsgram_checkin_reward_usd',  '0.01'),
        firstActiveReferralReward: getUsdReward('first_active_referral_reward_usd',  '0.025'),
        referralBioReward: getUsdReward('referral_bio_reward_usd',  '0.005'),
        ads10Reward: getUsdReward('ads_10_reward_usd',  '0.001'),
        ads30Reward: getUsdReward('ads_30_reward_usd',  '0'),
        // Per-provider ad card settings (with enabled/disabled status)
        adsgramAdLimit: parseInt(getSetting('adsgram_ad_limit', '40')),
        adsgramRewardPerAd: getUsdReward('adsgram_reward_per_ad_usd',  '0.02'),
        adsgramEnabled: getSetting('adsgram_enabled', 'true') === 'true',
        monetagAdLimit: parseInt(getSetting('monetag_ad_limit', '30')),
        monetagRewardPerAd: getUsdReward('monetag_reward_per_ad_usd',  '0.01'),
        monetagEnabled: getSetting('monetag_enabled', 'true') === 'true',
        gigapubAdLimit: parseInt(getSetting('gigapub_ad_limit', '30')),
        gigapubRewardPerAd: getUsdReward('gigapub_reward_per_ad_usd',  '0.01'),
        gigapubEnabled: getSetting('gigapub_enabled', 'true') === 'true',
        usladsAdLimit: parseInt(getSetting('uslads_ad_limit', '20')),
        usladsRewardPerAd: getUsdReward('uslads_reward_per_ad_usd',  '0.01'),
        usladsEnabled: getSetting('uslads_enabled', 'true') === 'true',
      });
    } catch (error) {
      console.error("Error fetching admin settings:", error);
      res.status(500).json({ message: "Failed to fetch admin settings" });
    }
  });

  // Update admin settings (handled by the route below)

  // Mission Ads Watch endpoint — per-platform reward from admin settings
  app.post('/api/missions/ads/watch', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { platform, sessionId, backgroundDuration, backgroundEntered } = req.body as {
        platform?: string; sessionId?: string; backgroundDuration?: number; backgroundEntered?: boolean;
      };

      if (!['monetag', 'gigapub'].includes(platform ?? '')) {
        return res.status(400).json({ success: false, message: 'Invalid platform' });
      }
      if (!hasTrustedRewardCallback(platform!)) {
        return res.status(503).json({
          success: false,
          message: `${platform} rewards are paused until trusted server-side ad verification is configured.`,
          errorType: 'provider_verification_unavailable',
        });
      }

      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      if (user.banned) return res.status(403).json({ success: false, message: 'Account banned' });

      // ── Server-authoritative session validation ───────────────────────────
      // Mission providers may keep the Mini App focused, so they do not use
      // AdsGram's minimize gate. They still need a server-measured watch
      // window before a pending session can be claimed.
      if (!sessionId || typeof sessionId !== 'string' || sessionId.length < 10) {
        return res.status(400).json({ success: false, message: "Invalid session. Please start a new ad session.", errorType: 'invalid_session' });
      }
      const [missionSession] = await db.select().from(adSessions).where(eq(adSessions.id, sessionId)).limit(1);
      if (!missionSession) {
        return res.status(400).json({ success: false, message: "Session was not pre-registered. Please start the ad flow again.", errorType: 'invalid_session' });
      }
      if (missionSession.userId !== String(userId) || missionSession.context !== 'mission_ad' || missionSession.adType !== platform) {
        return res.status(403).json({ success: false, message: "Session mismatch.", errorType: 'invalid_session' });
      }
      if (missionSession.status !== 'pending') {
        return res.status(400).json({ success: false, message: "Session already used. Please watch a new ad.", errorType: 'duplicate_session' });
      }
      const missionSessionAge = Date.now() - new Date(missionSession.registeredAt as any).getTime();
      if (missionSessionAge > AD_SESSION_MAX_AGE_MS) {
        return res.status(400).json({ success: false, message: "Session expired. Please start a new ad session.", errorType: 'invalid_session' });
      }
      const [missionProviderCallback] = await db.select({ id: adRewardCallbacks.id })
        .from(adRewardCallbacks)
        .where(and(
          eq(adRewardCallbacks.provider, platform!),
          eq(adRewardCallbacks.sessionId, sessionId),
        ))
        .limit(1);
      if (!missionProviderCallback) {
        return res.status(202).json({ success: false, pending: true, errorType: 'provider_verification_pending' });
      }
      const bgDuration = typeof backgroundDuration === 'number' ? backgroundDuration : 0;
      const bgEntered = backgroundEntered === true;
      // Get per-platform reward from admin settings
      const settings = await db.select().from(adminSettings);
      const getSetting = (key: string, def: string) => settings.find(s => s.settingKey === key)?.settingValue || def;

      const safeInt = (raw: string, fallback: number) => {
        const n = parseInt(raw, 10);
        return Number.isFinite(n) && n >= 0 ? n : fallback;
      };
      const safeFloat = (raw: string, fallback: number) => {
        const n = parseFloat(raw);
        return Number.isFinite(n) && n >= 0 ? n : fallback;
      };

      let reward: number;
      let limit: number;
      switch (platform) {
        case 'monetag':
          reward = safeFloat(getSetting('monetag_mission_reward_usd', '0.01'), 0.01);
          limit = safeInt(getSetting('monetag_mission_limit', '25'), 25);
          break;
        case 'gigapub':
          reward = safeFloat(getSetting('giga_pub_mission_reward_usd', '0.01'), 0.01);
          limit = safeInt(getSetting('giga_pub_mission_limit', '25'), 25);
          break;
        default:
          reward = 0.01;
          limit = 25;
      }

      // Atomically claim the session (only succeeds if still 'pending') before
      // granting anything — this is what prevents a duplicated/resumed request
      // for the same session from being rewarded twice.
      const [claimedMissionSession] = await db.update(adSessions)
        .set({ status: 'used', usedAt: new Date(), backgroundEntered: bgEntered, backgroundDurationMs: bgDuration })
        .where(and(eq(adSessions.id, sessionId), eq(adSessions.status, 'pending')))
        .returning({ id: adSessions.id });
      if (!claimedMissionSession) {
        return res.status(400).json({ success: false, message: "Session already used. Please watch a new ad.", errorType: 'duplicate_session' });
      }

      // Atomically increment today's claim counter for this user/platform and
      // enforce the admin-configured daily limit. This prevents the endpoint
      // from being called an unlimited number of times to mint Gold.
      const resetDate = new Date().toISOString().slice(0, 10); // UTC YYYY-MM-DD
      const [counter] = await db
        .insert(missionAdClaims)
        .values({ userId, platform, resetDate, count: 1 })
        .onConflictDoUpdate({
          target: [missionAdClaims.userId, missionAdClaims.platform, missionAdClaims.resetDate],
          set: { count: sql`${missionAdClaims.count} + 1`, updatedAt: new Date() },
        })
        .returning({ count: missionAdClaims.count });

      if (counter.count > limit) {
        return res.status(429).json({
          success: false,
          message: `Daily limit reached for ${platform} (${limit}/day). Try again tomorrow.`,
        });
      }

      await storage.addEarning({
        userId,
        amount: String(reward),
        source: 'mission_ad',
        description: `Mission ad reward (${platform})`,
      });

      return res.json({ success: true, reward, claimsToday: counter.count, dailyLimit: limit });
    } catch (error) {
      console.error('Error in mission ad watch:', error);
      return res.status(500).json({ success: false, message: 'Internal error' });
    }
  });

  // Create or Update Task (Admin)
  app.post('/api/admin/tasks', authenticateAdmin, async (req: any, res) => {
    try {
      const taskData = req.body;
      const [task] = await db.insert(dailyTasks)
        .values({
          ...taskData,
          createdAt: new Date(),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: dailyTasks.id,
          set: {
            ...taskData,
            updatedAt: new Date()
          }
        })
        .returning();
      res.json(task);
    } catch (error) {
      console.error("Error creating/updating task:", error);
      res.status(500).json({ message: "Failed to save task" });
    }
  });

  // Create or Update Promo (Admin)
  app.post('/api/admin/promos', authenticateAdmin, async (req: any, res) => {
    try {
      const promoData = req.body;
      const [promo] = await db.insert(promoCodes)
        .values({
          ...promoData,
          createdAt: new Date(),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: promoCodes.id,
          set: {
            ...promoData,
            updatedAt: new Date()
          }
        })
        .returning();
      res.json(promo);
    } catch (error) {
      console.error("Error creating/updating promo:", error);
      res.status(500).json({ message: "Failed to save promo" });
    }
  });

  // Admin settings update (Optimized)
  app.put('/api/admin/settings', authenticateAdmin, async (req: any, res) => {
    try {
      const settingsData = req.body;
      console.log('📝 Updating admin settings:', settingsData);

      // Proper camelCase → snake_case that handles acronyms (Gold, GRAM, BUG, etc.)
      const toSnakeCase2 = (key: string): string =>
        key
          .replace(/([a-z\d])([A-Z])/g, '$1_$2')
          .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
          .toLowerCase();

      if ('mandatoryMembershipEnabled' in settingsData || 'mandatory_membership_enabled' in settingsData) {
        // Apply the new membership requirement immediately, no restart.
        invalidateMembershipSettingCache();
      }
      // Bonus wheel: validate segments/limits against hard caps before saving.
      const spinSegRaw = settingsData.spinSegmentsJson ?? settingsData.spin_segments_json;
      if (spinSegRaw !== undefined && spinSegRaw !== null && String(spinSegRaw).trim() !== '') {
        if (!validateSpinSegments(spinSegRaw)) {
          return res.status(400).json({ message: `Invalid spin segments: need 3-12 segments, cash/lucky amounts ≤ $${SPIN_MAX_SEGMENT_USD}, expected value ≤ $${SPIN_MAX_EV_USD} per spin.` });
        }
      }
      const boostersRaw = settingsData.boostersJson ?? settingsData.boosters_json;
      if (boostersRaw !== undefined && boostersRaw !== null && String(boostersRaw).trim() !== '') {
        if (!validateBoosters(boostersRaw)) {
          return res.status(400).json({ message: `Invalid boosters: need 1-8 items, adsRequired 1-20, bonusUsd ≤ $${BOOSTER_MAX_BONUS_USD}, durationHours 1-24.` });
        }
      }
      // XP: validate JSON configs against hard caps before saving.
      const xpJsonChecks: Array<[string[], (v: any) => boolean, string]> = [
        [['levelThresholdsJson', 'level_thresholds_json'], (v) => validateThresholds(v) !== null, 'Invalid level thresholds: need 1-50 strictly increasing positive integers.'],
        [['levelRewardsJson', 'level_rewards_json'], (v) => validateLevelRewards(v) !== null, 'Invalid level rewards: levels 2-100, each reward $0-$0.01.'],
        [['achievementsJson', 'achievements_json'], (v) => validateAchievements(v) !== null, 'Invalid achievements: check keys, metrics, targets and reward ≤ $0.01.'],
      ];
      for (const [keys, ok, msg] of xpJsonChecks) {
        for (const k of keys) {
          const v = (settingsData as any)[k];
          if (v !== undefined && v !== null && String(v).trim() !== '' && !ok(v)) {
            return res.status(400).json({ message: msg });
          }
        }
      }
      for (const key of ['xpPerAd', 'xp_per_ad', 'xpPerTask', 'xp_per_task', 'xpPerCheckin', 'xp_per_checkin', 'xpPerReferralActive', 'xp_per_referral_active']) {
        const v = (settingsData as any)[key];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          const n = Number(v);
          if (!Number.isFinite(n) || n < 0 || n > 1000) return res.status(400).json({ message: `${key} must be between 0 and 1000.` });
        }
      }
      const shopPlansRaw = settingsData.shopPlansJson ?? settingsData.shop_plans_json;
      if (shopPlansRaw !== undefined && shopPlansRaw !== null && String(shopPlansRaw).trim() !== '') {
        if (!validateShopPlans(shopPlansRaw)) {
          return res.status(400).json({ message: 'Invalid shop plans: check keys, kinds, TON prices, daily rates (≤$0.05 effective) and durations.' });
        }
      }
      for (const entry of [
        { keys: ['shopPerUserDailyCapUsd', 'shop_per_user_daily_cap_usd'], max: 0.1 },
        { keys: ['shopGlobalDailyCapUsd', 'shop_global_daily_cap_usd'], max: 10000 },
      ]) {
        const v = (settingsData as any)[entry.keys[0]] ?? (settingsData as any)[entry.keys[1]];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          const n = Number(v);
          if (!Number.isFinite(n) || n <= 0 || n > entry.max) return res.status(400).json({ message: `${entry.keys[0]} must be > 0 and ≤ ${entry.max}.` });
        }
      }
      for (const [key, max] of [['spinFreePerDay', 3], ['spin_free_per_day', 3], ['spinBonusOnReferral', 1], ['spin_bonus_on_referral', 1]] as const) {
        const v = (settingsData as any)[key];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          const n = parseInt(String(v), 10);
          if (!Number.isFinite(n) || n < 0 || n > max) {
            return res.status(400).json({ message: `${key} must be between 0 and ${max}.` });
          }
        }
      }
      const updatePromises = Object.entries(settingsData).map(async ([key, value]) => {
        if (value === undefined || value === null) return;
        const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value);

        await db.insert(adminSettings)
          .values({
            settingKey: key,
            settingValue: stringValue,
            updatedAt: new Date()
          })
          .onConflictDoUpdate({
            target: adminSettings.settingKey,
            set: {
              settingValue: stringValue,
              updatedAt: new Date()
            }
          });

        const snakeKey = toSnakeCase2(key);
        if (snakeKey !== key) {
          await db.insert(adminSettings)
            .values({
              settingKey: snakeKey,
              settingValue: stringValue,
              updatedAt: new Date()
            })
            .onConflictDoUpdate({
              target: adminSettings.settingKey,
              set: {
                settingValue: stringValue,
                updatedAt: new Date()
              }
            });
        }
      });

      await Promise.all(updatePromises);

      // Broadcast update
      broadcastUpdate({
        type: 'settings_updated',
        message: 'App settings have been updated by admin'
      });

      res.json({ success: true, message: "Settings updated successfully" });
    } catch (error) {
      console.error("Error updating admin settings:", error);
      res.status(500).json({ success: false, message: "Failed to update admin settings" });
    }
  });

  // Toggle season broadcast
  app.post('/api/admin/season-broadcast', authenticateAdmin, async (req: any, res) => {
    try {
      const { active } = req.body;

      if (active === undefined) {
        return res.status(400).json({ message: "active field is required" });
      }

      await db.execute(sql`
        INSERT INTO admin_settings (setting_key, setting_value, updated_at)
        VALUES ('season_broadcast_active', ${active ? 'true' : 'false'}, NOW())
        ON CONFLICT (setting_key)
        DO UPDATE SET setting_value = ${active ? 'true' : 'false'}, updated_at = NOW()
      `);

      res.json({
        success: true,
        message: active ? "Season broadcast enabled" : "Season broadcast disabled",
        active
      });
    } catch (error) {
      console.error("Error toggling season broadcast:", error);
      res.status(500).json({ success: false, message: "Failed to toggle season broadcast" });
    }
  });

  // Send task notification to all users who have at least one incomplete running task
  app.post('/api/admin/notify-incomplete-tasks', authenticateAdmin, async (req: any, res) => {
    try {
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const { getBotUsername: getBotUsernameForTaskNotice } = await import('./telegram');
      const botUsername = await getBotUsernameForTaskNotice();

      if (!botToken) {
        return res.status(400).json({ success: false, message: 'Bot token not configured' });
      }

      // Check if there are any running tasks at all
      const runningTasks = await db.select({ id: advertiserTasks.id })
        .from(advertiserTasks)
        .where(eq(advertiserTasks.status, 'running'));

      if (runningTasks.length === 0) {
        return res.json({ success: true, message: 'No running tasks found', details: { sent: 0, failed: 0 } });
      }

      // Find users who have NOT clicked at least one of the running tasks
      // i.e. users with telegram_id where at least one running task has no click from them
      const allUsersWithTg = await db.select({
        telegramId: users.telegram_id,
        id: users.id
      }).from(users).where(sql`${users.telegram_id} ~ '^[0-9]+$' AND CAST(${users.telegram_id} AS BIGINT) > 0`);

      // Get all (taskId, userId) pairs that have been clicked
      const clickedPairs = await db.select({ taskId: taskClicks.taskId, userId: taskClicks.publisherId })
        .from(taskClicks)
        .where(sql`${taskClicks.taskId} IN (${sql.join(runningTasks.map(t => sql`${t.id}`), sql`, `)})`);

      const clickedSet = new Set(clickedPairs.map(c => `${c.taskId}:${c.userId}`));
      const runningTaskIds = runningTasks.map(t => t.id);

      // Keep only users who have at least one running task they haven't clicked
      const eligibleUsers = allUsersWithTg.filter(user => {
        return runningTaskIds.some(taskId => !clickedSet.has(`${taskId}:${user.id}`));
      });

      const message = `🚀 New task added!\n💸 Complete it now to claim your reward!`;

      const replyMarkup = {
        inline_keyboard: [[
          {
            text: '👉 Complete Tasks 👈',
            url: `https://t.me/${botUsername}?start=tasks`,
          }
        ]]
      };

      let successCount = 0;
      let failCount = 0;

      for (const user of eligibleUsers) {
        if (user.telegramId) {
          const sent = await sendUserTelegramNotification(user.telegramId, message, replyMarkup, 'HTML');
          if (sent) successCount++;
          else failCount++;
        }
      }

      res.json({
        success: true,
        message: `Task notifications sent to eligible users`,
        details: {
          eligible: eligibleUsers.length,
          sent: successCount,
          failed: failCount,
        }
      });
    } catch (error) {
      console.error('Error sending task notifications:', error);
      res.status(500).json({ success: false, message: 'Failed to send task notifications' });
    }
  });

  // Broadcast message to all users (for admin use)
  app.post('/api/admin/broadcast', authenticateAdmin, async (req: any, res) => {
    try {
      const { message } = req.body;

      if (!message) {
        return res.status(400).json({ message: "Message is required" });
      }

      // Get all users with Telegram IDs
      const allUsers = await db.select({
        telegramId: users.telegram_id
      }).from(users).where(sql`${users.telegram_id} IS NOT NULL`);

      let successCount = 0;
      let failCount = 0;

      // Send message to each user
      for (const user of allUsers) {
        if (user.telegramId) {
          const sent = await sendUserTelegramNotification(user.telegramId, message);
          if (sent) {
            successCount++;
          } else {
            failCount++;
          }
        }
      }

      res.json({
        success: true,
        message: `Broadcast sent`,
        details: {
          total: allUsers.length,
          sent: successCount,
          failed: failCount
        }
      });
    } catch (error) {
      console.error("Error broadcasting message:", error);
      res.status(500).json({ message: "Failed to broadcast message" });
    }
  });

  // Admin chart analytics endpoint - get real time-series data
  // ?range=day   → last 24 hours, grouped by hour
  // ?range=week  → last 7 days, grouped by day (default)
  // ?range=month → last 30 days, grouped by day
  app.get('/api/admin/analytics/chart', authenticateAdmin, async (req: any, res) => {
    try {
      const range = (req.query.range === 'day' || req.query.range === 'month') ? req.query.range : 'week';

      let rows: any[];
      let cumulativeBeforeWindow: number;

      if (range === 'day') {
        const result = await db.execute(sql`
          WITH hour_series AS (
            SELECT generate_series(
              date_trunc('hour', NOW() - INTERVAL '23 hours'),
              date_trunc('hour', NOW()),
              INTERVAL '1 hour'
            ) AS hour
          ),
          hourly_stats AS (
            SELECT date_trunc('hour', e.created_at) as hour,
              COUNT(DISTINCT e.user_id) as active_users,
              COALESCE(SUM(CASE WHEN UPPER(e.currency) = 'GRAM' THEN e.amount ELSE 0 END), 0) as earnings
            FROM ${earnings} e
            WHERE e.created_at >= NOW() - INTERVAL '24 hours'
            GROUP BY date_trunc('hour', e.created_at)
          ),
          hourly_withdrawals AS (
            SELECT date_trunc('hour', w.created_at) as hour,
              COALESCE(SUM(w.amount), 0) as withdrawals
            FROM ${withdrawals} w
            WHERE w.created_at >= NOW() - INTERVAL '24 hours'
              AND w.status IN ('completed', 'success', 'paid', 'Approved')
              AND UPPER(COALESCE(w.payout_currency, w.method, '')) = 'GRAM'
            GROUP BY date_trunc('hour', w.created_at)
          ),
          hourly_user_count AS (
            SELECT date_trunc('hour', u.created_at) as hour,
              COUNT(*) as new_users
            FROM ${users} u
            WHERE u.created_at >= NOW() - INTERVAL '24 hours'
            GROUP BY date_trunc('hour', u.created_at)
          )
          SELECT hs.hour as period_key,
            COALESCE(s.active_users, 0) as active_users,
            COALESCE(s.earnings, 0) as earnings,
            COALESCE(w.withdrawals, 0) as withdrawals,
            COALESCE(u.new_users, 0) as new_users
          FROM hour_series hs
          LEFT JOIN hourly_stats s ON hs.hour = s.hour
          LEFT JOIN hourly_withdrawals w ON hs.hour = w.hour
          LEFT JOIN hourly_user_count u ON hs.hour = u.hour
          ORDER BY hs.hour ASC
        `);
        rows = result.rows;
        const before = await db.select({ count: sql<number>`count(*)` })
          .from(users)
          .where(sql`${users.createdAt} < NOW() - INTERVAL '23 hours'`);
        cumulativeBeforeWindow = Number(before[0]?.count || 0);
      } else {
        const daysBack = range === 'month' ? 29 : 6;
        const result = await db.execute(sql`
          WITH date_series AS (
            SELECT generate_series(
              CURRENT_DATE - ${sql.raw(`INTERVAL '${daysBack} days'`)},
              CURRENT_DATE,
              INTERVAL '1 day'
            )::date AS date
          ),
          daily_stats AS (
            SELECT DATE(e.created_at) as date,
              COUNT(DISTINCT e.user_id) as active_users,
              COALESCE(SUM(CASE WHEN UPPER(e.currency) = 'GRAM' THEN e.amount ELSE 0 END), 0) as earnings
            FROM ${earnings} e
            WHERE e.created_at >= CURRENT_DATE - ${sql.raw(`INTERVAL '${daysBack} days'`)}
            GROUP BY DATE(e.created_at)
          ),
          daily_withdrawals AS (
            SELECT DATE(w.created_at) as date,
              COALESCE(SUM(w.amount), 0) as withdrawals
            FROM ${withdrawals} w
            WHERE w.created_at >= CURRENT_DATE - ${sql.raw(`INTERVAL '${daysBack} days'`)}
              AND w.status IN ('completed', 'success', 'paid', 'Approved')
              AND UPPER(COALESCE(w.payout_currency, w.method, '')) = 'GRAM'
            GROUP BY DATE(w.created_at)
          ),
          daily_user_count AS (
            SELECT DATE(u.created_at) as date,
              COUNT(*) as new_users
            FROM ${users} u
            WHERE u.created_at >= CURRENT_DATE - ${sql.raw(`INTERVAL '${daysBack} days'`)}
            GROUP BY DATE(u.created_at)
          )
          SELECT ds.date as period_key,
            COALESCE(s.active_users, 0) as active_users,
            COALESCE(s.earnings, 0) as earnings,
            COALESCE(w.withdrawals, 0) as withdrawals,
            COALESCE(u.new_users, 0) as new_users
          FROM date_series ds
          LEFT JOIN daily_stats s ON ds.date = s.date
          LEFT JOIN daily_withdrawals w ON ds.date = w.date
          LEFT JOIN daily_user_count u ON ds.date = u.date
          ORDER BY ds.date ASC
        `);
        rows = result.rows;
        const before = await db.select({ count: sql<number>`count(*)` })
          .from(users)
          .where(sql`${users.createdAt} < CURRENT_DATE - ${sql.raw(`INTERVAL '${daysBack} days'`)}`);
        cumulativeBeforeWindow = Number(before[0]?.count || 0);
      }

      let cumulativeUsers = cumulativeBeforeWindow;
      const chartData = rows.map((row: any) => {
        cumulativeUsers += Number(row.new_users || 0);
        const label = range === 'day'
          ? new Date(row.period_key).toLocaleTimeString('en-US', { hour: 'numeric', hour12: true })
          : new Date(row.period_key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return {
          period: label,
          users: Number(cumulativeUsers),
          earnings: parseFloat(row.earnings || '0'),
          withdrawals: parseFloat(row.withdrawals || '0'),
          activeUsers: Number(row.active_users || 0)
        };
      });

      res.json({
        success: true,
        range,
        data: chartData
      });
    } catch (error) {
      console.error("Error fetching chart analytics:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch analytics data"
      });
    }
  });


  // Admin user tracking endpoint - search by UID/referral code OR user ID
  app.get('/api/admin/user-tracking/:uid', authenticateAdmin, async (req: any, res) => {
    try {
      const { uid } = req.params;

      // Search user by referral code OR user ID
      const userResults = await db
        .select()
        .from(users)
        .where(sql`${users.referralCode} = ${uid} OR ${users.id} = ${uid}`)
        .limit(1);

      if (userResults.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'User not found - please check the UID/ID and try again'
        });
      }

      const user = userResults[0];

      // Get withdrawal count
      const withdrawalCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(withdrawals)
        .where(eq(withdrawals.userId, user.id));

      // Get referral count
      const referralCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(referrals)
        .where(eq(referrals.referrerId, user.id));

      res.json({
        success: true,
        user: {
          uid: user.referralCode,
          userId: user.id,
          gramBalance: user.gramBalance,
          totalEarnings: user.totalEarned,
          withdrawalCount: withdrawalCount[0]?.count || 0,
          referralCount: referralCount[0]?.count || 0,
          status: user.banned ? 'Banned' : 'Active',
          joinedDate: user.createdAt,
          adsWatched: user.adsWatched,
          walletAddress: user.payoutWalletAddress || user.usdtWalletAddress || 'Not set'
        }
      });
    } catch (error) {
      console.error("Error fetching user tracking:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch user data"
      });
    }
  });

  // Admin users endpoint
  // Admin users list
  app.get('/api/admin/users', authenticateAdmin, async (req: any, res) => {
    try {
      const q = (req.query.q as string || '').trim();
      const page = Math.max(1, parseInt(req.query.page as string || '1'));
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string || '50')));
      const offset = (page - 1) * limit;

      // Optional status filter: ?status=active|banned
      const statusFilter = (req.query.status as string || '').trim().toLowerCase();

      // Build WHERE clause for search + optional status filter — done in SQL for performance
      const conditions: any[] = [];
      if (q) {
        conditions.push(sql`(
            u.telegram_id ILIKE ${'%' + q + '%'} OR
            u.first_name  ILIKE ${'%' + q + '%'} OR
            u.last_name   ILIKE ${'%' + q + '%'} OR
            u.username    ILIKE ${'%' + q + '%'} OR
            u.referral_code ILIKE ${'%' + q + '%'} OR
            u.personal_code ILIKE ${'%' + q + '%'}
          )`);
      }
      if (statusFilter === 'active') conditions.push(sql`(u.banned IS NULL OR u.banned = false)`);
      if (statusFilter === 'banned') conditions.push(sql`u.banned = true`);
      const whereClause = conditions.length > 0
        ? sql`WHERE ${sql.join(conditions, sql` AND `)}`
        : sql``;

      // Count total matching users (fast — no data transfer)
      const countResult = await db.execute(sql`
        SELECT COUNT(*) AS total FROM users u ${whereClause}
      `);
      const total = parseInt((countResult.rows[0] as any)?.total || '0');

      // Fetch only the current page
      const pageResult = await db.execute(sql`
        SELECT
          u.id, u.telegram_id, u.username, u.first_name, u.last_name,
          u.usd_balance, u.ton_balance, u.total_earned, u.friends_invited,
          u.banned, u.ads_watched, u.platform, u.created_at, u.last_login_at
        FROM users u
        ${whereClause}
        ORDER BY u.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);

      const mappedUsers = (pageResult.rows as any[]).map(u => ({
        id: u.id,
        telegramId: u.telegram_id,
        telegram_id: u.telegram_id,
        username: u.username,
        firstName: u.first_name,
        lastName: u.last_name,
        gramBalance: u.usd_balance?.toString() || '0',
        tonBalance: u.ton_balance?.toString() || '0',
        totalEarned: u.total_earned?.toString() || '0',
        friendsInvited: u.friends_invited || 0,
        referralCode: u.referral_code,
        personalCode: u.personal_code,
                usdtWalletAddress: u.usdt_wallet_address,
                referrerUid: u.referred_by,
        banned: u.banned || false,
        adsWatched: u.ads_watched || 0,
        platform: u.platform || null,
        createdAt: u.created_at,
        lastLoginAt: u.last_login_at,
      }));

      res.json({
        users: mappedUsers,
        total,
        page,
        totalPages: Math.ceil(total / limit),
        limit,
      });
    } catch (error) {
      console.error("Error fetching admin users:", error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  // GET /api/admin/users/:id — fetch a single user in the same shape as the
  // list endpoint above, so any admin-panel list that references a user by
  // id (e.g. clicking a referral in the Friends tab) can open their profile.
  app.get('/api/admin/users/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const result = await db.execute(sql`
        SELECT
          u.id, u.telegram_id, u.username, u.first_name, u.last_name,
          u.usd_balance, u.ton_balance, u.total_earned, u.friends_invited,
          u.banned, u.banned_reason, u.banned_at,
          u.ads_watched, u.ads_watched_today, u.daily_ads_watched,
          u.monetag_ads_watched_today, u.gigapub_ads_watched_today, u.last_ad_watch,
          u.platform, u.created_at, u.last_login_at
        FROM users u
        WHERE u.id = ${id}
        LIMIT 1
      `);

      const u = (result.rows as any[])[0];
      if (!u) return res.status(404).json({ success: false, message: 'User not found' });

      res.json({
        success: true,
        user: {
          id: u.id,
          telegramId: u.telegram_id,
          telegram_id: u.telegram_id,
          username: u.username,
          firstName: u.first_name,
          lastName: u.last_name,
            gramBalance: u.usd_balance?.toString() || '0',
          tonBalance: u.ton_balance?.toString() || '0',
          totalEarned: u.total_earned?.toString() || '0',
          friendsInvited: u.friends_invited || 0,
          referralCode: u.referral_code,
          personalCode: u.personal_code,
                    usdtWalletAddress: u.usdt_wallet_address,
                    referrerUid: u.referred_by,
          banned: u.banned || false,
          bannedReason: u.banned_reason,
          bannedAt: u.banned_at,
          adsWatched: u.ads_watched || 0,
          adsWatchedToday: u.ads_watched_today || 0,
          dailyAdsWatched: u.daily_ads_watched || 0,
          monetagAdsWatchedToday: u.monetag_ads_watched_today || 0,
          gigapubAdsWatchedToday: u.gigapub_ads_watched_today || 0,
          usladsAdsWatchedToday: u.uslads_ads_watched_today || 0,
          lastAdWatch: u.last_ad_watch,
          platform: u.platform || null,
          createdAt: u.created_at,
          lastLoginAt: u.last_login_at,
        },
      });
    } catch (error) {
      console.error('❌ Error fetching admin user:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch user' });
    }
  });

  // Admin banned users endpoint
  app.get('/api/admin/banned-users', authenticateAdmin, async (req: any, res) => {
    try {
      const allUsers = await storage.getAllUsers();
      const bannedUsers = allUsers.filter(user => user.banned);
      res.json(bannedUsers);
    } catch (error) {
      console.error("Error fetching banned users:", error);
      res.status(500).json({ message: "Failed to fetch banned users" });
    }
  });

  // Admin ban/unban user endpoint (by URL param)
  app.post('/api/admin/users/:id/ban', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { banned } = req.body;

      await storage.updateUserBanStatus(id, banned);

      res.json({
        success: true,
        message: banned ? 'User banned successfully' : 'User unbanned successfully'
      });
    } catch (error) {
      console.error("Error updating user ban status:", error);
      res.status(500).json({ message: "Failed to update user status" });
    }
  });

  // Admin ban/unban user endpoint (by body)
  app.post('/api/admin/users/ban', authenticateAdmin, async (req: any, res) => {
    try {
      const { userId, banned, reason } = req.body;

      if (!userId) {
        return res.status(400).json({ success: false, message: "User ID is required" });
      }

      // Get admin user ID for logging
      const adminUserId = req.user?.telegramUser?.id?.toString() || 'admin';

      await storage.updateUserBanStatus(userId, banned, reason, adminUserId);

      res.json({
        success: true,
        message: banned ? 'User banned successfully' : 'User unbanned successfully'
      });
    } catch (error) {
      console.error("Error updating user ban status:", error);
      res.status(500).json({ success: false, message: "Failed to update user status" });
    }
  });

  // Admin get ban logs endpoint with filtering
  app.get('/api/admin/ban-logs', authenticateAdmin, async (req: any, res) => {
    try {
      const { getBanLogs } = await import('./deviceTracking');
      const limit = parseInt(req.query.limit as string) || 100;
      const filters: any = {};

      if (req.query.deviceId) filters.deviceId = req.query.deviceId;
      if (req.query.ip) filters.ip = req.query.ip;
      if (req.query.reason) filters.reason = req.query.reason;
      if (req.query.banType) filters.banType = req.query.banType;
      if (req.query.startDate) filters.startDate = new Date(req.query.startDate);
      if (req.query.endDate) filters.endDate = new Date(req.query.endDate);

      const logs = await getBanLogs(limit, Object.keys(filters).length > 0 ? filters : undefined);

      res.json({ success: true, logs });
    } catch (error) {
      console.error("Error fetching ban logs:", error);
      res.status(500).json({ success: false, message: "Failed to fetch ban logs" });
    }
  });

  // Admin get banned users with full details for admin panel
  app.get('/api/admin/banned-users-details', authenticateAdmin, async (req: any, res) => {
    try {
      const { getBannedUsersWithDetails } = await import('./deviceTracking');
      const bannedUsers = await getBannedUsersWithDetails();

      res.json({ success: true, bannedUsers });
    } catch (error) {
      console.error("Error fetching banned users details:", error);
      res.status(500).json({ success: false, message: "Failed to fetch banned users" });
    }
  });

  // Admin linked-account view. Device identity is the hard link; IP is shown
  // as supporting information only because shared networks are common.
  app.get('/api/admin/secondary-accounts', authenticateAdmin, async (_req: any, res) => {
    try {
      const result = await db.execute(sql`
        WITH ranked AS (
          SELECT
            u.*,
            ROW_NUMBER() OVER (
              PARTITION BY u.device_id
              ORDER BY u.created_at NULLS LAST, u.id
            ) AS device_rank
          FROM users u
          WHERE u.device_id IS NOT NULL AND TRIM(u.device_id) <> ''
        )
        SELECT
          secondary.id AS secondary_id,
          secondary.telegram_id AS secondary_telegram_id,
          secondary.username AS secondary_username,
          secondary.first_name AS secondary_first_name,
          secondary.last_name AS secondary_last_name,
          secondary.banned AS secondary_banned,
          secondary.banned_reason AS secondary_banned_reason,
          secondary.device_id,
          secondary.last_login_ip AS secondary_last_login_ip,
          secondary.created_at AS secondary_created_at,
          primary_user.id AS primary_id,
          primary_user.telegram_id AS primary_telegram_id,
          primary_user.username AS primary_username,
          primary_user.first_name AS primary_first_name,
          primary_user.last_name AS primary_last_name,
          primary_user.created_at AS primary_created_at
        FROM ranked secondary
        JOIN ranked primary_user
          ON primary_user.device_id = secondary.device_id
         AND primary_user.device_rank = 1
        WHERE secondary.device_rank > 1
        ORDER BY secondary.created_at DESC NULLS LAST
      `);
      res.json({ success: true, accounts: result.rows });
    } catch (error) {
      console.error('Error fetching secondary accounts:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch secondary accounts' });
    }
  });

  // Admin: manually trigger full referral repair (sync + activate)
  app.post('/api/admin/referrals/sync', authenticateAdmin, async (req: any, res) => {
    try {
      console.log('🔧 Admin triggered fullReferralRepair');
      const stats = await storage.fullReferralRepair();
      res.json({ success: true, stats });
    } catch (error) {
      console.error('Error in admin referral sync:', error);
      res.status(500).json({ success: false, message: 'Referral sync failed' });
    }
  });

  // Admin: manually link two users by referral code (recover missed referral links)
  app.post('/api/admin/referrals/manual-link', authenticateAdmin, async (req: any, res) => {
    try {
      const { referrerCode, refereeId } = req.body;
      if (!referrerCode || !refereeId) {
        return res.status(400).json({ success: false, message: 'referrerCode and refereeId are required' });
      }
      const referrer = await storage.getUserByReferralCode(referrerCode);
      if (!referrer) {
        return res.status(404).json({ success: false, message: `Referrer not found for code: ${referrerCode}` });
      }
      const referee = await storage.getUser(refereeId);
      if (!referee) {
        return res.status(404).json({ success: false, message: `Referee user not found: ${refereeId}` });
      }
      if (referrer.id === referee.id) {
        return res.status(400).json({ success: false, message: 'Cannot self-refer' });
      }
      const existing = await storage.getReferralByUsers(referrer.id, referee.id);
      if (existing) {
        return res.json({ success: false, message: 'Referral relationship already exists', referral: existing });
      }
      const referral = await storage.createReferral(referrer.id, referee.id);
      // Immediately try to activate if eligible
      await storage.checkAndActivateReferralBonus(referee.id);
      res.json({ success: true, message: `Linked ${referee.username || refereeId} under ${referrer.username || referrerCode}`, referral });
    } catch (error: any) {
      console.error('Error in manual referral link:', error);
      res.status(500).json({ success: false, message: error.message || 'Manual link failed' });
    }
  });

  // Admin: get referral overview stats
  app.get('/api/admin/referrals/stats', authenticateAdmin, async (req: any, res) => {
    try {
      const result = await db.execute(sql`
        SELECT
          COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
          COUNT(*) FILTER (WHERE status = 'completed') AS completed,
          COUNT(*) AS total
        FROM referrals
      `);
      const usersWithReferrer = await db.execute(sql`
        SELECT COUNT(*) AS count FROM users
        WHERE referred_by IS NOT NULL AND referred_by != ''
      `);
      res.json({
        success: true,
        referrals: result.rows[0],
        usersWithReferrer: usersWithReferrer.rows[0],
      });
    } catch (error) {
      console.error('Error in admin referral stats:', error);
      res.status(500).json({ success: false, message: 'Failed to get referral stats' });
    }
  });

  // Admin unban user endpoint
  app.post('/api/admin/users/:id/unban', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const adminUserId = req.user?.telegramUser?.id?.toString() || 'admin';

      const { unbanUser } = await import('./deviceTracking');
      const success = await unbanUser(id, adminUserId);

      if (success) {
        res.json({
          success: true,
          message: 'User unbanned successfully'
        });
      } else {
        res.status(400).json({ success: false, message: "Failed to unban user" });
      }
    } catch (error) {
      console.error("Error unbanning user:", error);
      res.status(500).json({ success: false, message: "Failed to unban user" });
    }
  });

  // ── Security / Suspicious Users endpoint ─────────────────────────────────
  // Returns top users sorted by suspicion_score with risk signals
  app.get('/api/admin/suspicious-users', authenticateAdmin, async (req: any, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const minScore = parseInt(req.query.minScore as string) || 1;

      const rows = await db.execute(sql`
        SELECT
          id,
          telegram_id,
          username,
          first_name,
          last_name,
          referral_code,
          suspicion_score,
          platform,
          flagged,
          flag_reason,
          banned,
          last_login_ip,
          last_login_user_agent,
          app_version,
          last_login_at,
          ads_watched,
          usd_balance,
          created_at
        FROM users
        WHERE suspicion_score >= ${minScore}
        ORDER BY suspicion_score DESC
        LIMIT ${limit}
      `);

      const users = (rows.rows as any[]).map(u => ({
        id: u.id,
        telegramId: u.telegram_id,
        username: u.username,
        firstName: u.first_name,
        lastName: u.last_name,
        referralCode: u.referral_code,
        suspicionScore: u.suspicion_score ?? 0,
        platform: u.platform || 'unknown',
        flagged: u.flagged,
        flagReason: u.flag_reason,
        banned: u.banned,
        lastLoginIp: u.last_login_ip,
        lastLoginUserAgent: u.last_login_user_agent,
        appVersion: u.app_version,
        lastLoginAt: u.last_login_at,
        adsWatched: u.ads_watched,
        gramBalance: u.usd_balance,
        createdAt: u.created_at,
        riskLevel: u.suspicion_score >= 76 ? 'CRITICAL'
                 : u.suspicion_score >= 56 ? 'HIGH'
                 : u.suspicion_score >= 31 ? 'MEDIUM'
                 : 'LOW',
      }));

      // Summary counts
      const critical = users.filter(u => u.riskLevel === 'CRITICAL').length;
      const high     = users.filter(u => u.riskLevel === 'HIGH').length;
      const medium   = users.filter(u => u.riskLevel === 'MEDIUM').length;

      res.json({ users, summary: { critical, high, medium, total: users.length } });
    } catch (err) {
      console.error('Error fetching suspicious users:', err);
      res.status(500).json({ success: false, message: 'Failed to fetch suspicious users' });
    }
  });

  // ── Clear suspicion score for a user ─────────────────────────────────────
  app.post('/api/admin/users/:id/clear-suspicion', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      await db.execute(sql`
        UPDATE users
        SET suspicion_score = 0,
            flagged = false,
            flag_reason = NULL,
            updated_at = NOW()
        WHERE id = ${id}
      `);
      res.json({ success: true, message: 'Suspicion score cleared' });
    } catch (err) {
      console.error('Error clearing suspicion score:', err);
      res.status(500).json({ success: false, message: 'Failed to clear suspicion score' });
    }
  });
  // ─────────────────────────────────────────────────────────────────────────

  // Admin self-unban endpoint (for emergency recovery when admin is accidentally banned)
  app.post('/api/admin/self-unban', async (req: any, res) => {
    try {
      const { initData } = req.body;

      if (!initData) {
        return res.status(400).json({ success: false, message: "Missing Telegram initData" });
      }

      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const adminTelegramId = process.env.TELEGRAM_ADMIN_ID;

      if (!botToken || !adminTelegramId) {
        console.error('❌ Self-unban failed: Missing bot token or admin ID config');
        return res.status(500).json({ success: false, message: "Server configuration error" });
      }

      // Verify Telegram initData signature
      const { verifyTelegramWebAppData } = await import('./auth');
      const { isValid, user: telegramUser } = verifyTelegramWebAppData(initData, botToken);

      if (!isValid || !telegramUser) {
        console.log('❌ Self-unban failed: Invalid Telegram data signature');
        return res.status(401).json({ success: false, message: "Invalid authentication" });
      }

      // Verify the user is the admin
      if (!isAdmin(telegramUser.id.toString())) {
        console.log(`❌ Self-unban denied: User ${telegramUser.id} is not admin`);
        return res.status(403).json({ success: false, message: "Only admin can use this feature" });
      }

      // Find admin user by telegram_id
      const [adminUser] = await db
        .select({ id: users.id, banned: users.banned })
        .from(users)
        .where(eq(users.telegram_id, adminTelegramId));

      if (!adminUser) {
        return res.status(404).json({ success: false, message: "Admin user not found" });
      }

      if (!adminUser.banned) {
        return res.json({ success: true, message: "Admin is not banned" });
      }

      // Unban the admin
      const { unbanUser } = await import('./deviceTracking');
      const success = await unbanUser(adminUser.id, 'self-unban');

      if (success) {
        console.log(`✅ Admin ${adminTelegramId} successfully self-unbanned`);
        res.json({
          success: true,
          message: 'Admin successfully unbanned'
        });
      } else {
        res.status(400).json({ success: false, message: "Failed to unban admin" });
      }
    } catch (error) {
      console.error("Error in admin self-unban:", error);
      res.status(500).json({ success: false, message: "Failed to process self-unban" });
    }
  });

  // ============ Official Starter Tasks (separate from advertiser tasks) ============
  app.get('/api/starter-tasks', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      const tasks = await db.select().from(starterTasks).where(eq(starterTasks.isActive, true)).orderBy(starterTasks.sortOrder, starterTasks.createdAt);
      const claims = await db.select({ taskId: starterTaskClaims.starterTaskId }).from(starterTaskClaims).where(eq(starterTaskClaims.userId, userId));
      const claimed = new Set(claims.map((c: any) => c.taskId));
      res.json({ success: true, tasks: tasks.map(t => {
        // GRAM-only: normalize any legacy Gold-denominated stored reward to its GRAM amount.
        const usdRewardAmount = Number(t.rewardAmount) > 1 ? Number(t.rewardAmount) / 100000 : Number(t.rewardAmount);
        return { ...t, rewardAmount: String(usdRewardAmount), usdRewardAmount, claimed: claimed.has(t.id) };
      }) });
    } catch (error) { console.error('Starter tasks fetch error:', error); res.status(500).json({ error: 'Failed to load starter tasks' }); }
  });

  app.post('/api/starter-tasks/:taskId/claim', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      const [task] = await db.select().from(starterTasks).where(and(eq(starterTasks.id, req.params.taskId), eq(starterTasks.isActive, true))).limit(1);
      if (!task) return res.status(404).json({ error: 'Starter task not found' });
      const result = await db.transaction(async (tx) => {
        const inserted = await tx.insert(starterTaskClaims).values({ starterTaskId: task.id, userId, rewardAmount: task.rewardAmount }).onConflictDoNothing().returning({ id: starterTaskClaims.id });
        if (!inserted.length) return { already: true };
        const usdReward = (Number(task.rewardAmount) > 1 ? Number(task.rewardAmount) / 100000 : Number(task.rewardAmount)).toFixed(8);
        await tx.update(users).set({ gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${usdReward}`, totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${usdReward}`, totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${usdReward}`, updatedAt: new Date() }).where(eq(users.id, userId));
        await tx.insert(earnings).values({ userId, amount: usdReward, source: 'starter_task', description: task.title, currency: 'GRAM' });
        await tx.insert(transactions).values({ userId, amount: usdReward, type: 'addition', source: 'starter_task', description: task.title, metadata: { currency: 'GRAM' } });
        return { already: false };
      });
      if (result.already) return res.status(400).json({ error: 'Starter task already claimed' });
      res.json({ success: true, reward: Number(task.rewardAmount) > 1 ? Number(task.rewardAmount) / 100000 : Number(task.rewardAmount), currency: 'GRAM', message: `You earned ${(Number(task.rewardAmount) > 1 ? Number(task.rewardAmount) / 100000 : Number(task.rewardAmount)).toFixed(4)} GRAM!` });
    } catch (error) { console.error('Starter task claim error:', error); res.status(500).json({ error: 'Failed to claim starter task' }); }
  });

  app.get('/api/admin/starter-tasks', authenticateAdmin, async (_req: any, res) => { try { const rows = await db.select().from(starterTasks).orderBy(starterTasks.sortOrder, starterTasks.createdAt); res.json({ success: true, tasks: rows.map(t => ({ ...t, rewardAmount: String(Number(t.rewardAmount) > 1 ? Number(t.rewardAmount) / 100000 : Number(t.rewardAmount)) })) }); } catch { res.status(500).json({ error: 'Failed to load starter tasks' }); } });
  app.post('/api/admin/starter-tasks', authenticateAdmin, async (req: any, res) => {
    try { const { title, subtitle = '', link = '', rewardAmount = 0.001, sortOrder = 0, isActive = true } = req.body; const reward = Number(rewardAmount); if (!title?.trim() || !Number.isFinite(reward) || reward < 0) return res.status(400).json({ error: 'Title and valid reward are required' }); const safeLink = link ? sanitizeTaskUrl(link) : ''; if (link && !safeLink) return res.status(400).json({ error: 'Link must be a valid HTTPS URL' }); const [task] = await db.insert(starterTasks).values({ title: title.trim(), subtitle: String(subtitle || '').trim(), link: safeLink || '', rewardAmount: String(reward), sortOrder: Number(sortOrder) || 0, isActive: Boolean(isActive), updatedAt: new Date() }).returning(); res.json({ success: true, task }); } catch (error) { console.error('Starter task create error:', error); res.status(500).json({ error: 'Failed to create starter task' }); }
  });
  app.patch('/api/admin/starter-tasks/:taskId', authenticateAdmin, async (req: any, res) => { try { const data: any = {}; for (const k of ['title','subtitle','isActive']) if (req.body[k] !== undefined) data[k] = k === 'isActive' ? Boolean(req.body[k]) : String(req.body[k]); if (req.body.link !== undefined) { const safeLink = req.body.link ? sanitizeTaskUrl(req.body.link) : ''; if (req.body.link && !safeLink) return res.status(400).json({ error: 'Link must be a valid HTTPS URL' }); data.link = safeLink || ''; } if (req.body.rewardAmount !== undefined) { const reward = Number(req.body.rewardAmount); if (!Number.isFinite(reward) || reward < 0) return res.status(400).json({ error: 'Reward must be a non-negative GRAM amount' }); data.rewardAmount = String(reward); } if (req.body.sortOrder !== undefined) data.sortOrder = Number(req.body.sortOrder) || 0; data.updatedAt = new Date(); const [task] = await db.update(starterTasks).set(data).where(eq(starterTasks.id, req.params.taskId)).returning(); if (!task) return res.status(404).json({ error: 'Starter task not found' }); res.json({ success: true, task }); } catch { res.status(500).json({ error: 'Failed to update starter task' }); } });
  app.delete('/api/admin/starter-tasks/:taskId', authenticateAdmin, async (req: any, res) => { try { await db.delete(starterTaskClaims).where(eq(starterTaskClaims.starterTaskId, req.params.taskId)); await db.delete(starterTasks).where(eq(starterTasks.id, req.params.taskId)); res.json({ success: true }); } catch { res.status(500).json({ error: 'Failed to delete starter task' }); } });

  // ============ Admin Task Management Endpoints ============

  app.get('/api/admin/pending-tasks', authenticateAdmin, async (req: any, res) => {
    try {
      const pendingTasks = await storage.getPendingTasks();

      const tasksWithUserInfo = await Promise.all(
        pendingTasks.map(async (task) => {
          const advertiser = await storage.getUser(task.advertiserId);
          return {
            ...task,
            advertiserUid: advertiser?.id || 'Unknown',
            advertiserName: advertiser?.firstName || advertiser?.username || 'Unknown',
            advertiserTelegramUsername: advertiser?.username || '',
          };
        })
      );

      res.json({ success: true, tasks: tasksWithUserInfo });
    } catch (error) {
      console.error("Error fetching pending tasks:", error);
      res.status(500).json({ success: false, message: "Failed to fetch pending tasks" });
    }
  });

  app.get('/api/admin/all-tasks', authenticateAdmin, async (req: any, res) => {
    try {
      const allTasks = await storage.getAllTasks();

      const tasksWithUserInfo = await Promise.all(
        allTasks.map(async (task) => {
          const advertiser = await storage.getUser(task.advertiserId);
          return {
            ...task,
            advertiserUid: advertiser?.id || 'Unknown',
            advertiserName: advertiser?.firstName || advertiser?.username || 'Unknown',
            advertiserTelegramUsername: advertiser?.username || '',
          };
        })
      );

      res.json({ success: true, tasks: tasksWithUserInfo });
    } catch (error) {
      console.error("Error fetching all tasks:", error);
      res.status(500).json({ success: false, message: "Failed to fetch tasks" });
    }
  });

  app.post('/api/admin/tasks/:taskId/approve', authenticateAdmin, async (req: any, res) => {
    try {
      const { taskId } = req.params;
      const task = await storage.getTaskById(taskId);

      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }

      if (task.status !== "under_review") {
        return res.status(400).json({ success: false, message: "Task is not under review" });
      }

      const updatedTask = await storage.approveTask(taskId);
      console.log(`✅ Task ${taskId} approved by admin`);

      res.json({ success: true, task: updatedTask, message: "Task approved successfully" });
    } catch (error) {
      console.error("Error approving task:", error);
      res.status(500).json({ success: false, message: "Failed to approve task" });
    }
  });

  app.post('/api/admin/tasks/:taskId/reject', authenticateAdmin, async (req: any, res) => {
    try {
      const { taskId } = req.params;
      const task = await storage.getTaskById(taskId);

      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }

      if (task.status !== "under_review") {
        return res.status(400).json({ success: false, message: "Task is not under review" });
      }

      const updatedTask = await storage.rejectTask(taskId);
      console.log(`❌ Task ${taskId} rejected by admin`);

      res.json({ success: true, task: updatedTask, message: "Task rejected" });
    } catch (error) {
      console.error("Error rejecting task:", error);
      res.status(500).json({ success: false, message: "Failed to reject task" });
    }
  });

  app.post('/api/admin/tasks/:taskId/pause', authenticateAdmin, async (req: any, res) => {
    try {
      const { taskId } = req.params;
      const task = await storage.getTaskById(taskId);

      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }

      if (task.status !== "running") {
        return res.status(400).json({ success: false, message: "Only running tasks can be paused" });
      }

      const updatedTask = await storage.pauseTask(taskId);
      console.log(`⏸️ Task ${taskId} paused by admin`);

      res.json({ success: true, task: updatedTask, message: "Task paused" });
    } catch (error) {
      console.error("Error pausing task:", error);
      res.status(500).json({ success: false, message: "Failed to pause task" });
    }
  });

  app.post('/api/admin/tasks/:taskId/resume', authenticateAdmin, async (req: any, res) => {
    try {
      const { taskId } = req.params;
      const task = await storage.getTaskById(taskId);

      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }

      if (task.status !== "paused") {
        return res.status(400).json({ success: false, message: "Only paused tasks can be resumed" });
      }

      const updatedTask = await storage.resumeTask(taskId);
      console.log(`▶️ Task ${taskId} resumed by admin`);

      res.json({ success: true, task: updatedTask, message: "Task resumed" });
    } catch (error) {
      console.error("Error resuming task:", error);
      res.status(500).json({ success: false, message: "Failed to resume task" });
    }
  });

  app.delete('/api/admin/tasks/:taskId', authenticateAdmin, async (req: any, res) => {
    try {
      const { taskId } = req.params;
      const task = await storage.getTaskById(taskId);

      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }

      const success = await storage.deleteTask(taskId);

      if (success) {
        console.log(`🗑️ Task ${taskId} deleted by admin`);
        res.json({ success: true, message: "Task deleted successfully" });
      } else {
        res.status(500).json({ success: false, message: "Failed to delete task" });
      }
    } catch (error) {
      console.error("Error deleting task:", error);
      res.status(500).json({ success: false, message: "Failed to delete task" });
    }
  });

  // ============ End Admin Task Management ============

  // ============ Admin Database Backups ============

  // GET /api/admin/backups — list available backups
  app.get('/api/admin/backups', authenticateAdmin, async (req: any, res) => {
    try {
      const backups = await listBackups();
      res.json({ success: true, backups });
    } catch (error) {
      console.error('❌ Error listing backups:', error);
      res.status(500).json({ success: false, message: 'Failed to list backups' });
    }
  });

  // POST /api/admin/backups — create a manual backup now
  app.post('/api/admin/backups', authenticateAdmin, async (req: any, res) => {
    try {
      const backup = await createBackup('manual');
      console.log(`🗄️ Manual backup created by admin: ${backup.filename} (${backup.sizeHuman})`);
      res.json({ success: true, backup });
    } catch (error) {
      console.error('❌ Error creating backup:', error);
      res.status(500).json({ success: false, message: error instanceof Error ? error.message : 'Failed to create backup' });
    }
  });

  // GET /api/admin/backups/:filename/download — download a backup file
  app.get('/api/admin/backups/:filename/download', authenticateAdmin, async (req: any, res) => {
    try {
      const { filename } = req.params;
      const filePath = getBackupPath(filename);
      res.download(filePath, filename, (err) => {
        if (err && !res.headersSent) {
          console.error('❌ Error downloading backup:', err);
          res.status(404).json({ success: false, message: 'Backup file not found' });
        }
      });
    } catch (error) {
      console.error('❌ Error downloading backup:', error);
      res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Invalid backup file' });
    }
  });

  // POST /api/admin/backups/:filename/restore — restore the database from a backup
  app.post('/api/admin/backups/:filename/restore', authenticateAdmin, async (req: any, res) => {
    try {
      const { filename } = req.params;
      const result = await restoreBackup(filename);
      console.log(`♻️ Database restored from ${filename} by admin — ${result.tablesRestored} tables, ${result.rowsRestored} rows`);
      res.json({ success: true, ...result });
    } catch (error) {
      console.error('❌ Error restoring backup:', error);
      res.status(500).json({ success: false, message: error instanceof Error ? error.message : 'Failed to restore backup' });
    }
  });

  // DELETE /api/admin/backups/:filename — delete a backup
  app.delete('/api/admin/backups/:filename', authenticateAdmin, async (req: any, res) => {
    try {
      const { filename } = req.params;
      await deleteBackup(filename);
      res.json({ success: true });
    } catch (error) {
      console.error('❌ Error deleting backup:', error);
      res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to delete backup' });
    }
  });

  // ============ End Admin Database Backups ============

  // Database setup endpoint for free plan deployments (call once after deployment)
  app.post('/api/setup-database', authenticateAdmin, async (req: any, res) => {
    try {
      // Only allow this in production and with a setup key for security
      const { setupKey } = req.body;

      if (setupKey !== 'setup-database-schema-2024') {
        return res.status(403).json({ message: "Invalid setup key" });
      }

      console.log('🔧 Setting up database schema...');

      // Use drizzle-kit to push schema
      const { execSync } = await import('child_process');

      try {
        execSync('npx drizzle-kit push --force', {
          stdio: 'inherit',
          cwd: process.cwd()
        });


        console.log('✅ Database setup completed successfully');

        res.json({
          success: true,
          message: 'Database schema setup completed successfully'
        });
      } catch (dbError) {
        console.error('Database setup error:', dbError);
        res.status(500).json({
          success: false,
          message: 'Database setup failed',
          error: String(dbError)
        });
      }
    } catch (error) {
      console.error("Error setting up database:", error);
      res.status(500).json({ message: "Failed to setup database" });
    }
  });

  // Task/Promotion API routes

  // Get all active promotions/tasks for current user
  app.get('/api/tasks', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const result = await storage.getAvailablePromotionsForUser(userId);
      res.json(result);
    } catch (error) {
      console.error("Error fetching tasks:", error);
      res.status(500).json({ message: "Failed to fetch tasks" });
    }
  });

  // Complete a task
  app.post('/api/tasks/:promotionId/complete', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const telegramUserId = req.user.telegramUser.id.toString();
      const { promotionId } = req.params;
      const { taskType, channelUsername, botUsername } = req.body;

      // Validate required parameters
      if (!taskType) {
        console.log(`❌ Task completion blocked: Missing taskType for user ${userId}`);
        return res.status(400).json({
          success: false,
          message: '❌ Task cannot be completed: Missing task type parameter.'
        });
      }

      // Validate taskType is one of the allowed values
      const allowedTaskTypes = [
        'channel', 'bot', 'daily', 'fix',
        'channel_visit', 'share_link', 'invite_friend',
        'ads_goal_mini', 'ads_goal_light', 'ads_goal_medium', 'ads_goal_hard'
      ];
      if (!allowedTaskTypes.includes(taskType)) {
        console.log(`❌ Task completion blocked: Invalid taskType '${taskType}' for user ${userId}`);
        return res.status(400).json({
          success: false,
          message: '❌ Task cannot be completed: Invalid task type.'
        });
      }

      console.log(`📋 Task completion attempt:`, {
        userId,
        telegramUserId,
        promotionId,
        taskType,
        channelUsername,
        botUsername
      });

      // Perform Telegram verification based on task type
      let isVerified = false;
      let verificationMessage = '';

      if (taskType === 'channel' && channelUsername) {
        // Verify channel membership using Telegram Bot API
        const botToken = process.env.TELEGRAM_BOT_TOKEN;
        if (!botToken) {
          console.log('⚠️ TELEGRAM_BOT_TOKEN not configured, skipping channel verification');
          isVerified = false;
        } else {
          const isMember = await verifyChannelMembership(parseInt(telegramUserId), `@${channelUsername}`, process.env.BOT_TOKEN || botToken);
          isVerified = isMember;
        }
        verificationMessage = isVerified
          ? 'Channel membership verified successfully'
          : `Please join the channel @${channelUsername} first to complete this task`;
      } else if (taskType === 'bot' && botUsername) {
        // For bot tasks, we'll consider them verified if the user is in the WebApp
        // (since they would need to interact with the bot to access the WebApp)
        isVerified = true;
        verificationMessage = 'Bot interaction verified';
      } else if (taskType === 'daily') {
        // Daily tasks require channel membership if channelUsername is provided
        if (channelUsername) {
          const botToken = process.env.TELEGRAM_BOT_TOKEN;
          if (!botToken) {
            console.log('⚠️ TELEGRAM_BOT_TOKEN not configured, skipping channel verification');
            isVerified = false;
          } else {
            const isMember = await verifyChannelMembership(parseInt(telegramUserId), `@${channelUsername}`, process.env.BOT_TOKEN || botToken);
            isVerified = isMember;
          }
          verificationMessage = isVerified
            ? 'Daily task verification successful'
            : `Please join the channel @${channelUsername} first to complete this task`;
        } else {
          isVerified = true;
          verificationMessage = 'Daily task completed';
        }
      } else if (taskType === 'fix') {
        // Fix tasks are verified by default (user opening link is verification)
        isVerified = true;
        verificationMessage = 'Fix task completed';
      } else if (taskType === 'channel_visit') {
        // Channel visit task requires channel membership verification
        const botToken = process.env.TELEGRAM_BOT_TOKEN;
        if (!botToken) {
          console.log('⚠️ TELEGRAM_BOT_TOKEN not configured, skipping channel verification');
          isVerified = false;
          verificationMessage = 'Channel verification failed - bot token not configured';
        } else {
          // Extract channel username from promotion URL
          const promotion = await storage.getPromotion(promotionId);
          const channelMatch = promotion?.url?.match(/t\.me\/([^/?]+)/);
          const channelName = channelMatch ? channelMatch[1] : (process.env.BOT_USERNAME || '').replace(/^@/, '') || '';

          const isMember = await verifyChannelMembership(parseInt(telegramUserId), `@${channelName}`, botToken);
          isVerified = isMember;
          verificationMessage = isVerified
            ? 'Channel membership verified successfully'
            : `Please join the channel @${channelName} first to complete this task`;
        }
      } else if (taskType === 'share_link') {
        // Share link task requires user to have shared their affiliate link
        const hasSharedToday = await storage.hasSharedLinkToday(userId);
        isVerified = hasSharedToday;
        verificationMessage = isVerified
          ? 'App link sharing verified successfully'
          : 'Not completed yet. Please share your affiliate link first.';
      } else if (taskType === 'invite_friend') {
        // Invite friend task requires exactly 1 valid referral today
        const hasValidReferralToday = await storage.hasValidReferralToday(userId);
        isVerified = hasValidReferralToday;
        verificationMessage = isVerified
          ? 'Valid friend invitation verified for today'
          : 'Not completed yet. Please invite a friend using your referral link first.';
      } else if (taskType.startsWith('ads_goal_')) {
        // Ads goal tasks require checking user's daily ad count
        const hasMetGoal = await storage.checkAdsGoalCompletion(userId, taskType);
        const user = await storage.getUser(userId);
        const adsWatchedToday = user?.adsWatchedToday || 0;

        // Get required ads for this task type
        const adsGoalThresholds = {
          'ads_goal_mini': 15,
          'ads_goal_light': 25,
          'ads_goal_medium': 45,
          'ads_goal_hard': 75
        };
        const requiredAds = adsGoalThresholds[taskType as keyof typeof adsGoalThresholds] || 0;

        isVerified = hasMetGoal;
        verificationMessage = isVerified
          ? 'Ads goal achieved successfully!'
          : `Not eligible yet. Watch ${requiredAds - adsWatchedToday} more ads (${adsWatchedToday}/${requiredAds} watched).`;
      } else {
        console.log(`❌ Task validation failed: Invalid task type '${taskType}' or missing parameters`, {
          taskType,
          channelUsername,
          botUsername,
          promotionId,
          userId
        });
        return res.status(400).json({
          success: false,
          message: '❌ Task cannot be completed: Invalid task type or missing parameters.'
        });
      }

      if (!isVerified) {
        console.log(`❌ Task verification failed for user ${userId}:`, verificationMessage);
        let friendlyMessage = '❌ Verification failed. Please complete the required action first.';
        if (taskType === 'channel' && channelUsername) {
          friendlyMessage = `❌ Verification failed. Please make sure you joined the required channel @${channelUsername}.`;
        } else if (taskType === 'bot' && botUsername) {
          friendlyMessage = `❌ Verification failed. Please make sure you started the bot @${botUsername}.`;
        }
        return res.status(400).json({
          success: false,
          message: verificationMessage,
          friendlyMessage
        });
      }

      console.log(`✅ Task verification successful for user ${userId}:`, verificationMessage);

      // Get promotion to fetch actual reward amount
      const promotion = await storage.getPromotion(promotionId);
      if (!promotion) {
        return res.status(404).json({
          success: false,
          message: 'Task not found'
        });
      }

      const rewardAmount = promotion.rewardPerUser || '0.00025';
      console.log(`🔍 Promotion details:`, { rewardPerUser: promotion.rewardPerUser, type: promotion.type, id: promotion.id });

      // Determine if this is a daily task (new task types that reset daily)
      const isDailyTask = [
        'channel_visit', 'share_link', 'invite_friend',
        'ads_goal_mini', 'ads_goal_light', 'ads_goal_medium', 'ads_goal_hard'
      ].includes(taskType);

      if (isDailyTask) {
        console.log(`💰 Using dynamic reward amount: ${rewardAmount} GRAM`);
      } else {
        console.log(`💰 Using dynamic reward amount: ${rewardAmount}`);
      }

      // Complete the task using appropriate method
      const result = isDailyTask
        ? await storage.completeDailyTask(promotionId, userId, rewardAmount)
        : await storage.completeTask(promotionId, userId, rewardAmount);

      if (result.success) {
        // Get updated balance for real-time sync
        let updatedBalance;
        try {
          updatedBalance = await storage.getUserBalance(userId);
          console.log(`💰 Balance updated for user ${userId}: ${updatedBalance?.balance || '0'}`);

          // Send real-time balance update to WebSocket clients
          const currencySymbol = '$';
          const balanceUpdate = {
            type: 'balance_update',
            gramBalance: updatedBalance?.balance || '0',
            delta: rewardAmount,
            message: `🎉 Task completed! +${currencySymbol}${parseFloat(rewardAmount).toFixed(5)}`
          };
          sendRealtimeUpdate(userId, balanceUpdate);
          console.log(`📡 Real-time balance update sent to user ${userId}`);

        } catch (balanceError) {
          console.error('⚠️ Failed to fetch updated balance for real-time sync:', balanceError);
        }

        res.json({
          ...result,
          verificationMessage,
          rewardAmount,
          newBalance: updatedBalance?.balance || '0'
        });
      } else {
        res.status(400).json(result);
      }
    } catch (error) {
      console.error("Error completing task:", error);
      res.status(500).json({ message: "Failed to complete task" });
    }
  });

  // Promotional system endpoints removed - using daily tasks system only

  // Wallet management endpoints

  // Get user's saved wallet details - auth removed to prevent popup spam
  app.patch('/api/wallet/payout', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, walletMutationRateLimit, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      const currency = String(req.body?.currency || '').toUpperCase();
      const address = String(req.body?.address || '').trim();
      if (!userId) return res.status(401).json({ success: false, message: 'Authentication required' });
      if (!['GRAM'].includes(currency)) return res.status(400).json({ success: false, message: 'Only GRAM (GRAM) payout addresses are supported' });
      if (address.length < 8 || address.length > 180) return res.status(400).json({ success: false, message: 'Enter a valid wallet address' });
      await db.update(users).set({ payoutCurrency: currency, payoutWalletAddress: address, walletUpdatedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId));
      res.json({ success: true, currency, address });
    } catch (error) { res.status(500).json({ success: false, message: 'Could not save wallet' }); }
  });

  app.post('/api/payouts', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, withdrawRateLimit, async (req: any, res) => {
    try {
      if (req.user?.secondaryAccountBlocked) {
        return res.status(403).json({
          success: false,
          code: 'SECONDARY_ACCOUNT_BLOCKED',
          message: `This is not your active account. Your original account is ${req.user.primaryAccountName || 'the first account created on this device'}. Withdrawals are disabled here.`,
          primaryAccountName: req.user.primaryAccountName || null,
        });
      }
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      if (!userId) return res.status(401).json({ success: false, message: 'Authentication required' });
      const requestedUsd = req.body?.usdAmount === undefined || req.body?.usdAmount === '' ? NaN : Number(req.body.usdAmount);
      const usdAmount = Number.isFinite(requestedUsd) ? Number(requestedUsd.toFixed(8)) : NaN;
      if (!Number.isFinite(usdAmount) || usdAmount <= 0) return res.status(400).json({ success: false, message: 'Enter a valid DOGS amount to withdraw' });

      const settingsRows = await db.select().from(adminSettings);
      const setting = (key: string, alias: string, fallback: string) =>
        settingsRows.find((row) => row.settingKey === key)?.settingValue
        || settingsRows.find((row) => row.settingKey === alias)?.settingValue
        || fallback;
      const safeInt = (key: string, alias: string, fallback: number) => {
        const value = Number.parseInt(setting(key, alias, String(fallback)), 10);
        return Number.isFinite(value) && value >= 0 ? value : fallback;
      };
      const enabled = (key: string) => setting(key, key, 'true') === 'true';
      const maxWithdrawalsPerDay = Math.max(1, safeInt('max_withdrawals_per_day', 'maxWithdrawalsPerDay', 1));
      // DOGS-only withdrawal rules (spec): min 500, max 1000, fee 7% — enforced server-side.
      const minimumCashoutUsd = DOGS_MIN_WITHDRAWAL;
      const minimumAds = safeInt('minimum_ads_for_withdrawal', 'minimumAdsForWithdrawal', 100);
      const minimumTasks = safeInt('minimum_tasks_for_withdrawal', 'minimumTasksForWithdrawal', 10);
      const minimumInvites = safeInt('minimum_invites_for_withdrawal', 'minimumInvitesForWithdrawal', 3);
      const adRequirementEnabled = enabled('withdrawal_ad_requirement_enabled');
      const taskRequirementEnabled = enabled('withdrawal_task_requirement_enabled');
      const inviteRequirementEnabled = enabled('withdrawal_invite_requirement_enabled');
      const feePercent = DOGS_WITHDRAWAL_FEE_PERCENT;


      const outcome = await db.transaction(async (tx) => {
        // Lock the user's row so concurrent submissions cannot pass the daily limit or spend the same GRAM balance twice.
        const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
        if (!user) throw new Error('User not found');
        if (user.banned) throw new Error('Account is banned and cannot withdraw');
        const payoutAddress = String((user.payoutCurrency?.toUpperCase() === 'GRAM' ? user.payoutWalletAddress : '') || user.usdtWalletAddress || '').trim();
        if (payoutAddress.length < 8 || payoutAddress.length > 180) throw new Error('Add your TON wallet address before withdrawing');

        const todayStart = new Date();
        todayStart.setUTCHours(0, 0, 0, 0);
        const [todayCountRow] = await tx.select({ count: sql<number>`count(*)` })
          .from(withdrawals)
          .where(and(
            eq(withdrawals.userId, userId),
            gte(withdrawals.createdAt, todayStart),
            sql`COALESCE(LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))), '') != 'rejected'`,
          ));
        const todayCount = Number(todayCountRow?.count || 0);
        if (todayCount >= maxWithdrawalsPerDay) {
          throw new Error(`Daily withdrawal limit reached. You can withdraw ${maxWithdrawalsPerDay} time${maxWithdrawalsPerDay === 1 ? '' : 's'} per day.`);
        }

        const [pending] = await tx.select({ id: withdrawals.id }).from(withdrawals).where(and(
          eq(withdrawals.userId, userId),
          sql`COALESCE(LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))), '') IN ('pending', 'processing', 'under_review')`,
        )).limit(1);
        if (pending) throw new Error('A payout is already awaiting admin approval or processing');

        const currentBalance = Number(user.gramBalance || 0);
        if (usdAmount < minimumCashoutUsd) throw new Error(`Minimum withdrawal is ${minimumCashoutUsd.toFixed(2)} DOGS`);
        if (usdAmount > DOGS_MAX_WITHDRAWAL) throw new Error(`Maximum withdrawal is ${DOGS_MAX_WITHDRAWAL.toFixed(2)} DOGS`);
        if (usdAmount > currentBalance) throw new Error('Insufficient DOGS balance');

        // Ads reset after each submitted (non-rejected) withdrawal request.
        const [lastWithdrawal] = await tx.select({ createdAt: withdrawals.createdAt }).from(withdrawals)
          .where(and(
            eq(withdrawals.userId, userId),
            sql`COALESCE(LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))), '') != 'rejected'`,
          ))
          .orderBy(desc(withdrawals.createdAt)).limit(1);
        if (adRequirementEnabled) {
          const adConditions = [eq(earnings.userId, userId), eq(earnings.source, 'ad_watch')];
          if (lastWithdrawal?.createdAt) adConditions.push(gte(earnings.createdAt, lastWithdrawal.createdAt) as any);
          const [adsRow] = await tx.select({ count: sql<number>`count(*)` }).from(earnings).where(and(...adConditions));
          const adsWatched = Number(adsRow?.count || 0);
          if (adsWatched < minimumAds) throw new Error(`Watch ${minimumAds - adsWatched} more ad${minimumAds - adsWatched === 1 ? '' : 's'} to unlock withdrawals.`);
        }

        if (taskRequirementEnabled) {
          const [tasksRow] = await tx.select({ count: sql<number>`count(*)` }).from(taskClicks).where(eq(taskClicks.publisherId, userId));
          const tasksCompleted = Number(tasksRow?.count || 0);
          if (tasksCompleted < minimumTasks) throw new Error(`Complete ${minimumTasks - tasksCompleted} more task${minimumTasks - tasksCompleted === 1 ? '' : 's'} before withdrawing.`);
        }

        if (inviteRequirementEnabled) {
          const [inviteRow] = await tx.select({ count: sql<number>`count(DISTINCT ${referrals.refereeId})` })
            .from(referrals)
            .innerJoin(users, eq(users.id, referrals.refereeId))
            .where(and(
              eq(referrals.referrerId, userId),
              inArray(referrals.status, ['completed', 'active']),
              sql`${users.banned} IS NOT TRUE`,
            ));
          const friendsInvited = Number(inviteRow?.count || 0);
          if (friendsInvited < minimumInvites) {
            const remaining = minimumInvites - friendsInvited;
            throw new Error(`Invite ${remaining} more friend${remaining === 1 ? '' : 's'} to unlock withdrawals.`);
          }
        }

        // Payout requests are denominated and recorded directly in GRAM.
        const fee = usdAmount * (feePercent / 100);
        const netAmount = usdAmount - fee;
        const [debited] = await tx.update(users).set({ gramBalance: sql`${users.gramBalance} - ${usdAmount}`, updatedAt: new Date() })
          .where(and(eq(users.id, userId), sql`CAST(${users.gramBalance} AS NUMERIC) >= ${usdAmount}`)).returning({ id: users.id });
        if (!debited) throw new Error('Balance changed; please try again');
        const [withdrawal] = await tx.insert(withdrawals).values({
          userId, amount: netAmount.toFixed(8), method: 'GRAM', status: 'pending',
          details: { usdValue: netAmount, fee, feePercent, netAmount, totalDeducted: usdAmount, manualUsdWithdrawal: true, walletAddress: payoutAddress },
          usdValue: netAmount.toFixed(8), payoutCurrency: 'GRAM', walletAddress: payoutAddress, deducted: true, refunded: false,
        }).returning();
        return { withdrawal, user, payoutAddress, usdValue: netAmount, fee, netAmount, feePercent };
      });

      const user = outcome.user;
      const notificationSent = await sendWithdrawalRequestToAdmins({
        withdrawalId: outcome.withdrawal.id,
        userTelegramId: String(user.telegram_id || user.id),
        userName: user.firstName || user.username || user.id,
        userTelegramUsername: user.username ? `@${String(user.username).replace(/^@+/, '')}` : 'N/A',
        walletAddress: outcome.payoutAddress,
        amount: outcome.netAmount,
        usdAmount: outcome.netAmount,
        fee: outcome.fee,
        feePercent: outcome.feePercent,
      });
      if (!notificationSent) console.error(`❌ Withdrawal ${outcome.withdrawal.id} created but private admin delivery failed`);
      res.json({
        success: true,
        status: 'pending',
        withdrawalId: outcome.withdrawal.id,
        usdValue: outcome.netAmount,
        fee: outcome.fee,
        feePercent: outcome.feePercent,
        currency: 'GRAM',
      });
    } catch (error) {
      console.error('GRAM withdrawal request failed:', error);
      const message = error instanceof Error ? error.message : 'Could not create withdrawal request. Please try again.';
      const isExpectedValidation = /^(User not found|Account is banned|Add your GRAM wallet address|Daily withdrawal limit reached|A payout is already|Minimum withdrawal is|Insufficient GRAM balance|Watch \d+ more ads?|Complete \d+ more tasks?|Invite \d+ more friends?|Balance changed;|Enter a valid GRAM amount to withdraw)/.test(message);
      res.status(isExpectedValidation ? 400 : 500).json({
        success: false,
        message: isExpectedValidation ? message : 'Could not create withdrawal request. Please try again.',
      });
    }
  });
  // Save Cwallet ID endpoint
  app.post('/api/advertiser-tasks/create', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, walletMutationRateLimit, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { taskType, title, link, totalClicksRequired, channelVerified } = req.body;
      const verificationRequired = taskType === 'channel';

      console.log('📝 Task creation request:', { userId, taskType, title, link, totalClicksRequired, verificationRequired, channelVerified });

      // Validation
      if (!taskType || !title || !link || !totalClicksRequired) {
        return res.status(400).json({
          success: false,
          message: "Task type, title, link, and total clicks required are mandatory"
        });
      }

      // Validate task type
      if (taskType !== "channel" && taskType !== "bot" && taskType !== "partner") {
        return res.status(400).json({
          success: false,
          message: "Task type must be 'channel', 'bot', or 'partner'"
        });
      }

      if (taskType === "channel" && channelVerified !== true) {
        return res.status(400).json({
          success: false,
          message: "Channel tasks must be verified before creation"
        });
      }

      // Reject javascript:/data:/http: links before storage. Only HTTPS and
      // the app's internal share/invite/watch actions are allowed.
      const safeLink = sanitizeTaskUrl(link);
      if (!safeLink) {
        return res.status(400).json({
          success: false,
          message: "Task link must be a valid HTTPS URL."
        });
      }

      // Verification is only supported for Telegram (t.me) links
      if (verificationRequired && !isTelegramLink(safeLink)) {
        return res.status(400).json({
          success: false,
          message: "Verification is only supported for Telegram (t.me) links. Please disable verification for external websites."
        });
      }

      // Get user data to check if admin early for partner task validation
      const [userData] = await db
        .select({
          gramBalance: users.gramBalance,
          tonBalance: users.tonBalance,
          telegram_id: users.telegram_id
        })
        .from(users)
        .where(eq(users.id, userId));

      if (!userData) {
        return res.status(404).json({
          success: false,
          message: "User not found"
        });
      }

      const userIsAdmin = isAdmin(userData.telegram_id || '') ||
                          (process.env.NODE_ENV === 'development' && !!process.env.DEV_ADMIN_ID && userData.telegram_id === process.env.DEV_ADMIN_ID);

      // Partner tasks can only be created by admin
      if (taskType === "partner" && !userIsAdmin) {
        return res.status(403).json({
          success: false,
          message: "Only admins can create partner tasks"
        });
      }

      // Minimum clicks: 1 for partner tasks, use admin settings for others.
      // Fixed advertiser package tiers are always
      // accepted regardless of the generic admin minimum — that setting is meant
      // to guard arbitrary/manual click counts, not the official package sizes.
      const CHANNEL_PACKAGE_SIZES = [100, 500, 1000, 2000, 5000, 10000];
      const BOT_PACKAGE_SIZES = [100, 500, 1000, 2000, 5000, 10000];
      const minClicksSetting = await db.select().from(adminSettings).where(eq(adminSettings.settingKey, 'minimum_clicks')).limit(1);
      const minClicksFromSettings = parseInt(minClicksSetting[0]?.settingValue || '500');
      const minClicks = taskType === "partner" ? 1 : minClicksFromSettings;
      const parsedClicksRequired = Number(totalClicksRequired);
      if (!Number.isFinite(parsedClicksRequired) || !Number.isInteger(parsedClicksRequired) || parsedClicksRequired <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid number of completions"
        });
      }
      const isValidPackageSize = (taskType === 'bot' ? BOT_PACKAGE_SIZES : CHANNEL_PACKAGE_SIZES).includes(parsedClicksRequired);
      if (!isValidPackageSize && parsedClicksRequired < minClicks) {
        return res.status(400).json({
          success: false,
          message: `Minimum ${minClicks} clicks required`
        });
      }

      // Partner tasks are free and always use Telegram verification
      if (taskType === "partner") {
        // Partner tasks always require verification via Telegram Bot API
        const useVerification = verificationRequired !== false; // default true for partner tasks
        const task = await storage.createTask({
          advertiserId: userId,
          taskType,
          title,
          link: safeLink,
          totalClicksRequired: parsedClicksRequired,
          costPerClick: "0",
          totalCost: "0",
          status: "running",
          verificationRequired: true, // Partner tasks always require Telegram verification
          channelVerified: channelVerified || false,
        });

        console.log('✅ Partner task created:', task);

        broadcastUpdate({
          type: 'task:created',
          task: task
        });

        return res.json({
          success: true,
          message: "Partner task created successfully",
          task
        });
      }

      // Use the userData already fetched for partner task validation
      const user = userData;

      // Admin users: free task creation
      // Regular users: use TON tokens
      if (userIsAdmin) {
        console.log('🔑 Admin task creation - FREE (no charge)');

        // Create task for free (admin always gets 0 cost)
        const task = await storage.createTask({
          advertiserId: userId,
          taskType,
          title,
          link: safeLink,
          totalClicksRequired: parsedClicksRequired,
          costPerClick: "0",
          totalCost: "0",
          status: "running",
          verificationRequired: verificationRequired === true,
          channelVerified: channelVerified === true,
        });

        console.log('✅ Admin task saved to database:', task);

        broadcastUpdate({
          type: 'task:created',
          task: task
        });

        return res.json({
          success: true,
          message: "Task created successfully",
          task
        });
      } else {
        // Regular users: TON-based costs from package pricing table
        console.log('👤 Regular user task creation - using package pricing (TON)');

        // Advertiser packages use the same TON pricing for channel and bot tasks.
        const CHANNEL_PACKAGES = [
          { clicks: 100,   price: 0.1, verified: 0.1 },
          { clicks: 500,   price: 0.5, verified: 0.5 },
          { clicks: 1000,  price: 1,   verified: 1 },
          { clicks: 2000,  price: 2,   verified: 2 },
          { clicks: 5000,  price: 5,   verified: 5 },
          { clicks: 10000, price: 10,  verified: 10 },
        ];
        const BOT_PACKAGES = CHANNEL_PACKAGES;

        const pkg = (taskType === 'bot' ? BOT_PACKAGES : CHANNEL_PACKAGES).find(p => p.clicks === parsedClicksRequired);
        const totalCostTON = pkg
          ? (verificationRequired === true ? pkg.verified : pkg.price)
          : (() => {
              // Fallback per-click rate for non-standard counts
              const rate = verificationRequired === true ? 0.0002 : 0.00015;
              return parseFloat((rate * parsedClicksRequired).toFixed(8));
            })();
        const costPerClickTON = totalCostTON / parsedClicksRequired;

        // Fetch TON balance
        const [userTonData] = await db
          .select({ tonBalance: users.tonBalance })
          .from(users)
          .where(eq(users.id, userId));

        const currentTONBalance = parseFloat(userTonData?.tonBalance || '0');

        console.log('💰 Payment check (TON):', { currentTONBalance, totalCostTON, sufficient: currentTONBalance >= totalCostTON });

        if (currentTONBalance < totalCostTON) {
          return res.status(400).json({
            success: false,
            message: `Insufficient TON. You need ${totalCostTON.toFixed(4)} TON to create this task.`
          });
        }

        // Deduct TON balance
        const newTONBalance = (currentTONBalance - totalCostTON).toFixed(10);
        await db
          .update(users)
          .set({ tonBalance: newTONBalance, updatedAt: new Date() })
          .where(eq(users.id, userId));

        console.log('✅ Payment deducted (TON):', { oldBalance: currentTONBalance, newBalance: newTONBalance, deducted: totalCostTON });

        // Create task FIRST so we have the real ID for the transaction log
        const task = await storage.createTask({
          advertiserId: userId,
          taskType,
          title,
          link: safeLink,
          totalClicksRequired: parsedClicksRequired,
          costPerClick: costPerClickTON.toFixed(10),
          totalCost: totalCostTON.toFixed(10),
          status: "under_review",
          verificationRequired: verificationRequired === true,
          channelVerified: channelVerified === true,
        });

        console.log('✅ Task saved to database:', task);

        // Log transaction AFTER task creation so taskId and link are recorded
        await storage.logTransaction({
          userId,
          amount: totalCostTON.toFixed(10),
          type: "deduction",
          source: "task_creation",
          description: `Created ${taskType} task: ${title}`,
          metadata: { taskId: task.id, taskType, title, link, totalClicksRequired: parsedClicksRequired, paymentMethod: 'TON' }
        });

        broadcastUpdate({
          type: 'task:created',
          task: task
        });

        // Send notification to admin about new task submission
        try {
          const adminNotification = `📝 <b>New Task Submitted</b>\n\nType: ${taskType}\nTitle: ${title}\nClicks: ${totalClicksRequired}\nCost: ${totalCostTON.toFixed(4)} TON\n\nPlease review.`;
          await sendTelegramMessage(adminNotification);
          console.log('📩 Admin notification sent for new task');
        } catch (notifyError) {
          console.error('Failed to send admin notification:', notifyError);
        }

        return res.json({
          success: true,
          message: "Task created successfully",
          task
        });
      }
    } catch (error) {
      console.error("Error creating task:", error);
      res.status(500).json({
        success: false,
        message: "Failed to create task"
      });
    }
  });

  // Record task click (when publisher clicks on a task)
  app.post('/api/advertiser-tasks/:taskId/click', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { taskId } = req.params;

      const result = await storage.recordTaskClick(taskId, userId);

      if (!result.success) {
        return res.status(400).json(result);
      }

      res.json(result);
    } catch (error) {
      console.error("Error recording task click:", error);
      res.status(500).json({
        success: false,
        message: "Failed to record task click"
      });
    }
  });

  // Claim task reward (after user clicks on a task)
  app.post('/api/advertiser-tasks/:taskId/claim', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { taskId } = req.params;

      // Get the task click record
      const taskClick = await db
        .select()
        .from(taskClicks)
        .where(and(
          eq(taskClicks.taskId, taskId),
          eq(taskClicks.publisherId, userId)
        ))
        .limit(1);

      if (taskClick.length === 0) {
        return res.status(400).json({
          success: false,
          message: "You haven't clicked this task yet"
        });
      }

            // Check if already claimed
      if (taskClick[0].claimedAt) {
        return res.status(400).json({
          success: false,
          message: "You have already claimed the reward for this task"
        });
      }
      const configuredReward = Number(taskClick[0].rewardAmount || '0');
      // Existing unclaimed clicks may still store legacy Gold units; new rows already store GRAM decimals.
      const rewardUsd = (configuredReward > 1 ? configuredReward / 100_000 : configuredReward).toFixed(8);
      const task = await storage.getTaskById(taskId);
      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }

      const normalizedTaskType = String(task.taskType || "").toLowerCase();
      const requiresStartCooldown = ["channel", "social", "bot", "game"].includes(normalizedTaskType);
      const clickStartedAt = new Date((taskClick[0] as any).clickedAt || 0).getTime();
      const cooldownRemaining = requiresStartCooldown ? 3_000 - (Date.now() - clickStartedAt) : 0;
      if (requiresStartCooldown && (!Number.isFinite(clickStartedAt) || clickStartedAt <= 0 || cooldownRemaining > 0)) {
        return res.status(429).json({
          success: false,
          message: "Please wait before claiming this task reward.",
          cooldownRemainingMs: Math.max(0, cooldownRemaining),
        });
      }

      // Social/channel tasks require membership when the user claims, not when
      // they press Start; this lets Start open the link before the user joins.
      const telegramUserId = req.user?.telegramUser?.id || req.session?.user?.telegramUser?.id;
      if (task.taskType === 'partner' || task.verificationRequired) {
        const botToken = process.env.TELEGRAM_BOT_TOKEN;
        if (!botToken) return res.status(403).json({ success: false, message: "Verification service is unavailable — please try again later", requiresVerification: true });
        if (!telegramUserId) return res.status(403).json({ success: false, message: "Could not identify your Telegram account — please re-open the app via Telegram", requiresVerification: true });
        if (!task.link) return res.status(403).json({ success: false, message: "Task has no verifiable link — contact support", requiresVerification: true });
        let channelId = task.link.trim();
        const urlMatch = channelId.match(/t\.me\/([^/?]+)/);
        if (urlMatch && urlMatch[1]) {
          const segment = urlMatch[1];
          if (!segment.startsWith('+') && !segment.startsWith('joinchat')) channelId = `@${segment}`;
          else return res.status(403).json({ success: false, message: "Please join the channel via the invite link and then verify", requiresVerification: true });
        } else if (!channelId.startsWith('@') && !channelId.startsWith('-')) channelId = `@${channelId}`;
        if (!/^@[A-Za-z][A-Za-z0-9_]{2,31}$/.test(channelId)) return res.status(403).json({ success: false, message: "Cannot verify channel membership for this task — contact support", requiresVerification: true });
        const isMember = await verifyChannelMembership(parseInt(String(telegramUserId)), channelId, botToken);
        if (!isMember) return res.status(403).json({ success: false, message: "Please join the channel/bot first and then verify before claiming this reward", requiresVerification: true });
      }

      // Mark the pending click as claimed first. The click endpoint never pays;
      // this explicit claim is the only point where the reward is credited.
      const claimedClick = await db.transaction(async (tx) => {
        const [claimed] = await tx
          .update(taskClicks)
          .set({ claimedAt: new Date() })
          .where(and(
            eq(taskClicks.taskId, taskId),
            eq(taskClicks.publisherId, userId),
            sql`${taskClicks.claimedAt} IS NULL`,
          ))
          .returning({ id: taskClicks.id });
        const normalizedTaskType = String(task.taskType || "").toLowerCase();
        if (claimed && ["channel", "social", "partner", "bot", "game"].includes(normalizedTaskType)) {
        }
        return claimed || null;
      });
      if (!claimedClick) {
        return res.status(400).json({ success: false, message: "You have already claimed the reward for this task" });
      }
      const taskEarning = await storage.addEarning({
        userId,
        amount: rewardUsd,
        source: 'task_completion',
        description: `Completed ${task.taskType} task: ${task.title}`,
      });
      await storage.processReferralCommission(userId, taskEarning.id, rewardUsd);

      // Only a successful claim counts against the advertiser's paid click
      // limit. A user opening a task without claiming must not hide/complete it.
      await db.execute(sql`
        UPDATE advertiser_tasks
        SET current_clicks = current_clicks + 1,
            status = CASE
              WHEN current_clicks + 1 >= total_clicks_required THEN 'completed'
              ELSE status
            END,
            completed_at = CASE
              WHEN current_clicks + 1 >= total_clicks_required THEN COALESCE(completed_at, NOW())
              ELSE completed_at
            END,
            updated_at = NOW()
        WHERE id = ${taskId}
      `);

      console.log(`✅ Task reward claimed: ${taskId} by ${userId} - Reward: ${rewardUsd} GRAM`);
      res.json({
        success: true,
        message: `Reward claimed! +${Number(rewardUsd).toFixed(4)} GRAM`,
        reward: Number(rewardUsd),
        currency: 'GRAM',
      });
    } catch (error) {
      console.error("Error claiming task reward:", error);
      res.status(500).json({
        success: false,
        message: "Failed to claim task reward"
      });
    }
  });

  // Increase task click limit
  // Per-user+task in-flight lock — prevents double-submission from rapid taps
  const _increaseLimitInFlight = new Set<string>();

  app.post('/api/advertiser-tasks/:taskId/increase-limit', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, walletMutationRateLimit, async (req: any, res) => {
    const userId = req.user.user.id;
    const { taskId } = req.params;
    const lockKey = `${userId}:${taskId}`;

    if (_increaseLimitInFlight.has(lockKey)) {
      return res.status(409).json({ success: false, message: "A request for this task is already being processed. Please wait." });
    }
    _increaseLimitInFlight.add(lockKey);

    try {
      // ── Strict input validation ──────────────────────────────────────────
      const rawClicks = req.body?.additionalClicks;
      const additionalClicks = Math.floor(Number(rawClicks));
      if (!Number.isFinite(additionalClicks) || additionalClicks <= 0) {
        return res.status(400).json({ success: false, message: "additionalClicks must be a positive integer" });
      }

      // Minimum clicks from admin settings
      const addMinClicksSetting = await db.select().from(adminSettings).where(eq(adminSettings.settingKey, 'minimum_clicks')).limit(1);
      const minAddClicks = parseInt(addMinClicksSetting[0]?.settingValue || '500');
      if (additionalClicks < minAddClicks) {
        return res.status(400).json({ success: false, message: `Minimum ${minAddClicks} additional clicks required` });
      }

      // ── Ownership check (outside transaction — read-only) ────────────────
      const task = await storage.getTaskById(taskId);
      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }
      if (task.advertiserId !== userId) {
        return res.status(403).json({ success: false, message: "You don't own this task" });
      }

      // ── Cost calculation using package pricing ────────────────────────────────
      const [userRow] = await db
        .select({ tonBalance: users.tonBalance, gramBalance: users.gramBalance, telegram_id: users.telegram_id })
        .from(users).where(eq(users.id, userId)).limit(1);

      if (!userRow) {
        return res.status(404).json({ success: false, message: "User not found" });
      }

      // Package pricing — mirrors frontend CreatePanel.tsx PACKAGES
      const ADD_CLICKS_PACKAGES = [
        { clicks: 100,   price: 0.1, verified: 0.1 },
        { clicks: 500,   price: 0.5, verified: 0.5 },
        { clicks: 1000,  price: 1,   verified: 1 },
        { clicks: 2000,  price: 2,   verified: 2 },
        { clicks: 5000,  price: 5,   verified: 5 },
        { clicks: 10000, price: 10,  verified: 10 },
      ];

      const isVerifiedTask = task.verificationRequired === true;
      const addClicksPkg = ADD_CLICKS_PACKAGES.find(p => p.clicks === additionalClicks);
      const requiredAmount = addClicksPkg
        ? (isVerifiedTask ? addClicksPkg.verified : addClicksPkg.price)
        : (() => {
            const rate = isVerifiedTask ? 0.0002 : 0.00015;
            return parseFloat((rate * additionalClicks).toFixed(8));
          })();
      const additionalCost = requiredAmount.toFixed(8);
      const userIsAdminFlag = isAdmin(userRow.telegram_id || '');

      // Pre-flight balance check (outside transaction — fail fast)
      if (userIsAdminFlag) {
        const currentGRAM = parseFloat(userRow.gramBalance || '0');
        if (currentGRAM < requiredAmount) {
          return res.status(400).json({ success: false, message: "Insufficient GRAM balance. Please top up your GRAM balance." });
        }
      } else {
        const currentTON = parseFloat(userRow.tonBalance || '0');
        if (currentTON < requiredAmount) {
          return res.status(400).json({ success: false, message: "Insufficient TON. You need TON to add more clicks." });
        }
      }

      // ── Atomic transaction: deduct → increase limit → log ───────────────
      let updatedTask: any;
      await db.transaction(async (tx) => {
        if (userIsAdminFlag) {
          console.log('🔑 Admin adding clicks - using GRAM balance');
          const [freshUser] = await tx.select({ gramBalance: users.gramBalance }).from(users).where(eq(users.id, userId));
          const currentGRAM = parseFloat(freshUser?.gramBalance || '0');
          if (currentGRAM < requiredAmount) throw new Error("Insufficient GRAM balance.");
          const newGRAM = (currentGRAM - requiredAmount).toFixed(10);
          await tx.update(users).set({ gramBalance: newGRAM, updatedAt: new Date() }).where(eq(users.id, userId));
          console.log('✅ Payment deducted (GRAM):', { currentGRAM, newGRAM, deducted: additionalCost });
        } else {
          console.log('👤 Regular user adding clicks - using TON balance');
          const [freshUser] = await tx.select({ tonBalance: users.tonBalance }).from(users).where(eq(users.id, userId));
          const currentTON = parseFloat(freshUser?.tonBalance || '0');
          if (currentTON < requiredAmount) throw new Error("Insufficient TON.");
          const newTON = (currentTON - requiredAmount).toFixed(8);
          await tx.update(users).set({ tonBalance: newTON, updatedAt: new Date() }).where(eq(users.id, userId));
          console.log('✅ Payment deducted (TON):', { currentTON, newTON, deducted: additionalCost });
        }

        // Increase task limit
        const [result] = await tx
          .update(advertiserTasks)
          .set({ totalClicksRequired: sql`${advertiserTasks.totalClicksRequired} + ${additionalClicks}`, updatedAt: new Date() })
          .where(eq(advertiserTasks.id, taskId))
          .returning();
        if (!result) throw new Error("Task update failed — task may have been deleted.");
        updatedTask = result;

        // Log transaction
        await tx.insert(transactions).values({
          userId,
          amount: additionalCost,
          type: "deduction",
          source: "task_limit_increase",
          description: `Increased limit for task: ${task.title}`,
          metadata: { taskId, additionalClicks },
          createdAt: new Date(),
        } as any);
      });

      res.json({ success: true, message: "Task limit increased successfully", task: updatedTask });
    } catch (error: any) {
      console.error("Error increasing task limit:", error);
      const msg = error?.message || "Failed to increase task limit";
      // Business errors thrown inside the transaction surface as 400/409; unexpected failures as 500
      if (msg.includes("Insufficient")) {
        return res.status(400).json({ success: false, message: msg });
      }
      if (msg.includes("already being processed") || msg.includes("conflict")) {
        return res.status(409).json({ success: false, message: msg });
      }
      res.status(500).json({ success: false, message: "Failed to increase task limit" });
    } finally {
      _increaseLimitInFlight.delete(lockKey);
    }
  });

  // Check if user has clicked a task
  app.get('/api/advertiser-tasks/:taskId/has-clicked', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { taskId } = req.params;

      const hasClicked = await storage.hasUserClickedTask(taskId, userId);

      res.json({ success: true, hasClicked });
    } catch (error) {
      console.error("Error checking task click:", error);
      res.status(500).json({
        success: false,
        message: "Failed to check task click status"
      });
    }
  });

  // User pause their own task
  app.post('/api/advertiser-tasks/:taskId/pause', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { taskId } = req.params;

      const task = await storage.getTaskById(taskId);

      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }

      if (task.advertiserId !== userId) {
        return res.status(403).json({ success: false, message: "You can only pause your own tasks" });
      }

      if (task.status !== "running") {
        return res.status(400).json({ success: false, message: "Only running tasks can be paused" });
      }

      const updatedTask = await storage.pauseTask(taskId);
      console.log(`⏸️ Task ${taskId} paused by owner ${userId}`);

      res.json({ success: true, task: updatedTask, message: "Task paused" });
    } catch (error) {
      console.error("Error pausing task:", error);
      res.status(500).json({ success: false, message: "Failed to pause task" });
    }
  });

  // User resume their own task
  app.post('/api/advertiser-tasks/:taskId/resume', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { taskId } = req.params;

      const task = await storage.getTaskById(taskId);

      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }

      if (task.advertiserId !== userId) {
        return res.status(403).json({ success: false, message: "You can only resume your own tasks" });
      }

      if (task.status !== "paused") {
        return res.status(400).json({ success: false, message: "Only paused tasks can be resumed" });
      }

      const updatedTask = await storage.resumeTask(taskId);
      console.log(`▶️ Task ${taskId} resumed by owner ${userId}`);

      res.json({ success: true, task: updatedTask, message: "Task resumed" });
    } catch (error) {
      console.error("Error resuming task:", error);
      res.status(500).json({ success: false, message: "Failed to resume task" });
    }
  });

  // Delete advertiser task
  app.delete('/api/advertiser-tasks/:taskId', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { taskId } = req.params;

      console.log('🗑️ Delete task request:', { userId, taskId });

      // Get task details
      const [task] = await db
        .select()
        .from(advertiserTasks)
        .where(eq(advertiserTasks.id, taskId));

      if (!task) {
        return res.status(404).json({
          success: false,
          message: "Task not found"
        });
      }

      // Verify ownership
      if (task.advertiserId !== userId) {
        return res.status(403).json({
          success: false,
          message: "You can only delete your own tasks"
        });
      }

      // Calculate refund amount for remaining clicks
      const remainingClicks = task.totalClicksRequired - task.currentClicks;
      const refundAmount = (parseFloat(task.costPerClick) * remainingClicks).toFixed(8);

      console.log('💰 Refund calculation:', {
        totalClicks: task.totalClicksRequired,
        currentClicks: task.currentClicks,
        remainingClicks,
        costPerClick: task.costPerClick,
        refundAmount
      });

      // Delete task and refund user in a transaction
      await db.transaction(async (tx) => {
        // Delete associated clicks first to avoid foreign key constraint issues
        await tx
          .delete(taskClicks)
          .where(eq(taskClicks.taskId, taskId));

        // Delete the task
        await tx
          .delete(advertiserTasks)
          .where(eq(advertiserTasks.id, taskId));

        // Refund remaining balance if any
        if (parseFloat(refundAmount) > 0) {
          const [user] = await tx
            .select({
              tonBalance: users.tonBalance,
              telegram_id: users.telegram_id
            })
            .from(users)
            .where(eq(users.id, userId));

          if (user) {
            const userIsAdminFlag = isAdmin(user.telegram_id || '');

            if (userIsAdminFlag) {
              // Admin: Refund to GRAM balance
              const [adminUser] = await tx
                .select({ gramBalance: users.gramBalance })
                .from(users)
                .where(eq(users.id, userId));

              const newGRAMBalance = (parseFloat(adminUser?.gramBalance || '0') + parseFloat(refundAmount)).toFixed(10);
              await tx
                .update(users)
                .set({ gramBalance: newGRAMBalance, updatedAt: new Date() })
                .where(eq(users.id, userId));

              console.log('✅ Admin refund processed (GRAM):', { oldBalance: adminUser?.gramBalance, refundAmount, newBalance: newGRAMBalance });
            } else {
              // Non-admin: Refund to TON balance
              const newTONBalance = (parseFloat(user.tonBalance || '0') + parseFloat(refundAmount)).toFixed(8);
              await tx
                .update(users)
                .set({ tonBalance: newTONBalance, updatedAt: new Date() })
                .where(eq(users.id, userId));

              console.log('✅ User refund processed (TON):', { oldBalance: user.tonBalance, refundAmount, newBalance: newTONBalance });
            }

            // Log transaction
            await storage.logTransaction({
              userId,
              amount: refundAmount,
              type: "credit",
              source: "task_deletion_refund",
              description: `Refund for deleting task: ${task.title} (${userIsAdminFlag ? 'GRAM' : 'TON'})`,
              metadata: { taskId, remainingClicks, currency: userIsAdminFlag ? 'GRAM' : 'TON' }
            });
          }
        }
      });

      console.log('✅ Task deleted successfully:', taskId);

      res.json({
        success: true,
        message: "Task deleted successfully",
        refundAmount
      });
    } catch (error) {
      console.error("Error deleting task:", error);
      res.status(500).json({
        success: false,
        message: "Failed to delete task"
      });
    }
  });

  // Verify channel for bot admin
  app.post('/api/advertiser-tasks/verify-channel', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { channelLink } = req.body;

      console.log('🔍 Channel verification request:', { userId, channelLink });

      // Validate channel link
      if (!channelLink || !channelLink.includes('t.me/')) {
        return res.status(400).json({
          success: false,
          message: "Invalid channel link"
        });
      }

      // Normalize a public Telegram channel link/username for getChat().
      // The previous implementation compared usernames returned by
      // getChatAdministrators, which can be missing/obfuscated even when the bot
      // is actually an administrator. The structured helper checks the bot's
      // numeric Telegram ID instead.
      const rawChannel = channelLink.trim();
      const match = rawChannel.match(/(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([^/?#]+)/i);
      const channelSegment = match?.[1] || rawChannel.replace(/^@/, '').replace(/[/?#].*$/, '');

      if (!channelSegment || channelSegment.startsWith('+') || channelSegment.toLowerCase().startsWith('joinchat') || channelSegment.toLowerCase() === 'c') {
        return res.status(400).json({
          success: false,
          message: "Use a public channel link such as https://t.me/YourChannel. Private invite links cannot be verified."
        });
      }

      const channelIdentifier = channelSegment.startsWith('-')
        ? channelSegment
        : `@${channelSegment}`;

      // Check if bot token is configured
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) {
        console.warn('⚠️ TELEGRAM_BOT_TOKEN not configured - skipping actual verification');
        return res.json({
          success: true,
          message: "Channel verification successful (dev mode)",
          verified: true
        });
      }

      try {
        const permissionCheck = await checkBotCanPostToChannel(botToken, channelIdentifier);

        if (!permissionCheck.isAdmin) {
          console.error('❌ Bot channel-admin verification failed:', {
            channelIdentifier,
            error: permissionCheck.error,
            chatId: permissionCheck.chatId,
            chatType: permissionCheck.chatType,
          });
          return res.status(400).json({
            success: false,
            message: permissionCheck.error === 'Telegram API error fetching membership' || !permissionCheck.chatId
              ? "Could not access channel. Check the public channel link and make sure the bot is added as an administrator."
              : "The bot is not an administrator in this channel. Please add it as an administrator first."
          });
        }

        // Creating a verified task only requires administrator access. Posting
        // permission is reported for diagnostics but is not incorrectly treated
        // as proof that the bot is absent.
        console.log('✅ Channel bot admin verified:', {
          channelIdentifier,
          chatId: permissionCheck.chatId,
          chatType: permissionCheck.chatType,
          hasPostPermission: permissionCheck.hasPostPermission,
        });

        return res.json({
          success: true,
          message: permissionCheck.hasPostPermission
            ? "Channel verified successfully"
            : "Channel verified successfully. Add Post Messages permission if this task needs bot posting.",
          verified: true,
          chatId: permissionCheck.chatId,
          chatType: permissionCheck.chatType,
          hasPostPermission: permissionCheck.hasPostPermission,
        });
      } catch (error) {
        console.error('❌ Error verifying channel:', error);
        return res.status(500).json({
          success: false,
          message: "Failed to verify channel. Please try again."
        });
      }
    } catch (error) {
      console.error("Error in channel verification:", error);
      res.status(500).json({
        success: false,
        message: "Failed to verify channel"
      });
    }
  });

  // Proxy a Telegram channel/bot's profile photo — never expose the bot token
  // (Telegram's file download URL embeds it) to the client, so we stream the
  // image bytes back through our own server instead of returning a raw URL.
  //
  // NOTE: intentionally NOT behind authenticateTelegram. This is rendered via
  // plain <img src="..."> tags, which cannot attach the x-telegram-data header
  // the rest of the app relies on — they can only send cookies. That made this
  // route silently 401 (and every mission image fall back to a placeholder
  // icon) whenever the session cookie didn't survive a cross-origin request
  // (the frontend fetch() calls use credentials:"include" for exactly this
  // reason, but the session cookie has no `sameSite: 'none'`, so browsers drop
  // it cross-site). The response here is just a public Telegram chat photo —
  // there's no user data to protect — so it's safe to serve unauthenticated.
  app.get('/api/advertiser-tasks/avatar', async (req: any, res) => {
    try {
      const link = String(req.query.link || '').trim();
      // Advertisers type this field freehand, so accept every shape it's
      // realistically entered in: a full t.me/telegram.me/telegram.dog URL,
      // a bare "@username", or just "username" with no link at all.
      const domainMatch = link.match(/(?:t\.me|telegram\.me|telegram\.dog)\/([^/?#]+)/i);
      const bareMatch = !domainMatch ? link.match(/^@?([a-zA-Z0-9_]{5,32})$/) : null;
      const username = domainMatch?.[1] || bareMatch?.[1];
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!username || username.startsWith('+') || username === 'joinchat') {
        // Private invite links (+hash / joinchat) have no public username and
        // no public preview page — neither avatar path can resolve these.
        console.warn(`⚠️ [avatar] link did not resolve to a public username: "${link}"`);
        return res.status(404).end();
      }
      console.log(`🔎 [avatar] request for link="${link}" → resolved username="${username}"`);
      if (!botToken) {
        // Path 1 (Bot API) is unavailable without a token, but Path 2 (og:image
        // scrape) needs no token at all, so we can still serve an avatar.
        console.warn('⚠️ [avatar] TELEGRAM_BOT_TOKEN not configured — falling back to t.me preview scraping only');
      }


      // ── Serve from in-memory cache if fresh (avoids Telegram API round-trips) ─
      const cached = _avatarCache.get(username);
      if (cached && Date.now() - cached.at < AVATAR_TTL) {
        res.setHeader('Content-Type', cached.contentType);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.end(cached.buf);
      }

      // ── Negative cache — a username with no photo, or a failed lookup, gets
      // re-tried on EVERY page load otherwise (this was a big contributor to
      // the Missions page feeling slow: N tasks × 2-3 unbounded Telegram calls
      // each, every single time). Short TTL so a photo added later still shows
      // up reasonably quickly.
      const negCached = _avatarNegativeCache.get(username);
      if (negCached && Date.now() - negCached.at < AVATAR_NEGATIVE_TTL) {
        return res.status(404).end();
      }

      // ── Coalesce concurrent requests for the same username — several tasks
      // can reference the same channel/bot and would otherwise each fire their
      // own redundant round-trip to Telegram at the same time.
      let inFlight = _avatarInFlight.get(username);
      if (!inFlight) {
        inFlight = (async () => {
          // Path 1: Bot API. Reliable for channels/groups; always fails for
          // bots (see fetchAvatarViaBotApi comment) — that failure is expected
          // and just means we move on to Path 2, not a real error.
          if (botToken) {
            try {
              const viaBotApi = await fetchAvatarViaBotApi(username, botToken);
              if (viaBotApi) return viaBotApi;
            } catch (err) {
              console.warn(`⚠️ [avatar] Bot API path threw for @${username}, falling back to og:image:`, err instanceof Error ? err.message : err);
            }
          }

          // Path 2: public t.me preview page og:image. Covers bots (where
          // Path 1 can never work) and acts as a safety net for channels/groups
          // whenever getChat fails for any other reason.
          try {
            const viaOgImage = await fetchAvatarViaOgImage(username);
            if (viaOgImage) return viaOgImage;
          } catch (err) {
            console.warn(`⚠️ [avatar] og:image path threw for @${username}:`, err instanceof Error ? err.message : err);
          }

          return null;
        })().finally(() => _avatarInFlight.delete(username));

        _avatarInFlight.set(username, inFlight);
      }

      const result = await inFlight;
      if (!result) {
        console.warn(`❌ [avatar] both paths failed for @${username} — no photo available (or Telegram unreachable from this server)`);
        _avatarNegativeCache.set(username, { at: Date.now() });
        return res.status(404).end();
      }

      console.log(`✅ [avatar] served @${username} (${result.buf.length} bytes, ${result.contentType})`);
      _avatarCache.set(username, { buf: result.buf, contentType: result.contentType, at: Date.now() });
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.end(result.buf);
    } catch (err) {
      // Redact — Telegram fetch errors can embed the bot token in the failed URL.
      const safe = err instanceof Error ? err.message.replace(/bot\d+:[\w-]+/g, 'bot[REDACTED]') : 'unknown error';
      console.error('❌ [avatar] Error fetching chat avatar:', safe);
      res.status(404).end();
    }
  });

  // ── TON Deposit Verification ────────────────────────────────────────────────
  // Every deposit is bound to a server-created intent whose unique memo must be
  // present in the on-chain message. The chain transaction hash is unique in
  // ton_deposits, so one transfer can only ever be credited once.

  // Create a deposit intent. The returned memo must be attached to the TON
  // transfer; verification will only credit a transaction containing it.
  app.post('/api/ton/deposit/intent', depositVerifyRateLimit, requireAuth, requireRecentTelegramAuth, async (req: any, res) => {
    try {
      const userId: string = req.user.user.id;
      const amount = Number(req.body?.amount);
      if (!Number.isFinite(amount) || amount < 0.1 || amount > 1_000_000) {
        return res.status(400).json({ success: false, message: 'Invalid deposit amount' });
      }

      const { tonDeposits } = await import('../shared/schema');
      // Expire stale intents opportunistically; keep the table bounded.
      await db.update(tonDeposits)
        .set({ status: 'expired' } as any)
        .where(and(
          eq(tonDeposits.userId, userId),
          eq(tonDeposits.status as any, 'pending'),
          sql`${tonDeposits.createdAt} < ${new Date(Date.now() - DEPOSIT_INTENT_TTL_MS)}`,
        ));

      const [intent] = await db.insert(tonDeposits).values({
        userId,
        amount: amount.toFixed(10),
        boc: `intent:${crypto.randomUUID()}`,
        status: 'pending',
      }).returning({ id: tonDeposits.id, amount: tonDeposits.amount, createdAt: tonDeposits.createdAt });

      return res.status(201).json({
        success: true,
        depositId: intent.id,
        memo: depositMemo(intent.id),
        amount: intent.amount,
        wallet: DEPOSIT_WALLET,
        expiresAt: new Date(new Date(intent.createdAt!).getTime() + DEPOSIT_INTENT_TTL_MS).toISOString(),
      });
    } catch (err) {
      console.error('❌ TON deposit intent error:', err);
      return res.status(500).json({ success: false, message: 'Could not create deposit intent' });
    }
  });

  app.post('/api/ton/deposit/verify', depositVerifyRateLimit, requireAuth, requireRecentTelegramAuth, async (req: any, res) => {
    try {
      const userId: string = req.user.user.id;
      const depositId = String(req.body?.depositId || '').trim();
      if (!/^[0-9a-f-]{36}$/i.test(depositId)) {
        return res.status(400).json({
          success: false,
          message: 'A valid depositId is required. Reopen the top-up dialog and try again.',
          errorType: 'deposit_intent_required',
        });
      }

      const { tonDeposits } = await import('../shared/schema');
      const [intent] = await db.select().from(tonDeposits)
        .where(and(eq(tonDeposits.id, depositId), eq(tonDeposits.userId, userId)))
        .limit(1);

      if (!intent) {
        return res.status(404).json({ success: false, message: 'Deposit intent not found' });
      }
      if (intent.status === 'confirmed') {
        return res.status(409).json({ success: false, message: 'This deposit has already been credited.' });
      }
      if (intent.status !== 'pending') {
        return res.status(409).json({ success: false, message: 'This deposit intent is no longer valid.' });
      }
      if (Date.now() - new Date(intent.createdAt!).getTime() > DEPOSIT_INTENT_TTL_MS) {
        await db.update(tonDeposits).set({ status: 'expired' } as any).where(eq(tonDeposits.id, intent.id));
        return res.status(410).json({ success: false, message: 'This deposit intent has expired. Create a new one.' });
      }

      const expectedNano = BigInt(Math.round(Number(intent.amount) * 1_000_000_000));
      const memo = depositMemo(intent.id);
      const txs = await fetchDepositTransactions();
      const { verified, txHash, actualNano } = matchDepositTransaction(txs, {
        expectedNano,
        memo,
        windowMs: DEPOSIT_INTENT_TTL_MS,
      });

      if (!verified || !txHash) {
        return res.status(202).json({
          success: false,
          pending: true,
          depositId: intent.id,
          message: 'Transaction not visible with the required memo yet. It will be credited automatically once confirmed.',
        });
      }

      const actualAmount = Number(actualNano) / 1_000_000_000;
      let newTonBalance: string;

      try {
        newTonBalance = await db.transaction(async (tx) => {
          // Claim exactly this intent and bind the unique on-chain hash.
          const claimed = await tx.update(tonDeposits)
            .set({
              status: 'confirmed',
              confirmedAt: new Date(),
              amount: actualAmount.toFixed(10),
              txHash,
            } as any)
            .where(and(
              eq(tonDeposits.id, intent.id),
              eq(tonDeposits.userId, userId),
              eq(tonDeposits.status as any, 'pending'),
            ))
            .returning({ id: tonDeposits.id });

          if (claimed.length === 0) {
            throw Object.assign(new Error('already_processed'), { statusCode: 409 });
          }

          const [currentUser] = await tx.select({ tonBalance: users.tonBalance }).from(users).where(eq(users.id, userId)).limit(1);
          if (!currentUser) throw Object.assign(new Error('user_not_found'), { statusCode: 404 });

          const bal = (parseFloat(currentUser.tonBalance || '0') + actualAmount).toFixed(10);
          await tx.update(users)
            .set({ tonBalance: bal, updatedAt: new Date() })
            .where(eq(users.id, userId));

          await tx.insert(transactions).values({
            userId,
            amount: actualAmount.toString(),
            type: 'addition',
            source: 'ton_deposit',
            description: `TON deposit verified on-chain: ${actualAmount} TON`,
            metadata: { depositId: intent.id, memo, txHash },
          });

          return bal;
        });
      } catch (txErr: any) {
        if (txErr?.statusCode === 409) {
          return res.status(409).json({ success: false, message: 'This transaction has already been credited.' });
        }
        if (txErr?.statusCode === 404) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }
        if (txErr?.code === '23505' || String(txErr?.message || '').includes('ton_deposits_tx_hash')) {
          return res.status(409).json({ success: false, message: 'This transaction has already been credited.' });
        }
        throw txErr;
      }

      console.log(`✅ TON deposit credited: userId=${userId} amount=${actualAmount} TON newBalance=${newTonBalance} txHash=${txHash}`);

      return res.json({
        success: true,
        message: `${actualAmount.toFixed(2)} TON credited to your account.`,
        amount: actualAmount,
        depositId: intent.id,
        newBalance: newTonBalance,
      });
    } catch (err: any) {
      console.error('❌ TON deposit error:', err);
      return res.status(500).json({ success: false, message: 'Deposit processing failed. Your funds will be credited within 5 minutes.' });
    }
  });

  // ── TON Deposit Status — polled by frontend to auto-confirm pending deposits ─
  app.get('/api/ton/deposit/status', requireAuth, async (req: any, res) => {
    try {
      const userId: string = req.user.user.id;
      const depositId = String(req.query.depositId || '').trim();
      const boc = String(req.query.boc || '').trim();
      if (!depositId && !boc) return res.json({ confirmed: false });

      const { tonDeposits } = await import('../shared/schema');
      const conditions = [eq(tonDeposits.userId, userId)];
      if (depositId) conditions.push(eq(tonDeposits.id, depositId));
      else conditions.push(eq(tonDeposits.boc, boc));

      const [dep] = await db
        .select({ status: tonDeposits.status })
        .from(tonDeposits)
        .where(and(...conditions))
        .limit(1);

      if (!dep || dep.status !== 'confirmed') return res.json({ confirmed: false });

      const [currentUser] = await db
        .select({ tonBalance: users.tonBalance })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      return res.json({ confirmed: true, tonBalance: currentUser?.tonBalance ?? '0' });
    } catch (err) {
      console.error('❌ TON deposit status error:', err);
      return res.json({ confirmed: false });
    }
  });
  // ─────────────────────────────────────────────────────────────────────────────

  // User withdrawal endpoints

  // Public live payout feed. Only completed payouts with a recorded payment
  // reference are exposed; user names are masked before leaving the server.
  app.get('/api/public/live-payouts', async (req, res) => {
    try {
      const requestedHours = String(req.query.hours || '').toLowerCase();
      const hours: number | 'all' = requestedHours === 'all' ? 'all' : [12, 48].includes(Number(requestedHours)) ? Number(requestedHours) : 12;
      const sort = req.query.sort === 'largest' ? 'largest' : 'newest';
      const now = new Date();
      const cutoff = hours === 'all' ? null : new Date(now.getTime() - hours * 60 * 60 * 1000);
      const completedStatus = sql`LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))) IN ('approved', 'paid', 'success', 'completed', 'successfull')`;
      const hasPaymentReference = sql`NULLIF(TRIM(${withdrawals.transactionHash}), '') IS NOT NULL`;
      const wherePayout = and(
        ...(cutoff ? [gte(withdrawals.updatedAt, cutoff)] : []),
        completedStatus,
        hasPaymentReference,
      );
      const [payoutRows, payoutOrdinalRows] = await Promise.all([
        db.select({
          id: withdrawals.id,
          userId: withdrawals.userId,
          userName: users.username,
          firstName: users.firstName,
          lastName: users.lastName,
          amount: withdrawals.amount,
          usdValue: withdrawals.usdValue,
          payoutCurrency: withdrawals.payoutCurrency,
          method: withdrawals.method,
          cryptoAmount: withdrawals.cryptoAmount,
          details: withdrawals.details,
          transactionHash: withdrawals.transactionHash,
          updatedAt: withdrawals.updatedAt,
        }).from(withdrawals)
          .leftJoin(users, eq(withdrawals.userId, users.id))
          .where(wherePayout)
          .orderBy(sort === 'largest'
            ? desc(sql`COALESCE(${withdrawals.usdValue}, ${withdrawals.amount})::numeric`)
            : desc(withdrawals.updatedAt)),
        // Number only real payouts (same filter as the feed) so pending or
        // rejected withdrawal requests never consume a # ordinal.
        db.select({ id: withdrawals.id }).from(withdrawals)
          .where(wherePayout)
          .orderBy(asc(sql`COALESCE(${withdrawals.updatedAt}, ${withdrawals.createdAt}, 'epoch'::timestamp)`), asc(withdrawals.id)),
      ]);
      const payoutOrdinals = new Map(payoutOrdinalRows.map((row, index) => [row.id, index + 1]));
      const bucketSeconds = hours === 'all' ? 24 * 60 * 60 : (hours * 60 * 60) / 12;
      const buckets = Array.from({ length: 12 }, (_, index) => ({ index, payoutCount: 0, totalUsd: 0 }));
      const maskName = (value: string) => {
        const clean = value.replace(/^@/, '').trim();
        if (!clean) return 'User';
        if (clean.length <= 3) return `${clean[0]}***`;
        return `${clean.slice(0, 2)}***${clean.slice(-2)}`;
      };
      const allPayouts = payoutRows.filter((row) => payoutOrdinals.has(row.id)).map((row) => {
        const details = row.details as Record<string, unknown> | null;
        const rawName = row.userName || [row.firstName, row.lastName].filter(Boolean).join(' ') || 'User';
        const usdAmount = Number(row.usdValue ?? details?.netAmount ?? row.amount ?? 0) || 0;
        return {
          paymentNumber: `#${payoutOrdinals.get(row.id)}`,
          name: maskName(String(rawName)),
          amountUsd: usdAmount,
          transactionHash: row.transactionHash,
          paidAt: row.updatedAt,
          userId: row.userId,
        };
      });
      const payouts = sort === 'largest' ? allPayouts.filter((payout) => payout.amountUsd > 0.2) : allPayouts;
      const summary = allPayouts.reduce((aggregate, payout) => {
        aggregate.payoutCount += 1;
        aggregate.totalUsd += payout.amountUsd;
        aggregate.people.add(payout.userId);
        const paidAtMs = payout.paidAt ? new Date(payout.paidAt).getTime() : NaN;
        if (Number.isFinite(paidAtMs) && (!aggregate.latestAt || paidAtMs > aggregate.latestAt.getTime())) aggregate.latestAt = new Date(paidAtMs);
        const ageSeconds = Number.isFinite(paidAtMs) ? Math.max(0, (now.getTime() - paidAtMs) / 1000) : 0;
        const bucketIndex = Math.min(11, Math.max(0, Math.floor(ageSeconds / bucketSeconds)));
        buckets[bucketIndex].payoutCount += 1;
        buckets[bucketIndex].totalUsd += payout.amountUsd;
        if (Number.isFinite(paidAtMs) && new Date(paidAtMs).toDateString() === now.toDateString()) {
          aggregate.todayPayoutCount += 1;
          aggregate.todayTotalUsd += payout.amountUsd;
        }
        return aggregate;
      }, { payoutCount: 0, totalUsd: 0, people: new Set<string>(), latestAt: null as Date | null, todayPayoutCount: 0, todayTotalUsd: 0 });
      const publicPayouts = payouts.map((payout) => ({
        paymentNumber: payout.paymentNumber,
        name: payout.name,
        amountUsd: payout.amountUsd,
        transactionHash: payout.transactionHash,
        paidAt: payout.paidAt,
      }));
      return res.json({
        success: true,
        hours,
        sort,
        updatedAt: now,
        summary: {
          payoutCount: summary.payoutCount,
          totalUsd: summary.totalUsd,
          peoplePaid: summary.people.size,
          latestAt: summary.latestAt,
          todayPayoutCount: summary.todayPayoutCount,
          todayTotalUsd: summary.todayTotalUsd,
        },
        buckets,
        payouts: publicPayouts,
      });
    } catch (error) {
      console.error('Live payout feed error:', error);
      return res.status(500).json({ success: false, message: 'Could not load live payouts' });
    }
  });

  // Get user's withdrawal history - auth removed to prevent popup spam
  app.get('/api/withdrawals', authenticateTelegram, async (req: any, res) => {
    try {
      // Get userId from session or req.user (lenient check)
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        console.log("⚠️ Withdrawal history requested without session - sending empty");
        return res.json({ success: true, skipAuth: true, withdrawals: [] });
      }

      // Get all user's withdrawals (show all statuses: pending, Approved, paid, rejected, etc.)
      const userWithdrawals = await db
        .select({
          id: withdrawals.id,
          amount: withdrawals.amount,
          cryptoAmount: withdrawals.cryptoAmount,
          usdValue: withdrawals.usdValue,
          payoutCurrency: withdrawals.payoutCurrency,
          method: withdrawals.method,
          status: withdrawals.status,
          details: withdrawals.details,
          comment: withdrawals.comment,
          transactionHash: withdrawals.transactionHash,
          adminNotes: withdrawals.adminNotes,
          createdAt: withdrawals.createdAt,
          updatedAt: withdrawals.updatedAt
        })
        .from(withdrawals)
        .where(eq(withdrawals.userId, userId))
        .orderBy(desc(withdrawals.createdAt));

      res.json({
        success: true,
        withdrawals: userWithdrawals
      });

    } catch (error) {
      console.error('❌ Error fetching user withdrawals:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch withdrawals'
      });
    }
  });

  // Get user's deposit history (PDZ top-ups)
  app.get('/api/deposits/history', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        return res.json({ success: true, deposits: [] });
      }

      // Get PDZ top-up transactions from transactions table
      const depositHistory = await db
        .select({
          id: transactions.id,
          amount: transactions.amount,
          type: transactions.type,
          source: transactions.source,
          createdAt: transactions.createdAt
        })
        .from(transactions)
        .where(and(
          eq(transactions.userId, userId),
          eq(transactions.source, 'pdz_topup')
        ))
        .orderBy(desc(transactions.createdAt))
        .limit(10);

      res.json({
        success: true,
        deposits: depositHistory.map(d => ({
          id: d.id,
          amount: d.amount,
          status: 'completed',
          createdAt: d.createdAt
        }))
      });

    } catch (error) {
      console.error('❌ Error fetching deposit history:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch deposits'
      });
    }
  });

  // Create new withdrawal request
  app.post('/api/withdrawals', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, withdrawRateLimit, async (req: any, res) => {
    return res.status(410).json({ success: false, message: 'Legacy withdrawal methods are disabled. Submit a GRAM payout request from the Withdraw page.' });
    try {
      if (req.body?.axnAmount !== undefined && req.body?.axnAmount !== null && req.body?.axnAmount !== '') {
        return res.status(410).json({ success: false, message: 'Gold withdrawals are no longer supported. Withdraw GRAM instead.' });
      }
      if (req.user?.secondaryAccountBlocked) {
        return res.status(403).json({
          success: false,
          code: 'SECONDARY_ACCOUNT_BLOCKED',
          message: `This is not your active account. Your original account is ${req.user.primaryAccountName || 'the first account created on this device'}. Withdrawals are disabled here.`,
          primaryAccountName: req.user.primaryAccountName || null,
        });
      }
      // Get userId from session or req.user (lenient check)
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        console.log("⚠️ Withdrawal requested without session - skipping");
        return res.json({ success: true, skipAuth: true });
      }

      // ── Require fresh per-action Turnstile token ────────────────────────────
      if (!await checkActionTurnstile(req, res, 'withdrawal')) return;
      // ───────────────────────────────────────────────────────────────────────

      const { method, withdrawalPackage } = req.body;
      // GRAM custom amount withdrawal
      const customAmount: number | null = (req.body.amount != null && req.body.amount !== '') ? parseFloat(req.body.amount) : null;


      console.log('📝 Withdrawal request received:', { userId, method, withdrawalPackage });

      // Validate withdrawal method
      const validMethods = ['GRAM'];
      if (!method || !validMethods.includes(method)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid withdrawal method'
        });
      }

      // Check for pending withdrawals
      const pendingWithdrawals = await db
        .select({ id: withdrawals.id })
        .from(withdrawals)
        .where(and(
          eq(withdrawals.userId, userId),
          eq(withdrawals.status, 'pending')
        ))
        .limit(1);

      if (pendingWithdrawals.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Cannot create new request until current one is processed'
        });
      }

      // Check daily withdrawal limit
      const [dailyLimitSetting] = await db
        .select({ settingValue: adminSettings.settingValue })
        .from(adminSettings)
        .where(eq(adminSettings.settingKey, 'maxWithdrawalsPerDay'))
        .limit(1);
      const maxWithdrawalsPerDay = parseInt(dailyLimitSetting?.settingValue || '1');

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayWithdrawals = await db
        .select({ count: sql<number>`count(*)` })
        .from(withdrawals)
        .where(and(
          eq(withdrawals.userId, userId),
          gte(withdrawals.createdAt, todayStart),
          sql`LOWER(CAST(${withdrawals.status} AS TEXT)) != 'rejected'`
        ));
      const todayCount = Number(todayWithdrawals[0]?.count ?? 0);
      if (todayCount >= maxWithdrawalsPerDay) {
        return res.status(400).json({
          success: false,
          message: `Daily withdrawal limit reached. You can only withdraw ${maxWithdrawalsPerDay} time${maxWithdrawalsPerDay !== 1 ? 's' : ''} per day.`
        });
      }

      // Use transaction to ensure atomicity and prevent race conditions
      const newWithdrawal = await db.transaction(async (tx) => {
        // Lock user row and get balances, wallet addresses, and device info
        const [user] = await tx
          .select({
            gramBalance: users.gramBalance,
            usdtWalletAddress: users.usdtWalletAddress,
            friendsInvited: users.friendsInvited,
            telegram_id: users.telegram_id,
            username: users.username,
            firstName: users.firstName,
            banned: users.banned,
            bannedReason: users.bannedReason,
            deviceId: users.deviceId,
            adsWatched: users.adsWatched
          })
          .from(users)
          .where(eq(users.id, userId))
          .for('update');

        if (!user) {
          throw new Error('User not found');
        }

        // FIX: the "does this user already have a pending withdrawal" check
        // above happens BEFORE this transaction/lock is acquired, so two
        // near-simultaneous requests could both pass it before either one had
        // inserted a row — letting a user end up with two pending withdrawal
        // requests at once, even though balance is only deducted at admin
        // approval time (not at request time). Re-checking here, after the
        // row lock, closes that window: concurrent requests are serialized
        // by the lock, so the second one will now correctly see the first
        // one's row and be rejected.
        const pendingWithdrawalsRecheck = await tx
          .select({ id: withdrawals.id })
          .from(withdrawals)
          .where(and(
            eq(withdrawals.userId, userId),
            eq(withdrawals.status, 'pending')
          ))
          .limit(1);
        if (pendingWithdrawalsRecheck.length > 0) {
          throw new Error('Cannot create new request until current one is processed');
        }

        // CRITICAL: Check if user is banned - prevent banned accounts from withdrawing
        if (user.banned) {
          throw new Error(`Account is banned: ${user.bannedReason || 'Multi-account violation'}`);
        }

        // CRITICAL: Check for duplicate accounts on same device trying to withdraw
        if (user.deviceId) {
          const duplicateAccounts = await tx
            .select({ id: users.id, banned: users.banned, isPrimaryAccount: users.isPrimaryAccount })
            .from(users)
            .where(and(
              eq(users.deviceId, user.deviceId),
              sql`${users.id} != ${userId}`
            ));

          if (duplicateAccounts.length > 0) {
            // Determine if current user is the primary account
            const [currentUserFull] = await tx
              .select({ isPrimaryAccount: users.isPrimaryAccount })
              .from(users)
              .where(eq(users.id, userId));

            const isPrimary = currentUserFull?.isPrimaryAccount === true;

            if (!isPrimary) {
              // Ban this duplicate account only
              const { banUserForMultipleAccounts, sendWarningToMainAccount } = await import('./deviceTracking');
              await banUserForMultipleAccounts(
                userId,
                'Duplicate account attempted withdrawal - only one account per device is allowed'
              );

              // Send warning to primary account
              const primaryAccount = duplicateAccounts.find(u => u.isPrimaryAccount === true) || duplicateAccounts[0];
              if (primaryAccount) {
                await sendWarningToMainAccount(primaryAccount.id);
              }

              throw new Error('Withdrawal blocked - multiple accounts detected on this device. This account has been banned.');
            }
          }
        }

        // ✅ Require active referrals that satisfy the configured AdsGram threshold before withdrawing.
        const [inviteRequirementEnabledSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'withdrawal_invite_requirement_enabled'))
          .limit(1);
        const withdrawalInviteRequirementEnabled = (inviteRequirementEnabledSetting?.settingValue || 'true') === 'true';

        let activeReferralCount = 0;
        if (withdrawalInviteRequirementEnabled) {
          const [referralAdsSetting] = await tx
            .select({ settingValue: adminSettings.settingValue })
            .from(adminSettings)
            .where(eq(adminSettings.settingKey, 'referral_ads_required'))
            .limit(1);
          const configuredRequiredAds = Number.parseInt(referralAdsSetting?.settingValue || '15', 10);
          const requiredAds = Number.isFinite(configuredRequiredAds) && configuredRequiredAds >= 0 ? configuredRequiredAds : 15;
          const [adsgramEnabledSetting] = await tx
            .select({ settingValue: adminSettings.settingValue })
            .from(adminSettings)
            .where(eq(adminSettings.settingKey, 'adsgram_enabled'))
            .limit(1);
          const qualifyingNetwork = (adsgramEnabledSetting?.settingValue || 'true') === 'true' ? 'AdsGram' : 'Monetag';
          const [activeReferralRow] = await tx
            .select({ count: sql<number>`count(DISTINCT ${referrals.refereeId})` })
            .from(referrals)
            .innerJoin(users, eq(users.id, referrals.refereeId))
            .where(and(
              eq(referrals.referrerId, userId),
              inArray(referrals.status, ['completed', 'active']),
              sql`${users.banned} IS NOT TRUE`,
            ));
          activeReferralCount = Number(activeReferralRow?.count ?? 0);
          if (activeReferralCount < 1) {
            throw new Error(`You need at least 1 active referral to withdraw. New referrals become active after ${requiredAds} ${qualifyingNetwork} ads.`);
          }
        }

        // ✅ Check if user has invited enough friends (based on admin settings)
        // (Settings already fetched above)

        const [minimumInvitesSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'minimum_invites_for_withdrawal'))
          .limit(1);
        const minimumInvitesForWithdrawal = parseInt(minimumInvitesSetting?.settingValue || '3');

        // Only check invite requirement if it's enabled in admin settings
        if (withdrawalInviteRequirementEnabled) {
          const friendsInvited = activeReferralCount;
          if (friendsInvited < minimumInvitesForWithdrawal) {
            const remaining = minimumInvitesForWithdrawal - friendsInvited;
            throw new Error(`Invite ${remaining} more friend${remaining !== 1 ? 's' : ''} to unlock withdrawals.`);
          }
        }

        // ✅ Check if user has watched enough ads (based on admin settings)
        const [adRequirementEnabledSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'withdrawal_ad_requirement_enabled'))
          .limit(1);
        const withdrawalAdRequirementEnabled = (adRequirementEnabledSetting?.settingValue || 'true') === 'true';

        const [minimumAdsSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'minimum_ads_for_withdrawal'))
          .limit(1);
        const minimumAdsForWithdrawal = parseInt(minimumAdsSetting?.settingValue || '100');

        // Only check ad requirement if it's enabled in admin settings
        if (withdrawalAdRequirementEnabled) {
          // Get ads watched since last withdrawal
          const lastApprovedWithdrawal = await tx
            .select({ createdAt: withdrawals.createdAt })
            .from(withdrawals)
            .where(and(
              eq(withdrawals.userId, String(userId)),
              sql`LOWER(CAST(${withdrawals.status} AS TEXT)) IN ('completed', 'approved')`
            ))
            .orderBy(desc(withdrawals.createdAt))
            .limit(1);

          let adsWatchedSinceLastWithdrawal = user.adsWatched || 0;

          if (lastApprovedWithdrawal.length > 0) {
            const lastWithdrawalDate = lastApprovedWithdrawal[0].createdAt || new Date(0);
            const adsCountResult = await tx
              .select({ count: sql<number>`count(*)` })
              .from(earnings)
              .where(and(
                eq(earnings.userId, String(userId)),
                eq(earnings.source, 'ad_watch'),
                gte(earnings.createdAt, lastWithdrawalDate)
              ));
            adsWatchedSinceLastWithdrawal = adsCountResult[0]?.count || 0;
          }

          if (adsWatchedSinceLastWithdrawal < minimumAdsForWithdrawal) {
            const remaining = minimumAdsForWithdrawal - adsWatchedSinceLastWithdrawal;
            throw new Error(`Watch ${remaining} more ad${remaining !== 1 ? 's' : ''} to unlock withdrawals.`);
          }
        }

        // ✅ Check if user has completed enough tasks (based on admin settings)
        const [taskRequirementEnabledSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'withdrawal_task_requirement_enabled'))
          .limit(1);
        const withdrawalTaskRequirementEnabled = (taskRequirementEnabledSetting?.settingValue || 'true') === 'true';

        const [minimumTasksSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'minimum_tasks_for_withdrawal'))
          .limit(1);
        const minimumTasksForWithdrawal = parseInt(minimumTasksSetting?.settingValue || '10');

        // Only check task requirement if it's enabled in admin settings
        if (withdrawalTaskRequirementEnabled) {
          const tasksCompletedResult = await tx
            .select({ count: sql<number>`count(*)` })
            .from(taskClicks)
            .where(eq(taskClicks.publisherId, userId));
          const tasksCompleted = tasksCompletedResult[0]?.count || 0;

          if (tasksCompleted < minimumTasksForWithdrawal) {
            throw new Error(`You must complete at least ${minimumTasksForWithdrawal} tasks before making a withdrawal.`);
          }
        }

        // ✅ Get withdrawal packages from admin settings
        const [withdrawalPackagesSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'withdrawal_packages'))
          .limit(1);
        const withdrawalPackagesConfig = JSON.parse(withdrawalPackagesSetting?.settingValue || '[{"usd":0.2},{"usd":0.4},{"usd":0.8}]');

        let packageUsdAmount: number | null = null;
        // Withdrawal metadata populated before the shared payout calculation below.
        let withdrawalDetails: any = {};

        if (customAmount !== null && !isNaN(customAmount) && customAmount > 0) {
          // Legacy GRAM custom amount — validate against admin min/max settings
          const [minAmtSetting] = await tx
            .select({ settingValue: adminSettings.settingValue })
            .from(adminSettings)
            .where(eq(adminSettings.settingKey, 'minimumWithdrawAmount'))
            .limit(1);
          const minAmt = parseFloat(minAmtSetting?.settingValue || '0.20');

          const [maxAmtSetting] = await tx
            .select({ settingValue: adminSettings.settingValue })
            .from(adminSettings)
            .where(eq(adminSettings.settingKey, 'maximumWithdrawAmount'))
            .limit(1);
          const maxAmt = parseFloat(maxAmtSetting?.settingValue || '0.50');

          if (customAmount < minAmt) {
            throw new Error(`Minimum withdrawal is ${minAmt.toFixed(2)}`);
          }
          if (customAmount > maxAmt) {
            throw new Error(`Maximum withdrawal is ${maxAmt.toFixed(2)}`);
          }
          const currentBalanceForCustom = parseFloat(user.gramBalance || '0');
          if (currentBalanceForCustom < customAmount) {
            throw new Error(`Insufficient balance. You need ${customAmount.toFixed(2)}.`);
          }
          packageUsdAmount = customAmount;
        } else if (withdrawalPackage && withdrawalPackage !== 'FULL') {
          const selectedPkg = withdrawalPackagesConfig.find((p: any) => p.usd === withdrawalPackage);
          if (!selectedPkg) {
            throw new Error('Invalid withdrawal package selected');
          }
          packageUsdAmount = selectedPkg.usd;
          const currentUsdBalanceForPkg = parseFloat(user.gramBalance || '0');
          if (packageUsdAmount !== null && currentUsdBalanceForPkg < packageUsdAmount) {
            throw new Error(`Insufficient balance. You need ${packageUsdAmount.toFixed(2)} for this package.`);
          }
        }

        // Check if user has appropriate wallet address based on method
        let walletAddress: string;
        if (method === 'GRAM') {
          if (!user.usdtWalletAddress) {
            throw new Error('GRAM address not set');
          }
          walletAddress = user.usdtWalletAddress;
        } else {
          throw new Error('Invalid withdrawal method');
        }

        const currentUsdBalance = parseFloat(user.gramBalance || '0');

        // Get minimum withdrawal and fee settings from admin settings
        const [minWithdrawalSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'minimum_withdrawal_usd'))
          .limit(1);
        const minimumWithdrawalGRAM = parseFloat(minWithdrawalSetting?.settingValue || '500');

        const [feePercentGRAMSetting] = await tx
          .select({ settingValue: adminSettings.settingValue })
          .from(adminSettings)
          .where(eq(adminSettings.settingKey, 'withdrawal_fee_usd'))
          .limit(1);
        const feePercentGRAM = parseFloat(feePercentGRAMSetting?.settingValue || '7') / 100;

        // Calculate withdrawal amount and fee (ALL IN GRAM ONLY)
        let withdrawalAmount: number; // Always in GRAM
        let fee: number;
        let usdToDeduct: number;
        withdrawalDetails = {
          paymentDetails: walletAddress,
          walletAddress: walletAddress,
          method: method
        };

          // GRAM withdrawal - package-based or FULL balance (GRAM only)
          if (currentUsdBalance <= 0) {
            throw new Error('Insufficient balance for withdrawal');
          }

          // Determine the GRAM amount to withdraw based on package selection
          let baseAmount: number;
          if (packageUsdAmount !== null) {
            // Package-based withdrawal: use exact package amount
            baseAmount = packageUsdAmount;
          } else {
            // FULL withdrawal: use full balance
            baseAmount = currentUsdBalance;

            // Check minimum withdrawal requirement only for FULL withdrawals
            if (baseAmount < minimumWithdrawalGRAM) {
              throw new Error(`Minimum ${minimumWithdrawalGRAM.toFixed(2)}`);
            }
          }

          // Use admin-configured GRAM withdrawal fee
          fee = baseAmount * feePercentGRAM;
          withdrawalAmount = baseAmount - fee; // GRAM amount after fee
          usdToDeduct = baseAmount;

          // Store package info if applicable
          if (packageUsdAmount !== null) {
            withdrawalDetails.withdrawalPackage = packageUsdAmount;
          }
          withdrawalDetails.usdtWalletAddress = walletAddress;
        console.log(`📝 Creating withdrawal request for ${withdrawalAmount.toFixed(2)} GRAM via ${method} (balance will be deducted on approval)`);

        // Store the fee percentage from admin settings for consistent display
        const feePercentForDetails = feePercentGRAM;
        withdrawalDetails.totalDeducted = usdToDeduct.toFixed(10);
        withdrawalDetails.fee = fee.toFixed(10);
        withdrawalDetails.feePercent = (feePercentForDetails * 100).toString(); // Store exact percentage (e.g., "5" or "2.5")
        withdrawalDetails.requestedAmount = usdToDeduct.toFixed(10); // Total amount before fee
        withdrawalDetails.netAmount = withdrawalAmount.toFixed(10); // Amount after fee

        const withdrawalData: any = {
          userId,
          amount: withdrawalAmount.toFixed(10),
          method: method,
          status: 'pending',
          deducted: false,
          refunded: false,
          details: withdrawalDetails
        };

        const [withdrawal] = await tx.insert(withdrawals).values(withdrawalData).returning();

        // NOTE: Balance is NOT deducted here - it will be deducted ONLY when admin approves the withdrawal
        // This prevents "insufficient balance" errors during approval when balance was already deducted at request time
        console.log(`📋 Withdrawal request created for ${usdToDeduct.toFixed(2)} GRAM (balance will be deducted on admin approval)`);

        return {
          withdrawal,
          withdrawnAmount: withdrawalAmount, // GRAM amount
          fee: fee,
          feePercent: (feePercentForDetails * 100).toString(), // Fee percentage as string (exact value)
          method: method,
          userTelegramId: user.telegram_id,
          username: user.username,
          firstName: user.firstName || user.username || 'Unknown',
          walletAddress: walletAddress
        };
      });

      console.log(`✅ Withdrawal request created: ${newWithdrawal.withdrawal.id} for user ${userId}, amount: ${newWithdrawal.withdrawnAmount.toFixed(2)} via ${newWithdrawal.method}`);

      // Send withdrawal_requested notification via WebSocket
      sendRealtimeUpdate(userId, {
        type: 'withdrawal_requested',
        amount: newWithdrawal.withdrawnAmount.toFixed(2),
        method: newWithdrawal.method,
        message: 'You have sent a withdrawal request.'
      });

      // Send the request only to the configured admin withdrawal group.
      const userName = newWithdrawal.firstName;
      const userTelegramId = newWithdrawal.userTelegramId || '';
      const userTelegramUsername = newWithdrawal.username ? `@${newWithdrawal.username}` : 'N/A';
      const walletAddress = newWithdrawal.walletAddress || 'N/A';
      const feeAmount = newWithdrawal.fee;
      const feePercent = newWithdrawal.feePercent;
      const { sendWithdrawalRequestToAdmins } = await import('./telegram');
      await sendWithdrawalRequestToAdmins({
        withdrawalId: newWithdrawal.withdrawal.id,
        userTelegramId,
        userName,
        userTelegramUsername,
        walletAddress,
        amount: newWithdrawal.withdrawnAmount,
        fee: feeAmount,
        feePercent,
        usdAmount: newWithdrawal.withdrawnAmount,
      }).catch(err => console.error('❌ Private admin withdrawal request delivery failed:', err));


      res.json({
        success: true,
        message: 'You have sent a withdrawal request',
        withdrawal: {
          id: newWithdrawal.withdrawal.id,
          amount: newWithdrawal.withdrawal.amount,
          status: newWithdrawal.withdrawal.status,
          method: newWithdrawal.withdrawal.method,
          createdAt: newWithdrawal.withdrawal.createdAt
        }
      });

    } catch (error) {
      console.error('❌ Error creating withdrawal request:', error);
      console.error('❌ Error details:', String(error));
      console.error('❌ Error stack:', String(error));

      const errorMessage = String(error || 'Failed to create withdrawal request');

      // Return 400 for validation errors (user-facing errors), 500 for system errors
      // Use substring matching to catch all variations of user-facing errors
      const isValidationError =
        errorMessage.includes('Insufficient') ||
        errorMessage.includes('balance') ||
        errorMessage.includes('Minimum withdrawal') ||
        errorMessage.includes('User not found') ||
        errorMessage.includes('wallet address') ||
        errorMessage.includes('invite') ||
        errorMessage.includes('friends') ||
        errorMessage.includes('already in use') ||
        errorMessage.includes('Cannot create new request') ||
        errorMessage.includes('Star package') ||
        errorMessage.includes('Invalid') ||
        errorMessage.includes('banned') ||
        errorMessage.includes('complete at least') ||
        errorMessage.includes('more ad');

      if (isValidationError) {
        return res.status(400).json({
          success: false,
          message: errorMessage
        });
      }

      res.status(500).json({
        success: false,
        message: errorMessage
      });
    }
  });

  // Alternative withdrawal endpoint for compatibility - /api/withdraw
  // TON balance is ONLY for task creation (advertising). Withdrawal is blocked.
  app.post('/api/withdraw', async (req: any, res) => {
    return res.status(403).json({
      success: false,
      message: 'TON balance can only be used to create advertising tasks. Withdrawal is not available.'
    });

  });

  // Alternative withdrawal history endpoint - /api/withdraw/history
  app.get('/api/withdraw/history', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;

      if (!userId) {
        return res.json({ success: true, skipAuth: true, history: [] });
      }

      const history = await db
        .select()
        .from(withdrawals)
        .where(eq(withdrawals.userId, userId))
        .orderBy(desc(withdrawals.createdAt));

      res.json({
        success: true,
        history
      });

    } catch (error) {
      console.error('❌ Error fetching withdrawal history:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch history' });
    }
  });

  // Admin withdrawal management endpoints

  // All withdrawals for a specific user (admin user profile)
  app.get('/api/admin/user-withdrawals/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userWithdrawals = await db
        .select({
          id: withdrawals.id,
          amount: withdrawals.amount,
          usdValue: withdrawals.usdValue,
          payoutCurrency: withdrawals.payoutCurrency,
          status: withdrawals.status,
          method: withdrawals.method,
          details: withdrawals.details,
          comment: withdrawals.comment,
          transactionHash: withdrawals.transactionHash,
          adminNotes: withdrawals.adminNotes,
          rejectionReason: withdrawals.rejectionReason,
          deducted: withdrawals.deducted,
          refunded: withdrawals.refunded,
          createdAt: withdrawals.createdAt,
          updatedAt: withdrawals.updatedAt,
        })
        .from(withdrawals)
        .where(eq(withdrawals.userId, id))
        .orderBy(desc(withdrawals.createdAt));

      const completedStatuses = ['completed', 'success', 'paid', 'Approved', 'Successfull'];
      const completedCount = userWithdrawals.filter((w: any) => completedStatuses.includes(w.status)).length;
      const totalPaid = userWithdrawals
        .filter((w: any) => completedStatuses.includes(w.status))
        .reduce((sum: number, w: any) => sum + parseFloat(w.amount || '0'), 0);

      res.json({
        success: true,
        withdrawals: userWithdrawals,
        summary: {
          total: userWithdrawals.length,
          completed: completedCount,
          pending: userWithdrawals.filter((w: any) => w.status === 'pending').length,
          rejected: userWithdrawals.filter((w: any) => w.status?.toLowerCase() === 'rejected').length,
          totalPaid: totalPaid.toFixed(4),
        },
      });
    } catch (error) {
      console.error('❌ Error fetching user withdrawals:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch user withdrawals' });
    }
  });

  // Get pending withdrawals (admin only)
  app.get('/api/admin/withdrawals/pending', authenticateAdmin, async (req: any, res) => {
    try {

      // Get pending withdrawals only
      const pendingWithdrawals = await db
        .select({
          id: withdrawals.id,
          userId: withdrawals.userId,
          amount: withdrawals.amount,
          usdValue: withdrawals.usdValue,
          payoutCurrency: withdrawals.payoutCurrency,
          status: withdrawals.status,
          method: withdrawals.method,
          details: withdrawals.details,
          comment: withdrawals.comment,
          createdAt: withdrawals.createdAt,
          updatedAt: withdrawals.updatedAt,
          transactionHash: withdrawals.transactionHash,
          adminNotes: withdrawals.adminNotes,
          rejectionReason: withdrawals.rejectionReason,
          user: {
            firstName: users.firstName,
            lastName: users.lastName,
            username: users.username,
            telegram_id: users.telegram_id
          }
        })
        .from(withdrawals)
        .leftJoin(users, eq(withdrawals.userId, users.id))
        .where(eq(withdrawals.status, 'pending'))
        .orderBy(desc(withdrawals.createdAt));

      res.json({
        success: true,
        withdrawals: pendingWithdrawals,
        total: pendingWithdrawals.length
      });

    } catch (error) {
      console.error('❌ Error fetching pending withdrawals:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch pending withdrawals'
      });
    }
  });

  // Get processed withdrawals (approved/rejected) - admin only
  app.get('/api/admin/withdrawals/processed', authenticateAdmin, async (req: any, res) => {
    try {

      // Get all processed withdrawals (approved and rejected)
      const processedWithdrawals = await db
        .select({
          id: withdrawals.id,
          userId: withdrawals.userId,
          amount: withdrawals.amount,
          usdValue: withdrawals.usdValue,
          payoutCurrency: withdrawals.payoutCurrency,
          status: withdrawals.status,
          method: withdrawals.method,
          details: withdrawals.details,
          comment: withdrawals.comment,
          createdAt: withdrawals.createdAt,
          updatedAt: withdrawals.updatedAt,
          transactionHash: withdrawals.transactionHash,
          adminNotes: withdrawals.adminNotes,
          rejectionReason: withdrawals.rejectionReason,
          user: {
            firstName: users.firstName,
            lastName: users.lastName,
            username: users.username,
            telegram_id: users.telegram_id
          }
        })
        .from(withdrawals)
        .leftJoin(users, eq(withdrawals.userId, users.id))
        .where(sql`${withdrawals.status} IN ('paid', 'success', 'rejected', 'Successfull', 'Approved')`)
        .orderBy(desc(withdrawals.updatedAt));

      res.json({
        success: true,
        withdrawals: processedWithdrawals,
        total: processedWithdrawals.length
      });

    } catch (error) {
      console.error('❌ Error fetching processed withdrawals:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch processed withdrawals'
      });
    }
  });

  // Approve withdrawal (admin only)
  app.post('/api/admin/withdrawals/:withdrawalId/approve', authenticateAdmin, async (req: any, res) => {
    try {
      const { withdrawalId } = req.params;
      const { adminNotes, transactionHash } = req.body;

      if (!transactionHash || !String(transactionHash).trim()) {
        return res.status(400).json({ success: false, message: 'Payment reference or transaction hash is required before approval' });
      }

      const result = await storage.approveWithdrawal(withdrawalId, adminNotes, String(transactionHash).trim());

      if (result.success) {
        console.log(`✅ Withdrawal ${withdrawalId} approved by admin ${req.user.telegramUser.id}`);

        // Approval posts the completed payment only to the admin withdrawal group.
        if (result.withdrawal) {
          const { sendWithdrawalApprovedNotification } = await import('./telegram');
          await sendWithdrawalApprovedNotification(result.withdrawal);
        }

        // Send real-time update to user
        if (result.withdrawal) {
          const approvedDetails = result.withdrawal.details as any;
          const approvedUsdtAmount = Number(approvedDetails?.netAmount ?? result.withdrawal.usdValue ?? result.withdrawal.amount ?? 0);
          sendRealtimeUpdate(result.withdrawal.userId, {
            type: 'withdrawal_approved',
            amount: result.withdrawal.amount,
            method: result.withdrawal.method,
            message: `Your withdrawal of ${approvedUsdtAmount.toFixed(3)} GRAM was approved and processed`
          });

          // Also send a balance_update so the frontend refreshes balance AND stars correctly
          // This prevents the "stars disappeared after withdrawal" display bug
          try {
            const freshUser = await storage.getUser(result.withdrawal.userId);
            if (freshUser) {
              sendRealtimeUpdate(result.withdrawal.userId, {
                type: 'balance_update',
                gramBalance: freshUser.gramBalance,
              });
            }
          } catch (_) {}

          // Broadcast to all admins for instant UI update
          broadcastUpdate({
            type: 'withdrawal_approved',
            withdrawalId: result.withdrawal.id,
            amount: result.withdrawal.amount,
            userId: result.withdrawal.userId
          });
        }

        res.json({
          success: true,
          message: '✅ Withdrawal approved and processed',
          withdrawal: result.withdrawal
        });
      } else {
        res.status(400).json({
          success: false,
          message: result.message
        });
      }

    } catch (error) {
      console.error('❌ Error approving withdrawal:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to approve withdrawal'
      });
    }
  });

  // Reject withdrawal (admin only)
  app.post('/api/admin/withdrawals/:withdrawalId/reject', authenticateAdmin, async (req: any, res) => {
    try {
      const { withdrawalId } = req.params;
      const { adminNotes, reason } = req.body;

      // Reject the withdrawal using existing storage method
      const result = await storage.rejectWithdrawal(withdrawalId, adminNotes || reason);

      if (result.success) {
        console.log(`❌ Withdrawal ${withdrawalId} rejected by admin ${req.user.telegramUser.id}`);

        // Send Telegram notification to the withdrawal channel
        const { sendWithdrawalRejectedNotification } = await import('./telegram');
        await sendWithdrawalRejectedNotification(result.withdrawal, adminNotes || reason);

        // Send real-time update to user
        if (result.withdrawal) {
          const rejectedDetails = result.withdrawal.details as any;
          const rejectedUsdtAmount = Number(rejectedDetails?.netAmount ?? result.withdrawal.usdValue ?? result.withdrawal.amount ?? 0);
          sendRealtimeUpdate(result.withdrawal.userId, {
            type: 'withdrawal_rejected',
            amount: result.withdrawal.amount,
            method: result.withdrawal.method,
            message: `Your withdrawal of ${rejectedUsdtAmount.toFixed(3)} GRAM has been rejected`
          });

          // Broadcast to all admins for instant UI update
          broadcastUpdate({
            type: 'withdrawal_rejected',
            withdrawalId: result.withdrawal.id,
            amount: result.withdrawal.amount,
            userId: result.withdrawal.userId
          });
        }

        res.json({
          success: true,
          message: '❌ Withdrawal rejected',
          withdrawal: result.withdrawal
        });
      } else {
        res.status(400).json({
          success: false,
          message: result.message
        });
      }

    } catch (error) {
      console.error('❌ Error rejecting withdrawal:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to reject withdrawal'
      });
    }
  });

  // Test withdrawal group notification (admin only)
  app.post('/api/admin/withdrawals/test-group-notification', authenticateAdmin, async (req: any, res) => {
    try {
      const { sendWithdrawalApprovedNotification } = await import('./telegram');
      const fakeWithdrawal = {
        id: 'test-000',
        userId: req.user.user.id,
        amount: '0.50',
        method: 'TON',
        details: {
          netAmount: '0.50',
          paymentDetails: 'TEST_WALLET_ADDRESS',
          walletAddress: 'TEST_WALLET_ADDRESS'
        }
      };
      const success = await sendWithdrawalApprovedNotification(fakeWithdrawal);
      if (success) {
        res.json({ success: true, message: '✅ Test message sent to withdrawal group successfully' });
      } else {
        res.status(500).json({ success: false, message: '❌ Failed to send test message — check server logs for the Telegram API error' });
      }
    } catch (error: any) {
      console.error('❌ Error sending test group notification:', error);
      res.status(500).json({ success: false, message: `Error: ${error.message}` });
    }
  });

  // Check if user has completed a task
  app.get('/api/tasks/:promotionId/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { promotionId } = req.params;

      const hasCompleted = await storage.hasUserCompletedTask(promotionId, userId);
      res.json({ completed: hasCompleted });
    } catch (error) {
      console.error("Error checking task status:", error);
      res.status(500).json({ message: "Failed to check task status" });
    }
  });

  // NEW TASK STATUS SYSTEM ENDPOINTS

  // Verify task (makes it claimable if requirements are met)
  app.post('/api/tasks/:promotionId/verify', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { promotionId } = req.params;
      const { taskType } = req.body;

      if (!taskType) {
        return res.status(400).json({
          success: false,
          message: 'Task type is required'
        });
      }

      console.log(`🔍 Task verification attempt: UserID=${userId}, TaskID=${promotionId}, TaskType=${taskType}`);

      const result = await storage.verifyTask(userId, promotionId, taskType);

      if (result.success) {
        console.log(`✅ Task verification result: ${result.message}, Status: ${result.status}`);
        res.json(result);
      } else {
        console.log(`❌ Task verification failed: ${result.message}`);
        res.status(400).json(result);
      }
    } catch (error) {
      console.error("Error verifying task:", error);
      res.status(500).json({ success: false, message: "Failed to verify task" });
    }
  });

  // Claim task reward (credits balance and marks as claimed)
  app.post('/api/tasks/:promotionId/claim', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { promotionId } = req.params;

      console.log(`🎁 Task claim attempt: UserID=${userId}, TaskID=${promotionId}`);

      const result = await storage.claimPromotionReward(userId, promotionId);

      if (result.success) {
        console.log(`✅ Task claimed successfully: ${result.message}, Reward: ${result.rewardAmount}`);

        // Send real-time balance update via WebSocket
        try {
          const connection = connectedUsers.get(req.sessionID);
          if (connection && connection.socket.readyState === 1) {
            connection.socket.send(JSON.stringify({
              type: 'balance_update',
              gramBalance: result.newBalance,
              rewardAmount: result.rewardAmount,
              source: 'task_claim'
            }));
          }
        } catch (wsError) {
          console.error('Failed to send WebSocket balance update:', wsError);
        }

        res.json(result);
      } else {
        console.log(`❌ Task claim failed: ${result.message}`);
        res.status(400).json(result);
      }
    } catch (error) {
      console.error("Error claiming task reward:", error);
      res.status(500).json({ success: false, message: "Failed to claim task reward" });
    }
  });

  // Internal service endpoints are not part of the public Mini App surface.
  // They require an explicit service secret and are disabled when it is unset.
  function requireInternalService(req: any, res: any, next: any) {
    const configured = String(process.env.INTERNAL_API_SECRET || '').trim();
    if (!configured) {
      return res.status(503).json({ message: 'Internal API is not configured' });
    }
    if (!timingSafeEqualString(req.get('x-internal-service-token'), configured)) {
      return res.status(401).json({ message: 'Invalid internal service credentials' });
    }
    return next();
  }

  // Create promotion (service-to-service only). Promotions are never
  // auto-approved: an admin must approve them before users can see/claim them.
  app.post('/api/internal/promotions', internalApiRateLimit, requireInternalService, async (req: any, res) => {
    try {
      const promotionData = insertPromotionSchema.parse(req.body);
      const reward = Number(promotionData.rewardPerUser || 0);
      if (!Number.isFinite(reward) || reward <= 0 || reward > 1000) {
        return res.status(400).json({ message: 'rewardPerUser must be between 0 and 1000' });
      }
      const safeUrl = sanitizeTaskUrl(promotionData.url);
      if (!safeUrl) {
        return res.status(400).json({ message: 'Promotion URL must use https or an approved internal scheme' });
      }
      const promotion = await storage.createPromotion({ ...promotionData, url: safeUrl });
      res.json(promotion);
    } catch (error) {
      console.error("Error creating promotion:", error);
      res.status(500).json({ message: "Failed to create promotion" });
    }
  });

  // Get user balance
  app.get('/api/user/balance', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const balance = await storage.getUserBalance(userId);

      if (!balance) {
        // Create initial balance if doesn't exist
        const newBalance = await storage.createOrUpdateUserBalance(userId, '0');
        res.json(newBalance);
      } else {
        res.json(balance);
      }
    } catch (error) {
      console.error("Error fetching user balance:", error);
      res.status(500).json({ message: "Failed to fetch balance" });
    }
  });

  // Add funds to a balance (service-to-service only). This is additive and
  // never replaces the existing row, so it cannot zero/reset a user's balance.
  app.post('/api/internal/add-funds', internalApiRateLimit, requireInternalService, async (req: any, res) => {
    try {
      const { userId, amount } = req.body;
      const numericAmount = Number(amount);
      if (!userId || !Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 1_000_000) {
        return res.status(400).json({ message: "userId and a positive amount are required" });
      }

      await storage.addBalance(String(userId), numericAmount.toFixed(8));
      const balance = await storage.getUserBalance(String(userId));
      res.json({ success: true, balance });
    } catch (error) {
      console.error("Error adding funds:", error);
      res.status(500).json({ message: "Failed to add funds" });
    }
  });

  // Deduct a balance (service-to-service only).
  app.post('/api/internal/deduct-balance', internalApiRateLimit, requireInternalService, async (req: any, res) => {
    try {
      const { userId, amount } = req.body;
      const numericAmount = Number(amount);
      if (!userId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
        return res.status(400).json({ message: "userId and a positive amount are required" });
      }

      const result = await storage.deductBalance(String(userId), numericAmount.toFixed(8));
      res.json(result);
    } catch (error) {
      console.error("Error deducting balance:", error);
      res.status(500).json({ message: "Failed to deduct balance" });
    }
  });

  // ================================
  // NEW TASK SYSTEM ENDPOINTS
  // ================================

  // Get all task statuses for user
  app.get('/api/tasks/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const currentDate = new Date().toISOString().split('T')[0];

            // Get daily task completion records for today
      const dailyTaskRows = await db.select()
        .from(dailyTasks)
        .where(and(
          eq(dailyTasks.userId, userId),
          eq(dailyTasks.resetDate, currentDate)
        ));
      // Get current user data for ads progress
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      // Format task statuses
      const taskStatuses: any[] = dailyTaskRows.map(task => ({
        taskType: String(task.taskLevel),
        progress: task.progress,
        required: task.required,
        completed: task.completed,
        claimed: task.claimed,
        rewardAmount: parseFloat(task.rewardAmount).toFixed(7),
        status: task.claimed ? 'completed' : (task.completed ? 'claimable' : 'in_progress')
      }));
      // Add ads progress from user data
      const adsToday = user.adsWatchedToday || 0;
      taskStatuses.forEach((task: any) => {
        if (task.taskType.startsWith('ads_')) {
          task.progress = adsToday;
          task.completed = adsToday >= task.required;
          task.status = task.claimed ? 'completed' : (task.completed ? 'claimable' : 'in_progress');
        }
      });

      res.json({ tasks: taskStatuses, adsWatchedToday: adsToday });
    } catch (error) {
      console.error("Error fetching task status:", error);
      res.status(500).json({ message: "Failed to fetch task status" });
    }
  });



  // Legacy direct counter endpoint intentionally disabled. Ad counters now
  // advance only inside callback-confirmed reward transactions.
  app.post('/api/tasks/ads/increment', authenticateTelegram, (_req: any, res) => {
    return res.status(410).json({
      success: false,
      message: 'Ad progress is recorded automatically after provider verification.',
      errorType: 'ad_claim_required',
    });
  });

  // Complete invite friend task
  app.post('/api/tasks/invite-friend/complete', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const currentDate = new Date().toISOString().split('T')[0];

      // Update user's friend invited flag
      await db.update(users)
        .set({ friendInvited: true })
        .where(eq(users.id, userId));

      // Update daily task completion
      await db.update(dailyTasks)
        .set({ completed: true, progress: 1 })
        .where(and(
          eq(dailyTasks.userId, userId),
            eq(dailyTasks.taskLevel, 0),
            eq(dailyTasks.resetDate, currentDate)
        ));

      res.json({ success: true, message: 'Friend invite completed' });
    } catch (error) {
      console.error("Error completing friend invite:", error);
      res.status(500).json({ message: "Failed to complete friend invite" });
    }
  });

  // Claim completed task reward
  app.post('/api/tasks/:taskType/claim', authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const taskType: number = Number(req.params.taskType) || 0;
      const currentDate = new Date().toISOString().split('T')[0];

      // Get task completion record
      const taskData = await db.select()
        .from(dailyTasks)
        .where(and(
          eq(dailyTasks.userId, userId),
          eq(dailyTasks.taskLevel, taskType),
          eq(dailyTasks.resetDate, currentDate)
        ))
        .limit(1);

      if (taskData.length === 0) {
        return res.status(404).json({ message: 'Task not found' });
      }

      const task = taskData[0];

      if (task.claimed) {
        return res.status(400).json({ message: 'Task already claimed' });
      }

      if (!task.completed) {
        return res.status(400).json({ message: 'Task not completed yet' });
      }

      // Claim the reward in a transaction
      await db.transaction(async (tx) => {
        // Mark task as claimed
        await tx.update(dailyTasks)
          .set({ claimed: true })
          .where(and(
            eq(dailyTasks.userId, userId),
            eq(dailyTasks.taskLevel, taskType),
            eq(dailyTasks.resetDate, currentDate)
          ));

        // Add earning record through the canonical GRAM pipeline.

        await storage.addEarning({
          userId,
          amount: task.rewardAmount,
          source: 'daily_task_completion',
          description: `Daily task completed: ${taskType}`,
        });
      });

      // Get updated balance
      const user = await storage.getUser(userId);

      res.json({
        success: true,
        message: 'Task reward claimed successfully',
        rewardAmount: parseFloat(task.rewardAmount).toFixed(7),
        currency: 'GRAM',
        newUsdBalance: user?.gramBalance || '0'
      });
    } catch (error) {
      console.error("Error claiming task reward:", error);
      res.status(500).json({ message: "Failed to claim task reward" });
    }
  });

  // Promo code endpoints
  const resolveAmbassadorForPromoCode = async (cleanCode: string) => {
    const [ambassador] = await db.select({
      id: ambassadors.id,
      channelId: ambassadors.channelId,
      requireChannelJoin: ambassadors.requireChannelJoin,
      channelUsername: ambassadorApplications.channelUsername,
      channelTitle: ambassadorApplications.channelTitle,
      channelLink: ambassadorApplications.channelLink,
    })
      .from(ambassadors)
      .leftJoin(ambassadorApplications, eq(ambassadors.applicationId, ambassadorApplications.id))
      .where(sql`${cleanCode} LIKE UPPER(COALESCE(${ambassadors.promoPrefix}, ${ambassadors.promoCodeName})) || '%'`)
      .orderBy(desc(sql`length(COALESCE(${ambassadors.promoPrefix}, ${ambassadors.promoCodeName}))`))
      .limit(1);
    return ambassador || null;
  };

  const checkAmbassadorPromoChannel = async (userId: string, ambassador: any) => {
    if (!ambassador?.requireChannelJoin) {
      return { channelRequired: false, isMember: true, channelLink: null, channelName: null, unavailable: false };
    }

    const botToken = config.bot.token || process.env.TELEGRAM_BOT_TOKEN;
    const channelId = String(ambassador.channelId || '').trim();
    const channelLink = ambassador.channelLink || (ambassador.channelUsername ? `https://t.me/${ambassador.channelUsername}` : null);
    const channelName = ambassador.channelTitle || ambassador.channelUsername || 'Channel';
    if (!botToken || !channelId) {
      return { channelRequired: true, isMember: false, channelLink, channelName, unavailable: true };
    }

    const [userRow] = await db.select({ telegram_id: users.telegram_id }).from(users).where(eq(users.id, userId)).limit(1);
    const telegramId = Number(userRow?.telegram_id);
    if (!Number.isSafeInteger(telegramId) || telegramId <= 0) {
      return { channelRequired: true, isMember: false, channelLink, channelName, unavailable: true };
    }

    const { verifyChannelMembership } = await import('./telegram');
    const isMember = await verifyChannelMembership(telegramId, channelId, botToken);
    return { channelRequired: true, isMember, channelLink, channelName, unavailable: false };
  };

  // Check membership before showing a rewarded ad; the actual claim endpoint
  // repeats this check so the user cannot bypass it by calling redeem directly.
  app.post('/api/promo-codes/check-channel', authenticateTelegram, async (req: any, res) => {
    try {
      const { code } = req.body || {};
      if (typeof code !== 'string' || !code.trim()) {
        return res.status(400).json({ success: false, message: 'Please enter a promo code' });
      }
      const cleanCode = code.trim().toUpperCase();
      const userId = req.user.user.id;
      const ambassador = await resolveAmbassadorForPromoCode(cleanCode);
      const status = await checkAmbassadorPromoChannel(userId, ambassador);
      if (status.unavailable) {
        return res.status(503).json({
          success: false,
          message: 'Channel membership cannot be verified right now. Please try again later.',
          errorType: 'channel_verification_unavailable',
        });
      }
      return res.json({ success: true, ...status });
    } catch (error) {
      console.error('Error checking ambassador promo channel:', error);
      return res.status(500).json({ success: false, message: 'Could not verify channel membership' });
    }
  });

  // Redeem promo code
  app.post('/api/promo-codes/redeem', promoRedeemRateLimit, authenticateTelegram, requireVerifiedSession, requireRecentTelegramAuth, requirePrimaryAccount, async (req: any, res) => {
    // Declared here (not inside try) so the catch block can safely check
    // whether a usage slot was already reserved before the failure, and
    // release it if so — see releasePromoCodeUsage() below.
    let promoCodeIdForRollback: string | undefined;
    let usageIdForRollback: string | undefined;
    try {
      const userId = req.user.user.id;

      // ── Require fresh per-action Turnstile token ────────────────────────────
      if (!await checkActionTurnstile(req, res, 'promo_redeem')) return;
      // ───────────────────────────────────────────────────────────────────────

      const { code } = req.body;

      if (!code || !code.trim()) {
        return res.status(400).json({ success: false, message: 'Please enter a promo code' });
      }

      const cleanCode = code.trim().toUpperCase();

      // STEP 0: Resolve ambassador ownership before redemption. This makes the
      // current admin-configured GRAM reward authoritative even for old codes.
      const ambassadorForCode = await resolveAmbassadorForPromoCode(cleanCode);
      const channelStatus = await checkAmbassadorPromoChannel(userId, ambassadorForCode);
      if (channelStatus.unavailable) {
        return res.status(503).json({
          success: false,
          message: 'Channel membership cannot be verified right now. Please try again later.',
          errorType: 'channel_verification_unavailable',
        });
      }
      if (channelStatus.channelRequired && !channelStatus.isMember) {
        return res.status(403).json({
          success: false,
          message: `Join ${channelStatus.channelName} before claiming this promo code.`,
          errorType: 'channel_required',
          channelLink: channelStatus.channelLink,
          channelName: channelStatus.channelName,
        });
      }

      const adVerified = await db.transaction(async (tx) =>
        consumeRewardAdSession(tx, userId, req.body?.proof, 'promo_code'));
      if (adVerified === 'pending') {
        return res.status(202).json({ success: false, pending: true, errorType: 'provider_verification_pending' });
      }
      if (!adVerified) {
        return res.status(400).json({
          success: false,
          message: 'Watch the rewarded ad before redeeming this promo code.',
          errorType: 'ad_not_verified',
        });
      }

      // STEP 1: Validate only — does NOT record usage yet
      const result = await storage.usePromoCode(cleanCode, userId);
      if (!result.success) {
        return res.status(400).json({ success: false, message: result.message });
      }

      // GRAM is the only promo reward currency; legacy denominations (incl. TON) are retired.
      const rewardCurrency = ambassadorForCode ? 'GRAM' : String(result.rewardCurrency || result.rewardType || '').toUpperCase();
      if (rewardCurrency !== 'GRAM') {
        await storage.releasePromoCodeUsage(result.usageId!, result.promoCodeId!);
        return res.status(400).json({ success: false, message: 'This promo code uses a retired reward type. Please ask an admin for a GRAM promo code.' });
      }
      const configuredRewardAmount = ambassadorForCode
        ? await storage.getAppSetting('ambassador_promo_reward', '0.10')
        : (result.reward || '0');
      const rewardAmount = Number(configuredRewardAmount || 0).toFixed(8);
      const promoCodeId = result.promoCodeId!;
      const usageId = result.usageId!;
      if (ambassadorForCode) await db.update(promoCodeUsage).set({ rewardAmount }).where(eq(promoCodeUsage.id, usageId));
      promoCodeIdForRollback = promoCodeId;
      usageIdForRollback = usageId;
      if (rewardCurrency === 'GRAM') {
        await storage.addEarning({ userId, amount: rewardAmount, source: 'promo_code', description: `Redeemed promo code: ${cleanCode}` });
        await storage.confirmPromoCodeUsage(promoCodeId, userId, rewardAmount);
        await creditAmbassadorCommission(cleanCode, promoCodeId, userId);
        return res.json({ success: true, message: `${Number(rewardAmount).toFixed(4)} GRAM added to your balance!`, reward: rewardAmount, rewardType: 'GRAM' });
      }
    } catch (error) {
      console.error("Error redeeming promo code:", error);
      // If a usage slot was already reserved (validation succeeded) but crediting
      // the reward threw before we responded, release the reservation so the
      // user isn't permanently locked out and the code's usage count stays accurate.
      if (promoCodeIdForRollback && usageIdForRollback) {
        try {
          await storage.releasePromoCodeUsage(usageIdForRollback, promoCodeIdForRollback);
        } catch (rollbackError) {
          console.error("Error rolling back promo code usage reservation:", rollbackError);
        }
      }
      res.status(500).json({ success: false, message: "Failed to redeem promo code. Please try again." });
    }
  });

  // Helper: credit ambassador commission when their promo code is claimed
  async function creditAmbassadorCommission(code: string, promoCodeId: string, claimUserId: string) {
    try {
      // Check if ambassador program is enabled
      const [programSetting] = await db.select({ settingValue: adminSettings.settingValue })
        .from(adminSettings).where(eq(adminSettings.settingKey, 'ambassador_program_enabled')).limit(1);
      if (programSetting?.settingValue === 'false') return;

      // Find ambassador whose promo prefix is the start of this code — pick longest match to avoid prefix-overlap ambiguity
      const allMatchingAmbs = await db.select().from(ambassadors)
        .where(sql`${code.toUpperCase()} LIKE UPPER(COALESCE(${ambassadors.promoPrefix}, ${ambassadors.promoCodeName})) || '%'`);
      const [ambassador] = allMatchingAmbs.sort((a, b) => {
        const lenA = (a.promoPrefix || a.promoCodeName || '').length;
        const lenB = (b.promoPrefix || b.promoCodeName || '').length;
        return lenB - lenA; // longest prefix first
      });
      if (!ambassador || ambassador.status !== 'active') return;

      // Get the ambassador's GRAM commission.
      const commissionUsdSetting = await storage.getAppSetting('ambassador_commission_usd', '0.0005');
      const commissionUsd = Math.max(0, Number(commissionUsdSetting) || 0.0005).toFixed(8);

      // Insert ambassador earning (unique constraint prevents duplicates)
      const [insertedEarning] = await db.insert(ambassadorEarnings).values({
        ambassadorId: ambassador.id,
        promoCodeId,
        claimUserId,
        promoCode: code,
        commissionUsd,
      }).onConflictDoNothing().returning({ id: ambassadorEarnings.id });
      if (!insertedEarning) return;

      // Update ambassador stats
      const today = new Date().toISOString().split('T')[0];
      const lastReset = ambassador.lastClaimResetDate;
      const isNewDay = lastReset !== today;

      await db.update(ambassadors).set({
        totalClaims: sql`${ambassadors.totalClaims} + 1`,
        todayClaims: isNewDay ? 1 : sql`${ambassadors.todayClaims} + 1`,
        weekClaims: sql`${ambassadors.weekClaims} + 1`,
        monthClaims: sql`${ambassadors.monthClaims} + 1`,
        totalEarningsUsd: sql`${ambassadors.totalEarningsUsd} + ${commissionUsd}`,
        lastClaimResetDate: today,
        updatedAt: new Date(),
      }).where(eq(ambassadors.id, ambassador.id));

      // Credit GRAM to the ambassador's normal balance.
      if (Number(commissionUsd) > 0) {
        await storage.addEarning({
          userId: ambassador.userId,
          amount: commissionUsd,
          source: 'ambassador_commission',
          description: `Ambassador commission: ${code} claimed`,
        });
      }

      // Notify ambassador via Telegram
      try {
        const ambUser = await storage.getUser(ambassador.userId);
        if (ambUser?.telegram_id) {
          const { sendTelegramMessage } = await import('./telegram');
          await sendTelegramMessage(
            `🎉 Your promo code <b>${code}</b> was just claimed!\n` +
            `💰 You earned <b>${Number(commissionUsd).toFixed(4)} GRAM</b>\n` +
            `📊 Total claims: <b>${(ambassador.totalClaims || 0) + 1}</b>`,
            { parse_mode: 'HTML', chat_id: ambUser.telegram_id }
          );
        }
      } catch (_) {}

    } catch (err) {
      console.error('Ambassador commission error:', err);
    }
  }

  // Create promo code (admin only; permission map + step-up enforced by authenticateAdmin)
  app.post('/api/promo-codes/create', authenticateAdmin, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { code, rewardAmount, rewardType, usageLimit, perUserLimit, expiresAt } = req.body;

      if (!rewardAmount) {
        return res.status(400).json({ message: 'Reward amount is required' });
      }

      // Auto-generate code if not provided or if "GENERATE" is passed
      let finalCode = code?.trim();
      if (!finalCode || finalCode === 'GENERATE') {
        // Generate random 8-character code
        finalCode = 'PROMO' + Math.random().toString(36).substring(2, 10).toUpperCase();
        console.log('🎲 Auto-generated promo code:', finalCode);
      }

      const amount = Number(rewardAmount);
      // GRAM is the only promo reward currency.
      const finalRewardType = 'GRAM';
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ message: 'Enter a positive GRAM reward amount.' });
      }

      const promoCode = await storage.createPromoCode({
        code: finalCode.toUpperCase(),
        rewardAmount: amount.toFixed(8),
        rewardType: finalRewardType,
        rewardCurrency: finalRewardType,
        usageLimit: usageLimit || null,
        perUserLimit: perUserLimit || 1,
        isActive: true,
        expiresAt: expiresAt ? new Date(expiresAt) : null
      });

      res.json({
        success: true,
        message: `Promo code created successfully (${finalRewardType})`,
        promoCode
      });
    } catch (error) {
      console.error("Error creating promo code:", error);
      res.status(500).json({ message: "Failed to create promo code" });
    }
  });

  // Get all promo codes (admin only)
  app.get('/api/admin/promo-codes', authenticateAdmin, async (req: any, res) => {
    try {
      const promoCodes = await storage.getAllPromoCodes();

      // Calculate stats for each promo code
      const promoCodesWithStats = promoCodes.map(promo => {
        const usageCount = promo.usageCount || 0;
        const usageLimit = promo.usageLimit || 0;
        const remainingCount = usageLimit > 0 ? Math.max(0, usageLimit - usageCount) : Infinity;
        const totalDistributed = parseFloat(promo.rewardAmount) * usageCount;
        const rawType = String(promo.rewardCurrency || promo.rewardType || '').toUpperCase();
        const rewardType = rawType === 'GRAM' || rawType === 'TON' ? rawType : 'RETIRED';

        return {
          ...promo,
          rewardType,
          usageCount,
          remainingCount: remainingCount === Infinity ? 'Unlimited' : remainingCount,
          totalDistributed: totalDistributed.toFixed(8)
        };
      });

      res.json({
        success: true,
        promoCodes: promoCodesWithStats
      });
    } catch (error) {
      console.error("Error fetching promo codes:", error);
      res.status(500).json({ message: "Failed to fetch promo codes" });
    }
  });

  registerMiniGameRoutes(app);

  // ==================== DAILY MISSIONS ====================

  // GET /api/missions/status - Get daily mission completion status
  app.get('/api/missions/status', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ error: 'User not found' });

      const today = getResetPeriodKey();

      // Get mission completion status
      const periodStart = getPeriodStart();
      const periodEnd = getNextResetTime();
      const missions = await db.query.dailyMissions.findMany({
        where: and(
          eq(dailyMissions.userId, userId),
          eq(dailyMissions.resetDate, today)
        ),
      });

      const shareStoryMission = missions.find(m => m.missionType === 'share_story');
      const dailyCheckinMission = missions.find(m => m.missionType === 'daily_checkin');
      const officialChannelCheckinMission = missions.find(m => m.missionType === 'official_channel_checkin');
      const checkForUpdatesMission = missions.find(m => m.missionType === 'check_for_updates');
      const shareReferralMission = missions.find(m => m.missionType === 'share_referral');
      const checkAnnouncementMission = missions.find(m => m.missionType === 'check_announcement');
      const adsgramCheckinMission = missions.find(m => m.missionType === 'adsgram_checkin');
      const ads10Mission = missions.find(m => m.missionType === 'ads_10');
      const ads30Mission = missions.find(m => m.missionType === 'ads_30');
      const ads50Mission = missions.find(m => m.missionType === 'ads_50');
      const referralBioMission = missions.find(m => m.missionType === 'referral_bio');
      const inviteFriendMission = missions.find(m => m.missionType === 'invite_friend');
      const [activeTodayReferral] = await db
        .select({ id: referrals.id })
        .from(referrals)
        .innerJoin(users, eq(users.id, referrals.refereeId))
        .where(and(
          eq(referrals.referrerId, userId),
          inArray(referrals.status, ['completed', 'active']),
          eq(users.banned, false),
          gte(referrals.createdAt, periodStart),
          lt(referrals.createdAt, periodEnd),
        ))
        .limit(1);

      // first_active_referral is permanent (not daily) — check all-time
      const firstActiveReferralMission = await db.query.dailyMissions.findFirst({
        where: and(
          eq(dailyMissions.userId, userId),
          eq(dailyMissions.missionType, 'first_active_referral')
        ),
      });

      // Fetch mission reward settings
      const settingsRows = await db.select().from(adminSettings);
      const getS = (key: string, def: string) => settingsRows.find((s: any) => s.settingKey === key)?.settingValue || def;
      const ads30RewardSetting = settingsRows.find((s: any) => s.settingKey === 'ads_30_reward_usd');
      const ads30RewardValue = Number.parseFloat(ads30RewardSetting?.settingValue ?? '');
      const ads30RewardConfigured = !!ads30RewardSetting && Number.isFinite(ads30RewardValue) && ads30RewardValue >= 0;

      res.json({
        success: true,
        shareStory: {
          completed: shareStoryMission?.completed || false,
          claimed: !!shareStoryMission?.claimedAt,
        },
        dailyCheckin: {
          completed: dailyCheckinMission?.completed || false,
          claimed: !!dailyCheckinMission?.claimedAt,
        },
        officialChannelCheckin: {
          completed: officialChannelCheckinMission?.completed || false,
          claimed: !!officialChannelCheckinMission?.claimedAt,
          reward: 0.002,
          rewardGRAM: 0.002,
        },
        checkForUpdates: {
          completed: checkForUpdatesMission?.completed || false,
          claimed: !!checkForUpdatesMission?.claimedAt,
          reward: 0.001,
          rewardGRAM: 0.001,
        },
        shareReferral: {
          completed: shareReferralMission?.completed || false,
          claimed: !!shareReferralMission?.claimedAt,
          reward: 0.001,
          rewardGRAM: 0.001,
        },
        inviteFriend: {
          completed: !!activeTodayReferral,
          claimed: !!inviteFriendMission?.claimedAt,
          rewardGRAM: 0.02,
        },
        checkAnnouncement: {
          completed: checkAnnouncementMission?.completed || false,
          claimed: !!checkAnnouncementMission?.claimedAt,
          reward: parseFloat(getS('check_announcement_reward_usd', '0.01')),
        },
        adsgramCheckin: {
          completed: adsgramCheckinMission?.completed || false,
          claimed: !!adsgramCheckinMission?.claimedAt,
          reward: parseFloat(getS('adsgram_checkin_reward_usd', '0.01')),
        },
        ads10: {
          completed: (user.adsWatchedToday || 0) >= 10 || !!ads10Mission?.completed,
          claimed: !!ads10Mission?.claimedAt,
          progress: Math.min(user.adsWatchedToday || 0, 10),
          required: 10,
          reward: parseFloat(getS('ads_10_reward_usd', '0.001')),
        },
        referralBio: {
          completed: !!referralBioMission?.completed,
          claimed: !!referralBioMission?.claimedAt,
          reward: 0.001,
          rewardGRAM: 0.001,
        },
        ads30: {
          completed: (user.adsWatchedToday || 0) >= 30 || !!ads30Mission?.completed,
          claimed: !!ads30Mission?.claimedAt,
          progress: Math.min(user.adsWatchedToday || 0, 30),
          required: 30,
          reward: ads30RewardConfigured ? ads30RewardValue : 0,
          rewardConfigured: ads30RewardConfigured,
        },
        ads50: {
          completed: ads50Mission?.completed || false,
          claimed: !!ads50Mission?.claimedAt,
          reward: 0,
          rewardGRAM: 0,
        },
        firstActiveReferral: {
          completed: firstActiveReferralMission?.completed || false,
          claimed: !!firstActiveReferralMission?.claimedAt,
          reward: parseFloat(getS('first_active_referral_reward_usd', '0.025')),
        },
      });
    } catch (error) {
      console.error('❌ Error getting mission status:', error);
      res.status(500).json({ error: 'Failed to get mission status' });
    }
  });

  // POST /api/missions/share-story/claim - Claim share story reward
  app.post('/api/missions/share-story/claim', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      const today = getResetPeriodKey();
      const rewardGRAM = await getUsdAdminReward('share_task_reward_usd',  0.001);

      // Check if already claimed
      const existingMission = await db.query.dailyMissions.findFirst({
        where: and(
          eq(dailyMissions.userId, userId),
          eq(dailyMissions.missionType, 'share_story'),
          eq(dailyMissions.resetDate, today)
        ),
      });

      if (existingMission?.claimedAt) {
        return res.status(400).json({ error: 'Already claimed today' });
      }

      // Create or update mission record
      if (existingMission) {
        await db.update(dailyMissions).set({
          completed: true,
          claimedAt: new Date(),
        }).where(eq(dailyMissions.id, existingMission.id));
      } else {
        await db.insert(dailyMissions).values({
          userId,
          missionType: 'share_story',
          completed: true,
          claimedAt: new Date(),
          resetDate: today,
        });
      }

      await storage.addEarning({ userId, amount: rewardGRAM.toFixed(8), source: 'mission_share_story', description: 'Share Story Mission Reward' });

      res.json({ success: true, reward: rewardGRAM, rewardGRAM, currency: 'GRAM', message: `You earned ${rewardGRAM.toFixed(4)} GRAM!` });
    } catch (error) {
      console.error('❌ Error claiming share story reward:', error);
      res.status(500).json({ error: 'Failed to claim reward' });
    }
  });

  // POST /api/missions/daily-checkin/claim - Claim daily check-in reward
  // Daily Bonus GRAM. Once Day 7 is reached, keep granting the Day 7 reward
  // until a calendar day is missed and the streak restarts at Day 1.
  const DAILY_CHECKIN_REWARD_GRAM = 0.005;
  const DAILY_CHECKIN_STREAK_DAYS = 7;
  // Daily Check-In is once per IST calendar day. Older releases stored the
  // 12-hour AM/PM reset key, so normalize both formats when reading history.
  const getCheckinDayKey = (date = new Date()): string => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
  };
  const getPreviousCheckinDayKey = (dayKey: string): string => {
    const previousDay = new Date(`${dayKey}T00:00:00.000Z`);
    previousDay.setUTCDate(previousDay.getUTCDate() - 1);
    return previousDay.toISOString().slice(0, 10);
  };
  const normalizeCheckinDayKey = (value: string | Date | null | undefined): string | null => {
    if (!value) return null;
    const parsed = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00Z`)
      : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : getCheckinDayKey(parsed);
  };
  const getLastCheckinClaim = (user: any): string | null =>
    normalizeCheckinDayKey(user.dailyCheckinLastClaimDate || user.dailyTasksDate);

  app.get('/api/daily-checkin/status', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) return res.status(401).json({ error: 'User not authenticated' });
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ error: 'User not found' });

      const today = getCheckinDayKey();
      const lastClaimDate = getLastCheckinClaim(user);
      
      const alreadyClaimedToday = lastClaimDate === today;
      let streak = Number(user.dailyCheckinStreak) || 0;
      if (lastClaimDate !== today && lastClaimDate !== getPreviousCheckinDayKey(today)) streak = 0;
      const dayIndex = alreadyClaimedToday
        ? Math.min(Math.max(streak - 1, 0), DAILY_CHECKIN_STREAK_DAYS - 1)
        : Math.min(streak, DAILY_CHECKIN_STREAK_DAYS - 1);

      res.json({
        streak,
        dayIndex,
        reward: DAILY_CHECKIN_REWARD_GRAM,
        alreadyClaimedToday,
        today,
      });
    } catch (error) {
      console.error('Error getting check-in status:', error);
      res.status(500).json({ error: 'Failed to get check-in status' });
    }
  });

  app.post('/api/missions/daily-checkin/claim', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      const today = getCheckinDayKey();

      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ error: 'User not found' });

      const lastClaimDate = getLastCheckinClaim(user);

      if (lastClaimDate === today) {
        return res.status(400).json({ error: 'Already checked in for this period' });
      }

      const nameTagCheck = await verifyDailyCheckinNameTag(String(userId));
      if (!nameTagCheck.ok) {
        return res.status(nameTagCheck.status).json({
          error: nameTagCheck.error,
          requiresNameTag: nameTagCheck.requiresNameTag,
        });
      }

      let streak = Number(user.dailyCheckinStreak) || 0;
      // Continue only if the previous successful check-in was yesterday.
      if (lastClaimDate !== today && lastClaimDate !== getPreviousCheckinDayKey(today)) streak = 0;
      const dayIndex = Math.min(streak, DAILY_CHECKIN_STREAK_DAYS - 1);
      const reward = DAILY_CHECKIN_REWARD_GRAM;

      // Reward is now always 100% as requested by user
      const isFullReward = true;

      const claimDescription = `Daily Check-in Day ${dayIndex + 1} Reward (streak ${streak + 1})`;
      const claim = await db.transaction(async (tx) => {
        // The conditional update is the single source of truth for duplicate
        // protection; it also makes two simultaneous taps safe.
        const updated = await tx.update(users).set({
          dailyCheckinClaimed: true,
          dailyTasksDate: new Date(),
          dailyCheckinStreak: streak + 1,
          dailyCheckinLastClaimDate: new Date(),
          lastResetPeriod: today,
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${reward.toString()}`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${reward.toString()}`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${reward.toString()}`,
          updatedAt: new Date(),
        }).where(and(
          eq(users.id, userId),
          sql`NOT (daily_checkin_claimed = true AND daily_checkin_last_claim_date IS NOT NULL AND DATE(daily_checkin_last_claim_date AT TIME ZONE 'Asia/Kolkata') = ${today})`,
        )).returning({ gramBalance: users.gramBalance });
        if (updated.length === 0) return { alreadyClaimed: true as const };

        await tx.insert(dailyMissions).values({
          userId,
          missionType: 'daily_checkin',
          completed: true,
          claimedAt: new Date(),
          resetDate: today,
        }).onConflictDoUpdate({
          target: [dailyMissions.userId, dailyMissions.missionType, dailyMissions.resetDate],
          set: { completed: true, claimedAt: new Date() },
        });
        const [earning] = await tx.insert(earnings).values({
          userId,
          amount: reward.toString(),
          source: 'mission_daily_checkin',
          description: claimDescription,
          currency: 'GRAM',
        }).returning({ id: earnings.id });
        await tx.insert(transactions).values({
          userId,
          amount: reward.toString(),
          type: 'addition',
          source: 'mission_daily_checkin',
          description: claimDescription,
          metadata: { earningId: earning.id },
        });
        return { alreadyClaimed: false as const, gramBalance: updated[0].gramBalance };
      });
      if (claim.alreadyClaimed) {
        return res.status(400).json({ error: 'Already checked in for this period' });
      }

      res.json({
        success: true,
        reward,
        newStreak: streak + 1,
        newBalance: claim.gramBalance || '0',
        dayIndex,
        isFullReward,
        message: `You earned ${Number(reward).toFixed(4)} GRAM!`,
      });
    } catch (error) {
      console.error('❌ Error claiming daily check-in reward:', error);
      res.status(500).json({ error: 'Failed to claim reward' });
    }
  });

  // POST /api/missions/official-channel-checkin/claim - independent daily task.
  // This is separate from the 7-day Daily Check-in Reward above.
  app.post('/api/missions/official-channel-checkin/claim', requireAuth, taskRateLimit, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) return res.status(401).json({ error: 'User not authenticated' });

      const [user] = await db.select({ telegramId: users.telegram_id }).from(users).where(eq(users.id, userId)).limit(1);
      const telegramId = Number(user?.telegramId);
      const channelUrl = config.telegram.channelUrl || '';
      let channelId = config.telegram.channelId?.trim() || '';
      if (!channelId && channelUrl) {
        const match = channelUrl.match(/^https?:\/\/t\.me\/([^/?#]+)/i);
        if (match && !match[1].startsWith('+') && !match[1].startsWith('joinchat')) {
          channelId = `@${match[1].replace(/^@/, '')}`;
        }
      }
      const botToken = config.bot.token || process.env.TELEGRAM_BOT_TOKEN;
      if (!Number.isFinite(telegramId) || !channelId || !botToken) {
        return res.status(503).json({ error: 'Official channel verification is unavailable. Please try again later.' });
      }

      // Always verify membership with Telegram; never trust client-provided claims.
      const isMember = await verifyChannelMembership(telegramId, channelId, botToken);
      if (!isMember) {
        return res.status(403).json({
          error: 'Join our official channel before claiming this reward.',
          requiresChannelJoin: true,
          channelUrl,
        });
      }

      const today = getResetPeriodKey();
      const rewardGRAM = await getUsdAdminReward('adsgram_checkin_reward_usd',  0.002);
      const claimed = await db.transaction(async (tx) => {
        const [mission] = await tx.insert(dailyMissions).values({
          userId,
          missionType: 'official_channel_checkin',
          completed: true,
          claimedAt: new Date(),
          resetDate: today,
        }).onConflictDoNothing().returning({ id: dailyMissions.id });
        if (!mission) return false;

        await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${rewardGRAM}`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${rewardGRAM}`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${rewardGRAM}`,
          updatedAt: new Date(),
        }).where(eq(users.id, userId));
        await tx.insert(earnings).values({ userId, amount: rewardGRAM.toFixed(8), source: 'mission_official_channel_checkin', description: 'Official Channel Check-in Mission Reward', currency: 'GRAM' });
        await tx.insert(transactions).values({
          userId,
          amount: rewardGRAM.toFixed(8),
          type: 'addition',
          source: 'mission_official_channel_checkin',
          description: 'Official Channel Check-in Mission Reward',
        });
        return true;
      });

      if (!claimed) return res.status(400).json({ error: 'Already checked in today.' });
      return res.json({ success: true, reward: rewardGRAM, rewardGRAM, currency: 'GRAM', message: `You earned ${rewardGRAM.toFixed(4)} GRAM!` });
    } catch (error) {
      console.error('Error claiming official-channel check-in reward:', error);
      return res.status(500).json({ error: 'Failed to claim check-in reward' });
    }
  });

  // POST /api/missions/check-for-updates/claim - Claim check for updates reward
  app.post('/api/missions/check-for-updates/claim', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      const [user] = await db.select({ telegramId: users.telegram_id }).from(users).where(eq(users.id, userId)).limit(1);
      const telegramId = Number(user?.telegramId);
      const channelUrl = config.bot.updateMissionChannelUrl;
      const channelId = config.bot.updateMissionChannelId.trim();
      const botToken = config.bot.token || process.env.TELEGRAM_BOT_TOKEN;
      if (!Number.isFinite(telegramId) || !channelId || !botToken) {
        return res.status(503).json({ error: 'Update channel verification is unavailable. Please try again later.' });
      }
      const isMember = await verifyChannelMembership(telegramId, channelId, botToken);
      if (!isMember) {
        return res.status(403).json({
          error: 'Join the update channel before claiming this reward.',
          requiresChannelJoin: true,
          channelUrl,
        });
      }

      const today = getResetPeriodKey();
      const rewardGRAM = 0.001;

      const claim = await db.transaction(async (tx) => {
        const existing = await tx.query.dailyMissions.findFirst({
          where: and(eq(dailyMissions.userId, userId), eq(dailyMissions.missionType, 'check_for_updates'), eq(dailyMissions.resetDate, today)),
        });
        if (existing?.claimedAt) return false;
        if (existing) {
          const [updated] = await tx.update(dailyMissions).set({ completed: true, claimedAt: new Date() })
            .where(and(eq(dailyMissions.id, existing.id), sql`${dailyMissions.claimedAt} IS NULL`)).returning({ id: dailyMissions.id });
          if (!updated) return false;
        } else {
          const [inserted] = await tx.insert(dailyMissions).values({ userId, missionType: 'check_for_updates', completed: true, claimedAt: new Date(), resetDate: today })
            .onConflictDoNothing().returning({ id: dailyMissions.id });
          if (!inserted) return false;
        }
        const [earning] = await tx.insert(earnings).values({ userId, amount: rewardGRAM.toFixed(8), source: 'mission_check_for_updates', description: 'Check for Updates Mission Reward', currency: 'GRAM' }).returning({ id: earnings.id });
        await tx.insert(transactions).values({ userId, amount: rewardGRAM.toFixed(8), type: 'addition', source: 'mission_check_for_updates', description: 'Check for Updates Mission Reward', metadata: { earningId: earning.id } });
        await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${rewardGRAM}`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${rewardGRAM}`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${rewardGRAM}`,
          updatedAt: new Date(),
        }).where(eq(users.id, userId));
        return true;
      });
      if (!claim) return res.status(400).json({ error: 'Already claimed today' });

      res.json({
        success: true,
        reward: rewardGRAM,
        rewardGRAM,
        currency: 'GRAM',
        message: `You earned ${rewardGRAM.toFixed(4)} GRAM!`,
      });
    } catch (error) {
      console.error('❌ Error claiming check for updates reward:', error);
      res.status(500).json({ error: 'Failed to claim reward' });
    }
  });

  // POST /api/missions/share-referral/claim - Claim share referral reward
  app.post('/api/missions/share-referral/claim', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) return res.status(401).json({ error: 'User not authenticated' });

      const today = getResetPeriodKey();
      const rewardGRAM = 0.001;

      const amount = rewardGRAM.toFixed(8);
      const claimed = await db.transaction(async (tx) => {
        const existing = await tx.query.dailyMissions.findFirst({
          where: and(eq(dailyMissions.userId, userId), eq(dailyMissions.missionType, 'share_referral'), eq(dailyMissions.resetDate, today)),
        });
        if (existing?.claimedAt) return false;
        if (existing) {
          const [updated] = await tx.update(dailyMissions).set({ completed: true, claimedAt: new Date() })
            .where(and(eq(dailyMissions.id, existing.id), sql`${dailyMissions.claimedAt} IS NULL`)).returning({ id: dailyMissions.id });
          if (!updated) return false;
        } else {
          const [inserted] = await tx.insert(dailyMissions).values({ userId, missionType: 'share_referral', completed: true, claimedAt: new Date(), resetDate: today })
            .onConflictDoNothing().returning({ id: dailyMissions.id });
          if (!inserted) return false;
        }
        const [earning] = await tx.insert(earnings).values({ userId, amount, source: 'mission_share_referral', description: 'Share Referral Mission Reward', currency: 'GRAM' }).returning({ id: earnings.id });
        await tx.insert(transactions).values({ userId, amount, type: 'addition', source: 'mission_share_referral', description: 'Share Referral Mission Reward', metadata: { earningId: earning.id } });
        await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${amount}`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${amount}`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${amount}`,
          updatedAt: new Date(),
        }).where(eq(users.id, userId));
        return true;
      });
      if (!claimed) return res.status(400).json({ error: 'Already claimed today' });

      res.json({ success: true, reward: rewardGRAM, rewardGRAM, currency: 'GRAM', message: `You earned ${rewardGRAM.toFixed(4)} GRAM!` });
    } catch (error) {
      console.error('❌ Error claiming share referral reward:', error);
      res.status(500).json({ error: 'Failed to claim reward' });
    }
  });

  // Retired: Name Tag is now a prerequisite for the existing Daily Check-in reward.
  app.post('/api/missions/name-tag/claim', requireAuth, async (_req: any, res: any) => {
    return res.status(410).json({ error: 'Name Tag is now required to claim the Daily Check-in reward.' });
  });

  // POST /api/missions/invite-friend/claim - daily reward for a newly invited active friend
  app.post('/api/missions/invite-friend/claim', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) return res.status(401).json({ error: 'User not authenticated' });
      const today = getResetPeriodKey();
      const periodStart = getPeriodStart();
      const periodEnd = getNextResetTime();
      const reward = 0.02;
      const result = await db.transaction(async (tx) => {
        const [activeTodayReferral] = await tx
          .select({ id: referrals.id })
          .from(referrals)
          .innerJoin(users, eq(users.id, referrals.refereeId))
          .where(and(
            eq(referrals.referrerId, userId),
            inArray(referrals.status, ['completed', 'active']),
            eq(users.banned, false),
            gte(referrals.createdAt, periodStart),
            lt(referrals.createdAt, periodEnd),
          ))
          .limit(1);
        if (!activeTodayReferral) return { eligible: false, already: false };
        const [claimed] = await tx.insert(dailyMissions).values({
          userId,
          missionType: 'invite_friend',
          completed: true,
          claimedAt: new Date(),
          resetDate: today,
        }).onConflictDoNothing().returning({ id: dailyMissions.id });
        if (!claimed) return { eligible: true, already: true };
        await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${reward}`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${reward}`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${reward}`,
          updatedAt: new Date(),
        }).where(eq(users.id, userId));
        const description = 'Daily Quest: Invite 1 friend';
        await tx.insert(earnings).values({ userId, amount: reward.toFixed(8), source: 'mission_invite_friend', description, currency: 'GRAM' });
        await tx.insert(transactions).values({ userId, amount: reward.toFixed(8), type: 'addition', source: 'mission_invite_friend', description });
        return { eligible: true, already: false };
      });
      if (result.already) return res.status(400).json({ error: 'Already claimed today' });
      if (!result.eligible) return res.status(400).json({ error: 'Invite a friend today and wait until they become active before claiming.' });
      return res.json({ success: true, reward, rewardGRAM: reward, currency: 'GRAM', message: `You earned ${reward.toFixed(4)} GRAM!` });
    } catch (error) {
      console.error('Invite-friend daily quest claim error:', error);
      return res.status(500).json({ error: 'Failed to claim invite reward' });
    }
  });

  // POST /api/missions/referral-bio/claim - verify the current Telegram bio, then pay once per reset period
  app.post('/api/missions/referral-bio/claim', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) return res.status(401).json({ error: 'User not authenticated' });
      const today = getResetPeriodKey();
      const [profile] = await db.select({ telegramId: users.telegram_id, referralCode: users.referralCode })
        .from(users).where(eq(users.id, userId)).limit(1);
      if (!profile?.telegramId || !profile.referralCode) {
        return res.status(503).json({ error: 'Your Telegram referral profile is not ready yet. Please try again shortly.' });
      }
      const botUsername = (await getCachedBotUsername()).replace(/^@/, '');
      if (!botUsername) return res.status(503).json({ error: 'The invite link is temporarily unavailable. Please try again.' });
      const referralLink = `https://t.me/${botUsername}/MyWAdz?startapp=${encodeURIComponent(profile.referralCode)}`;
      let liveProfile: LiveTelegramPrivateProfile;
      try {
        liveProfile = await getLiveTelegramPrivateProfile(profile.telegramId);
      } catch (error) {
        console.warn('Live Telegram bio check failed:', error);
        return res.status(503).json({ error: 'Telegram could not return your live bio. Open the SwagBux bot chat once, then tap Check again.' });
      }
      const bio = String(liveProfile.bio || '');
      const expectedLink = `t.me/${botUsername}/MyWAdz?startapp=${encodeURIComponent(profile.referralCode)}`.toLocaleLowerCase();
      const bioCandidates = [bio];
      try { bioCandidates.push(decodeURIComponent(bio)); } catch { /* Telegram may return literal percent escapes */ }
      const hasReferralLink = bioCandidates.some((candidate) => candidate.toLocaleLowerCase().includes(expectedLink));
      if (!hasReferralLink) {
        return res.status(403).json({
          error: 'Your referral link is not in your Telegram bio yet.',
          requiresReferralBio: true,
          referralLink,
        });
      }

      const reward = 0.001;
      const claimed = await db.transaction(async (tx) => {
        const existing = await tx.query.dailyMissions.findFirst({
          where: and(eq(dailyMissions.userId, userId), eq(dailyMissions.missionType, 'referral_bio'), eq(dailyMissions.resetDate, today)),
        });
        if (existing?.claimedAt) return false;
        if (existing) {
          const [updated] = await tx.update(dailyMissions).set({ completed: true, claimedAt: new Date() })
            .where(and(eq(dailyMissions.id, existing.id), sql`${dailyMissions.claimedAt} IS NULL`)).returning({ id: dailyMissions.id });
          if (!updated) return false;
        } else {
          const [inserted] = await tx.insert(dailyMissions).values({ userId, missionType: 'referral_bio', completed: true, claimedAt: new Date(), resetDate: today })
            .onConflictDoNothing().returning({ id: dailyMissions.id });
          if (!inserted) return false;
        }
        const amount = reward.toFixed(8);
        const [earning] = await tx.insert(earnings).values({ userId, amount, source: 'mission_referral_bio', description: 'Telegram bio referral link mission', currency: 'GRAM' }).returning({ id: earnings.id });
        await tx.insert(transactions).values({ userId, amount, type: 'addition', source: 'mission_referral_bio', description: 'Telegram bio referral link mission', metadata: { earningId: earning.id } });
        await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${amount}`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${amount}`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${amount}`,
          updatedAt: new Date(),
        }).where(eq(users.id, userId));
        return true;
      });
      if (!claimed) return res.status(400).json({ error: 'Your link-in-bio reward is already claimed today.' });
      return res.json({ success: true, reward, rewardGRAM: reward, currency: 'GRAM', message: `You earned ${reward.toFixed(4)} GRAM!` });
    } catch (error) { console.error('Referral bio claim error:', error); return res.status(500).json({ error: 'Failed to claim reward' }); }
  });

  // POST /api/missions/ads-goal/claim - Claim ads goal reward (10, 30, or 50 ads)
  app.post('/api/missions/ads-goal/claim', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      const { goalType } = req.body; // 'ads_10', 'ads_30', or 'ads_50'

      if (!userId) return res.status(401).json({ error: 'User not authenticated' });
      if (!['ads_10', 'ads_30', 'ads_50'].includes(goalType)) {
        return res.status(400).json({ error: 'Invalid goal type' });
      }

      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ error: 'User not found' });

      const today = getResetPeriodKey();
      const adsWatched = user.adsWatchedToday || 0;
      const requiredAds = goalType === 'ads_10' ? 10 : goalType === 'ads_30' ? 30 : 50;
      const configuredReward = await getUsdAdminReward(`ads${requiredAds}_reward_usd`, goalType === 'ads_30' ? 0 : 0.001);
      const rewardGRAM = goalType === 'ads_50' ? 0 : configuredReward;

      if (adsWatched < requiredAds) {
        return res.status(400).json({ error: `You need to watch ${requiredAds} ads first. Currently: ${adsWatched}` });
      }

      // Check if already claimed
      const existingMission = await db.query.dailyMissions.findFirst({
        where: and(
          eq(dailyMissions.userId, userId),
          eq(dailyMissions.missionType, goalType),
          eq(dailyMissions.resetDate, today)
        ),
      });

      if (existingMission?.claimedAt) {
        return res.status(400).json({ error: 'Already claimed today' });
      }

      // Create or update mission record
      if (existingMission) {
        await db.update(dailyMissions).set({
          completed: true,
          claimedAt: new Date(),
        }).where(eq(dailyMissions.id, existingMission.id));
      } else {
        await db.insert(dailyMissions).values({
          userId,
          missionType: goalType,
          completed: true,
          claimedAt: new Date(),
          resetDate: today,
        });
      }

      await storage.addEarning({ userId, amount: rewardGRAM.toFixed(8), source: `mission_${goalType}`, description: `Ads Goal (${requiredAds} ads) Mission Reward` });

      res.json({ success: true, reward: rewardGRAM, rewardGRAM, currency: 'GRAM', message: `You earned ${rewardGRAM.toFixed(4)} GRAM!` });
    } catch (error) {
      console.error('❌ Error claiming ads goal reward:', error);
      res.status(500).json({ error: 'Failed to claim reward' });
    }
  });

  // POST /api/share/prepare-message - Prepare a share message for Telegram WebApp shareMessage()
  // Uses Bot API 8.0 savePreparedInlineMessage for native Telegram share dialog
  app.post('/api/share/prepare-message', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      if (!user.telegram_id) {
        return res.status(400).json({ error: 'Telegram ID not found' });
      }

      if (!user.referralCode) {
        return res.status(400).json({ error: 'Referral code not found' });
      }

      const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
      if (!TELEGRAM_BOT_TOKEN) {
        return res.status(500).json({ error: 'Bot not configured' });
      }

      const { getBotUsername: getBotUsernameForMission } = await import('./telegram');
      const botUsername = await getBotUsernameForMission();
      const referralLink = `https://t.me/${botUsername}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}`;

      const appUrl = process.env.RENDER_EXTERNAL_URL ||
                    (process.env.REPL_SLUG ? `https://${process.env.REPL_SLUG}.replit.app` : null) ||
                    (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : null) ||
                    'https://vuuug.onrender.com';

      const shareImageUrl = `${appUrl}/images/swagbux-invite-banner.png?v=swagbux-v1`;
      const shareCaption = '🚀 <b>SwagBux - Earn GRAM right in Telegram!</b>\n\n✅ Earn <b>GRAM</b> by completing simple tasks &amp; watching ads!\n\n👇🏻 <b>Tap the button and start earning!</b>';
      const shareCaptionPlain = '🚀 SwagBux - Earn GRAM right in Telegram!\n\n✅ Earn GRAM by completing simple tasks & watching ads!\n\n👇🏻 Tap the button and start earning!';
      const webAppUrl = referralLink;

      console.log(`📤 Preparing share message for user ${userId}`);
      console.log(`   Image URL: ${shareImageUrl}`);
      console.log(`   WebApp URL: ${webAppUrl}`);
      console.log(`   Referral Link: ${referralLink}`);

      // Use savePreparedInlineMessage (Bot API 8.0+) to prepare the message
      // This creates a prepared message that can be shared via WebApp.shareMessage()
      // Use regular URL button to trigger /start command for reliable referral tracking
      const inlineResult = {
        type: 'photo',
        id: `share_${user.referralCode}_${Date.now()}`,
        photo_url: shareImageUrl,
        thumbnail_url: shareImageUrl,
        title: 'SwagBux - Earn GRAM in Telegram',
        description: shareCaption,
        caption: shareCaption,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '💸 Start earning',
                url: referralLink
              }
            ]
          ]
        }
      };

      try {
        const prepareResponse = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/savePreparedInlineMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: parseInt(user.telegram_id),
            result: inlineResult,
            allow_user_chats: true,
            allow_bot_chats: true,
            allow_group_chats: true,
            allow_channel_chats: true
          })
        });

        const prepareResult = await prepareResponse.json() as {
          ok?: boolean;
          result?: { id: string };
          description?: string;
          error_code?: number;
        };

        if (prepareResult.ok && prepareResult.result?.id) {
          console.log(`✅ Prepared share message with ID: ${prepareResult.result.id}`);
          return res.json({
            success: true,
            messageId: prepareResult.result.id,
            referralLink
          });
        } else {
          console.error('❌ Failed to prepare share message:', prepareResult.description);
          // Return a fallback with just the referral link for URL-based sharing
          return res.json({
            success: false,
            error: prepareResult.description || 'Failed to prepare message',
            referralLink,
            fallbackUrl: `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(shareCaptionPlain)}`
          });
        }
      } catch (telegramError: any) {
        console.error('❌ Telegram API error:', telegramError);
        return res.json({
          success: false,
          error: telegramError.message || 'Telegram API error',
          referralLink,
          fallbackUrl: `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(shareCaptionPlain)}`
        });
      }

    } catch (error: any) {
      console.error('❌ Error preparing share message:', error);
      res.status(500).json({ error: 'Failed to prepare share message' });
    }
  });

  // POST /api/share/invite - Legacy endpoint (kept for backward compatibility)
  app.post('/api/share/invite', requireAuth, async (req: any, res) => {
    try {
      const userId = req.user?.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      if (!user.referralCode) {
        return res.status(400).json({ error: 'Referral code not found' });
      }

      const { getBotUsername: getBotUsernameForReferral } = await import('./telegram');
      const botUsername = await getBotUsernameForReferral();
      const referralLink = `https://t.me/${botUsername}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}`;

      // Return just the referral link for the new share flow
      return res.json({
        success: true,
        message: 'Share link ready',
        referralLink
      });

    } catch (error) {
      console.error('❌ Error sending invite:', error);
      res.status(500).json({ error: 'Failed to send invite' });
    }
  });

  // ============ COUNTRY BLOCKING API ============

  // GET /api/check-country - Check if user's country is blocked (for frontend blocking)
  app.get('/api/check-country', async (req: any, res) => {
    try {
      const { getClientIP, getCountryFromIP, getBlockedCountries, isVPNOrProxy } = await import('./countryBlocking');

      // Prevent caching so blocks take effect immediately
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      const botToken = process.env.TELEGRAM_BOT_TOKEN;

      // Check if user is admin - admins are never blocked
      // SECURITY: Verify Telegram initData signature before trusting admin status
      const telegramData = req.headers['x-telegram-data'] || req.query.tgData;
      if (telegramData && botToken) {
        try {
          const { verifyTelegramWebAppData } = await import('./auth');
          const { isValid, user: verifiedUser } = verifyTelegramWebAppData(telegramData, botToken);

          if (isValid && verifiedUser && isAdmin(verifiedUser.id.toString())) {
            console.log(`✅ Admin user verified (${verifiedUser.id}), bypassing country check`);
            return res.json({ blocked: false, country: null, isAdmin: true });
          }
        } catch (e) {
          console.log('⚠️ Admin verification failed, continuing with country check');
        }
      }

      const clientIP = getClientIP(req);
      const result = await getCountryFromIP(clientIP);

      if (!result.countryCode) {
        return res.json({ blocked: false, country: null });
      }

      const blockedCodes = await getBlockedCountries();
      const countryIsBlocked = blockedCodes.includes(result.countryCode.toUpperCase());

      // VPN BYPASS LOGIC: If user is from blocked country BUT using VPN/proxy/hosting, ALLOW access
      const usingVPN = isVPNOrProxy(result);
      const vpnBypass = countryIsBlocked && usingVPN;

      // Final blocked status: blocked only if country is blocked AND NOT using VPN
      const finalBlocked = countryIsBlocked && !usingVPN;

      if (vpnBypass) {
        console.log(`🔐 VPN bypass granted for ${result.countryCode} (IP: ${clientIP}, VPN: ${result.isVPN}, Hosting: ${result.isHosting})`);
      }

      res.json({
        blocked: finalBlocked,
        country: result.countryCode,
        countryName: result.countryName,
        isVPN: result.isVPN,
        isProxy: result.isProxy,
        isHosting: result.isHosting,
        vpnBypass
      });
    } catch (error) {
      console.error('❌ Error checking country:', error);
      res.json({ blocked: false, country: null });
    }
  });

  // GET /api/user-info - Get user's IP and detected country (for admin panel display)
  app.get('/api/user-info', async (req: any, res) => {
    try {
      const { getClientIP, getAllCountries, getCountryFromIP } = await import('./countryBlocking');

      const clientIP = getClientIP(req);
      const result = await getCountryFromIP(clientIP);

      let countryName = result.countryName || 'Unknown';
      let countryCode = result.countryCode || 'XX';

      // If we only got country code but no name, try to find it in our list
      if (countryCode !== 'XX' && countryName === 'Unknown') {
        const allCountries = getAllCountries();
        const found = allCountries.find(c => c.code === countryCode);
        if (found) {
          countryName = found.name;
        }
      }

      res.json({
        ip: clientIP || 'Unknown',
        country: countryName,
        countryCode: countryCode
      });
    } catch (error) {
      console.error('❌ Error fetching user info:', error);
      res.status(500).json({
        ip: 'Unknown',
        country: 'Unknown',
        countryCode: 'XX'
      });
    }
  });

  // GET /api/countries - Get all countries (public)
  app.get('/api/countries', async (req: any, res) => {
    try {
      const { getAllCountries } = await import('./countryBlocking');
      const allCountries = getAllCountries();
      res.json({ success: true, countries: allCountries });
    } catch (error) {
      console.error('❌ Error fetching countries:', error);
      res.status(500).json({ error: 'Failed to fetch countries' });
    }
  });

  // GET /api/blocked - Get list of blocked country codes (public)
  app.get('/api/blocked', async (req: any, res) => {
    try {
      const { getBlockedCountries } = await import('./countryBlocking');
      const blockedCodes = await getBlockedCountries();
      res.json({ success: true, blocked: blockedCodes });
    } catch (error) {
      console.error('❌ Error fetching blocked countries:', error);
      res.status(500).json({ error: 'Failed to fetch blocked countries' });
    }
  });

  // POST /api/block-country - Block a country (requires admin)
  app.post('/api/block-country', authenticateAdmin, async (req: any, res) => {
    try {
      const { country_code } = req.body;

      if (!country_code || typeof country_code !== 'string' || country_code.length !== 2) {
        return res.status(400).json({ success: false, error: 'Invalid country code' });
      }

      const { blockCountry } = await import('./countryBlocking');
      const success = await blockCountry(country_code);

      if (success) {
        console.log(`🚫 Country blocked: ${country_code}`);

        // Broadcast to all clients so they recheck their country status immediately
        broadcastToAll({
          type: 'country_blocked',
          countryCode: country_code.toUpperCase(),
          message: `Country ${country_code} has been blocked`
        });

        res.json({ success: true, message: `Country ${country_code} blocked` });
      } else {
        res.status(500).json({ success: false, error: 'Failed to block country' });
      }
    } catch (error) {
      console.error('❌ Error blocking country:', error);
      res.status(500).json({ success: false, error: 'Failed to block country' });
    }
  });

  // POST /api/unblock-country - Unblock a country (requires admin)
  app.post('/api/unblock-country', authenticateAdmin, async (req: any, res) => {
    try {
      const { country_code } = req.body;

      if (!country_code || typeof country_code !== 'string' || country_code.length !== 2) {
        return res.status(400).json({ success: false, error: 'Invalid country code' });
      }

      const { unblockCountry } = await import('./countryBlocking');
      const success = await unblockCountry(country_code);

      if (success) {
        console.log(`✅ Country unblocked: ${country_code}`);

        // Broadcast to all clients so they recheck their country status immediately
        broadcastToAll({
          type: 'country_unblocked',
          countryCode: country_code.toUpperCase(),
          message: `Country ${country_code} has been unblocked`
        });

        res.json({ success: true, message: `Country ${country_code} unblocked` });
      } else {
        res.status(500).json({ success: false, error: 'Failed to unblock country' });
      }
    } catch (error) {
      console.error('❌ Error unblocking country:', error);
      res.status(500).json({ success: false, error: 'Failed to unblock country' });
    }
  });

  // GET /api/admin/countries - Get all countries with block status
  app.get('/api/admin/countries', authenticateAdmin, async (req: any, res) => {
    try {
      const { getAllCountries, getBlockedCountries } = await import('./countryBlocking');

      const allCountries = getAllCountries();
      const blockedCodes = await getBlockedCountries();
      const blockedSet = new Set(blockedCodes);

      const countriesWithStatus = allCountries.map(country => ({
        ...country,
        blocked: blockedSet.has(country.code)
      }));

      res.json({ success: true, countries: countriesWithStatus });
    } catch (error) {
      console.error('❌ Error fetching countries:', error);
      res.status(500).json({ error: 'Failed to fetch countries' });
    }
  });

  // POST /api/admin/block-country - Block a country
  app.post('/api/admin/block-country', authenticateAdmin, async (req: any, res) => {
    try {
      const { country_code } = req.body;

      if (!country_code || typeof country_code !== 'string' || country_code.length !== 2) {
        return res.status(400).json({ error: 'Invalid country code' });
      }

      const { blockCountry } = await import('./countryBlocking');
      const success = await blockCountry(country_code);

      if (success) {
        console.log(`🚫 Country blocked: ${country_code}`);
        res.json({ success: true, message: `Country ${country_code} blocked` });
      } else {
        res.status(500).json({ error: 'Failed to block country' });
      }
    } catch (error) {
      console.error('❌ Error blocking country:', error);
      res.status(500).json({ error: 'Failed to block country' });
    }
  });

  // POST /api/admin/unblock-country - Unblock a country
  app.post('/api/admin/unblock-country', authenticateAdmin, async (req: any, res) => {
    try {
      const { country_code } = req.body;

      if (!country_code || typeof country_code !== 'string' || country_code.length !== 2) {
        return res.status(400).json({ error: 'Invalid country code' });
      }

      const { unblockCountry } = await import('./countryBlocking');
      const success = await unblockCountry(country_code);

      if (success) {
        console.log(`✅ Country unblocked: ${country_code}`);
        res.json({ success: true, message: `Country ${country_code} unblocked` });
      } else {
        res.status(500).json({ error: 'Failed to unblock country' });
      }
    } catch (error) {
      console.error('❌ Error unblocking country:', error);
      res.status(500).json({ error: 'Failed to unblock country' });
    }
  });

  // ─── FEATURE 1: Admin Balance Adjustment ────────────────────────────────────
  app.post('/api/admin/users/:id/adjust-balance', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { action, currency, amount, reason } = req.body;

      if (!['add', 'deduct', 'set'].includes(action)) return res.status(400).json({ error: 'Invalid action. Use add|deduct|set' });
      const c = currency;
      if (!['usd', 'ton'].includes(c)) return res.status(400).json({ error: 'Invalid currency. Use usd|ton' });
      const amt = parseFloat(amount);
      if (isNaN(amt) || amt < 0) return res.status(400).json({ error: 'Invalid amount' });

      const targetUser = await storage.getUser(id);
      if (!targetUser) return res.status(404).json({ error: 'User not found' });

      let fieldKey = c === 'usd' ? 'gramBalance' : 'tonBalance';
      const current = parseFloat((targetUser as any)[fieldKey]?.toString() || '0');

      let newVal: number;
      if (action === 'add') newVal = current + amt;
      else if (action === 'deduct') newVal = Math.max(0, current - amt);
      else newVal = amt;

      const updateData: any = { updatedAt: new Date() };
      updateData[fieldKey] = newVal.toString();
      await db.update(users).set(updateData).where(eq(users.id, id));

      // Legacy Gold/SWAG adjustments targeted the removed legacy balance
      // column; that currency is no longer accepted and is not redirected
      // into GRAM. GRAM/TON adjustments write only their own columns above.

      const txSource = `admin_${action}_${c}`;
      const txType = action === 'deduct' ? 'deduction' : 'addition';
      await db.insert(transactions).values({
        userId: id,
        amount: amt.toString(),
        type: txType,
        source: txSource,
        description: reason ? `Admin adjustment: ${reason}` : `Admin ${action} ${currency.toUpperCase()}`,
      });

      res.json({ success: true, previous: current, newBalance: newVal, currency, action, amount: amt });
    } catch (error) {
      console.error('❌ Error adjusting balance:', error);
      res.status(500).json({ error: 'Failed to adjust balance' });
    }
  });

  // POST /api/admin/repair/backfill-counters
  // Repairs users whose counter columns (ads_watched, total_earned, balance) have
  // drifted from the canonical earnings / user_balances tables.
  // Safe to run multiple times — uses UPDATE … FROM aggregates, never deletes data.
  app.post('/api/admin/repair/backfill-counters', authenticateAdmin, async (req: any, res) => {
    try {
      const { userId } = req.body; // optional — omit to repair ALL users

      const whereClause = userId ? sql`WHERE u.id = ${userId}` : sql``;

      // 1. Sync users.ads_watched from the earnings table (count ad-watch rows)
      const adsResult = await db.execute(sql`
        UPDATE users u
        SET ads_watched = sub.ad_count,
            updated_at  = NOW()
        FROM (
          SELECT user_id,
                 COUNT(*) AS ad_count
          FROM   earnings
          WHERE  source IN ('ad_watch', 'mission_ad', 'adsgram', 'monetag', 'gigapub',
                            'extra_ad', 'bonus_ad', 'daily_bonus')
          GROUP  BY user_id
        ) sub
        WHERE u.id = sub.user_id
          AND (u.ads_watched IS NULL OR u.ads_watched < sub.ad_count)
          ${whereClause}
      `);

      // 2. Sync users.total_earned from the earnings table (sum of all non-withdrawal rows)
      const earnedResult = await db.execute(sql`
        UPDATE users u
        SET total_earned = sub.total,
            updated_at   = NOW()
        FROM (
          SELECT user_id,
                 COALESCE(SUM(amount::numeric), 0) AS total
          FROM   earnings
          WHERE  source <> 'withdrawal'
          GROUP  BY user_id
        ) sub
        WHERE u.id = sub.user_id
          AND (u.total_earned IS NULL
               OR ABS(u.total_earned::numeric - sub.total) > 1)
          ${whereClause}
      `);

      // 3. Sync user_balances.balance from earnings totals (takes the max so we never accidentally reduce a balance)
      const balanceResult = await db.execute(sql`
        UPDATE user_balances ub
        SET balance    = GREATEST(
                           COALESCE(ub.balance::numeric,  0),
                           COALESCE(ue.total_earned::numeric, 0)
                         )::text,
            updated_at = NOW()
        FROM (
          SELECT user_id, COALESCE(SUM(amount::numeric), 0) AS total_earned
          FROM earnings
          WHERE source <> 'withdrawal'
          GROUP BY user_id
        ) ue
        WHERE ub.user_id = ue.user_id
          AND ABS(COALESCE(ub.balance::numeric, 0) - COALESCE(ue.total_earned::numeric, 0)) > 1
          ${whereClause}
      `);

      res.json({
        success: true,
        message: userId
          ? `Counters repaired for user ${userId}`
          : 'Counter backfill complete for all users',
        rowsUpdated: {
          adsWatched: (adsResult as any).rowCount ?? 0,
          totalEarned: (earnedResult as any).rowCount ?? 0,
          balance: (balanceResult as any).rowCount ?? 0,
        },
      });
    } catch (error) {
      console.error('❌ Error in counter backfill:', error);
      res.status(500).json({ error: 'Backfill failed', detail: String(error) });
    }
  });

  // GET audit log for a user (balance transactions)
  app.get('/api/admin/users/:id/balance-log', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const logs = await db.select().from(transactions)
        .where(and(eq(transactions.userId, id), sql`source LIKE 'admin_%'`))
        .orderBy(desc(transactions.createdAt))
        .limit(50);
      res.json({ success: true, logs });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch balance log' });
    }
  });

  // ─── FEATURE 2: Promo Code Toggle / Edit ─────────────────────────────────────
  // ── Delete promo code ────────────────────────────────────────────────────────
  app.delete('/api/admin/promo-codes/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      // Wrap in transaction so partial failure leaves no orphaned rows
      await db.transaction(async (tx) => {
        // Claimed ambassador codes have earning rows referencing the code.
        // Remove those dependents first so deletion also works after a claim.
        await tx.delete(ambassadorEarnings).where(eq(ambassadorEarnings.promoCodeId, id));
        await tx.delete(promoCodeUsage).where(eq(promoCodeUsage.promoCodeId, id));
        await tx.delete(promoCodes).where(eq(promoCodes.id, id));
      });
      res.json({ success: true, message: 'Promo code deleted' });
    } catch (error) {
      console.error('❌ Error deleting promo code:', error);
      res.status(500).json({ error: 'Failed to delete promo code' });
    }
  });

  app.put('/api/admin/promo-codes/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { isActive, rewardAmount, usageLimit, expiresAt } = req.body;

      const updateData: any = { updatedAt: new Date() };
      if (typeof isActive === 'boolean') updateData.isActive = isActive;
      if (rewardAmount !== undefined) {
        const ra = parseFloat(rewardAmount);
        if (!isNaN(ra) && ra >= 0) updateData.rewardAmount = ra.toString();
      }
      if (usageLimit !== undefined) {
        if (usageLimit === null || usageLimit === '' || usageLimit === 0) {
          updateData.usageLimit = null; // unlimited
        } else {
          const ul = parseInt(usageLimit);
          if (!isNaN(ul) && ul > 0) updateData.usageLimit = ul;
        }
      }
      if (expiresAt !== undefined) {
        updateData.expiresAt = expiresAt ? new Date(expiresAt) : null;
      }

      if (Object.keys(updateData).length <= 1) return res.status(400).json({ error: 'Nothing to update' });

      await db.update(promoCodes).set(updateData).where(eq(promoCodes.id, id));
      const [updated] = await db.select().from(promoCodes).where(eq(promoCodes.id, id));
      res.json({ success: true, promoCode: updated });
    } catch (error) {
      console.error('❌ Error updating promo code:', error);
      res.status(500).json({ error: 'Failed to update promo code' });
    }
  });

  // Legacy daily missions removed

  // ─── FEATURE 4: Task Edit ─────────────────────────────────────────────────────
  app.put('/api/admin/tasks/:id/edit', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { title, description, totalClicksRequired, costPerClick, status } = req.body;

      const updateData: any = { updatedAt: new Date() };
      if (title !== undefined) updateData.title = title;
      if (description !== undefined) updateData.description = description;
      if (totalClicksRequired !== undefined) {
        const n = parseInt(totalClicksRequired);
        if (!isNaN(n) && n > 0) updateData.totalClicksRequired = n;
      }
      if (costPerClick !== undefined) {
        const c = parseFloat(costPerClick);
        if (!isNaN(c) && c > 0) updateData.costPerClick = c.toString();
      }
      if (status !== undefined && ['under_review', 'running', 'paused', 'completed', 'rejected'].includes(status)) {
        updateData.status = status;
      }

      await db.update(advertiserTasks).set(updateData).where(eq(advertiserTasks.id, id));
      res.json({ success: true });
    } catch (error) {
      console.error('❌ Error editing task:', error);
      res.status(500).json({ error: 'Failed to edit task' });
    }
  });

  // ─── FEATURE 6: Advanced User Search (update existing route) — see below ──────
  // (Existing GET /api/admin/users route updated via in-place edit)

  // ─── FEATURE 7: Withdrawal Analytics ─────────────────────────────────────────
  app.get('/api/admin/users/:id/analytics', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const user = await storage.getUser(id);
      if (!user) return res.status(404).json({ error: 'User not found' });

      // Count friends
      const allReferrals = await db.query.referrals.findMany({ where: eq(referrals.referrerId, id) });
      const activeReferralsCount = await storage.getValidReferralCount(id);

      // Completed tasks (advertiser task clicks) + Gold earned from them
      const taskStats = await db
        .select({
          count: sql<number>`count(*)`,
          totalReward: sql<string>`COALESCE(SUM(${taskClicks.rewardAmount}), 0)`,
        })
        .from(taskClicks)
        .where(eq(taskClicks.publisherId, id));

      // Total withdrawn (only successful/paid/approved withdrawals count)
      const withdrawnStats = await db
        .select({ total: sql<string>`COALESCE(SUM(${withdrawals.amount}), 0)` })
        .from(withdrawals)
        .where(and(
          eq(withdrawals.userId, id),
          sql`${withdrawals.status} IN ('completed', 'success', 'paid', 'Approved')`,
          sql`UPPER(COALESCE(${withdrawals.payoutCurrency}, ${withdrawals.method}, '')) = 'GRAM'`
        ));

      // Gold earned from watched ads
      const adsEarnedStats = await db
        .select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), 0)` })
        .from(earnings)
        .where(and(
          eq(earnings.userId, id),
          eq(earnings.currency, 'GRAM'),
          sql`${earnings.source} IN ('ad_watch', 'mission_ad')`
        ));

      // All displayed earnings come only from the explicitly GRAM-denominated ledger.
      const [usdEarningsStats, referralIncomeStats, taskUsdStats, promoUsdStats] = await Promise.all([
        db.select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), 0)` }).from(earnings).where(and(eq(earnings.userId, id), eq(earnings.currency, 'GRAM'), sql`CAST(${earnings.amount} AS NUMERIC) > 0`)),
        db.select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), 0)` }).from(earnings).where(and(eq(earnings.userId, id), eq(earnings.currency, 'GRAM'), inArray(earnings.source, ['referral', 'referral_commission']))),
        db.select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), 0)` }).from(earnings).where(and(eq(earnings.userId, id), eq(earnings.currency, 'GRAM'), inArray(earnings.source, ['task_completion', 'daily_task_completion', 'task_share', 'task_channel', 'task_community', 'gigapub_short_link', 'starter_task', 'mission_check_for_updates', 'mission_daily_checkin', 'mission_name_tag', 'mission_referral_bio']))),
        db.select({ total: sql<string>`COALESCE(SUM(${earnings.amount}), 0)` }).from(earnings).where(and(eq(earnings.userId, id), eq(earnings.currency, 'GRAM'), eq(earnings.source, 'promo_code'))),
      ]);
      const referralIncomeStatsValue = referralIncomeStats[0]?.total || '0';

      // Promo codes claimed + GRAM earned from promo codes
      const promoClaimStats = await db
        .select({ count: sql<number>`count(*)` })
        .from(promoCodeUsage)
        .where(eq(promoCodeUsage.userId, id));

      // Recent transactions
      const recentTx = await db.select().from(transactions)
        .where(eq(transactions.userId, id))
        .orderBy(desc(transactions.createdAt))
        .limit(5);

      const ageMs = user.createdAt ? Date.now() - new Date(user.createdAt).getTime() : 0;
      const ageDays = Math.floor(ageMs / 86400000);

      res.json({
        success: true,
        analytics: {
          uid: user.referralCode || user.personalCode,
          joinDate: user.createdAt,
          ageDays,
          totalFriends: allReferrals.length,
          activeFriends: activeReferralsCount,
          referralCount: allReferrals.length,
          referralIncome: referralIncomeStatsValue,
          adsWatched: user.adsWatched || 0,
          adsWatchedToday: user.adsWatchedToday || 0,
          tasksCompleted: taskStats[0]?.count || 0,
          usdFromTasks: taskUsdStats[0]?.total || '0',
          usdFromAds: adsEarnedStats[0]?.total || '0',
          totalWithdrawn: withdrawnStats[0]?.total || '0',
          promoCodesClaimed: promoClaimStats[0]?.count || 0,
          usdFromPromoCodes: promoUsdStats[0]?.total || '0',
          totalEarned: usdEarningsStats[0]?.total || '0',
          gramBalance: user.gramBalance?.toString() || '0',
          recentTransactions: recentTx,
          banned: user.banned || false,
        }
      });
    } catch (error) {
      console.error('❌ Error fetching user analytics:', error);
      res.status(500).json({ error: 'Failed to fetch analytics' });
    }
  });

  // Complete deposit history for a user (TON deposits)
  app.get('/api/admin/user-deposits/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { tonDeposits } = await import('../shared/schema');
      const deposits = await db
        .select()
        .from(tonDeposits)
        .where(eq(tonDeposits.userId, id))
        .orderBy(desc(tonDeposits.createdAt));
      res.json({ success: true, deposits });
    } catch (error) {
      console.error('❌ Error fetching user deposit history:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch deposit history' });
    }
  });

  // Complete ban history for a single user (used by the "Bans" tab on their
  // profile). This endpoint was previously missing entirely — the frontend
  // called it, always got a 404, and silently showed "No ban history" even
  // for users with real ban records.
  app.get('/api/admin/user-ban-history/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const logs = await db
        .select()
        .from(banLogs)
        .where(eq(banLogs.bannedUserId, id))
        .orderBy(desc(banLogs.createdAt));
      res.json({ success: true, banLogs: logs });
    } catch (error) {
      console.error('❌ Error fetching user ban history:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch ban history' });
    }
  });

  // Complete task creation history for a user (tasks they created as an advertiser)
  app.get('/api/admin/user-created-tasks/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const createdTasks = await db
        .select()
        .from(advertiserTasks)
        .where(eq(advertiserTasks.advertiserId, id))
        .orderBy(desc(advertiserTasks.createdAt));
      res.json({ success: true, tasks: createdTasks });
    } catch (error) {
      console.error('❌ Error fetching user task creation history:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch task creation history' });
    }
  });

  // Complete referral list for a user
  app.get('/api/admin/user-referrals/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const refereeUser = alias(users, 'refereeUser');

      const [userReferrals, commissionStats] = await Promise.all([
        db
          .select({
            id: referrals.id,
            refereeId: referrals.refereeId,
            refereeCode: refereeUser.referralCode,
            refereeName: refereeUser.firstName,
            status: referrals.status,
            adsgramAdsWatched: sql<number>`(
              SELECT COUNT(*)::int
              FROM earnings AS referral_ads
              WHERE referral_ads.user_id = ${refereeUser.id}
                AND referral_ads.source = 'ad_watch'
                AND referral_ads.description = ${ADSGRAM_AD_EARNING_DESCRIPTION}
            )`,
            banned: refereeUser.banned,
            createdAt: referrals.createdAt,
          })
          .from(referrals)
          .leftJoin(refereeUser, eq(referrals.refereeId, refereeUser.id))
          .where(eq(referrals.referrerId, id))
          .orderBy(desc(referrals.createdAt)),

        db
          .select({
            totalIncome: sql<string>`COALESCE(SUM(${earnings.amount}), 0)`,
            totalTransactions: sql<number>`COUNT(*)`,
          })
          .from(earnings)
          .where(and(eq(earnings.userId, id), eq(earnings.currency, 'GRAM'), inArray(earnings.source, ['referral', 'referral_commission']))),
      ]);

      const totalReferralIncome = commissionStats[0]?.totalIncome || '0';
      const totalTransactions = commissionStats[0]?.totalTransactions || 0;
      const referralsWithCurrentStatus = userReferrals.map((referral: any) => ({
        ...referral,
        status: (referral.status === 'completed' || referral.status === 'active')
          && referral.banned !== true
          ? 'active'
          : 'pending',
      }));
      const activeCount = referralsWithCurrentStatus.filter((referral: any) => referral.status === 'active').length;

      res.json({
        success: true,
        referrals: referralsWithCurrentStatus,
        summary: {
          totalIncome: totalReferralIncome,
          totalTransactions,
          totalReferrals: userReferrals.length,
          activeReferrals: activeCount,
        },
      });
    } catch (error) {
      console.error('❌ Error fetching user referrals:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch referrals' });
    }
  });

  // Complete Gold earning ledger for the selected user (admin-only).
  app.get('/api/admin/user-earnings/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const targetUser = await storage.getUser(id);
      if (!targetUser) return res.status(404).json({ success: false, message: 'User not found' });
      const limit = Math.min(1000, Math.max(1, parseInt(String(req.query.limit || '1000'), 10) || 1000));
      const userEarnings = (await storage.getUserEarnings(id, limit)).filter((earning: any) => String(earning.currency || '').toUpperCase() === 'GRAM');
      res.json({ success: true, earnings: userEarnings, total: userEarnings.length });
    } catch (error) {
      console.error('❌ Error fetching admin user earning history:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch user earning history' });
    }
  });

  // Completed tasks for a user (tasks they clicked/did as a publisher)
  app.get('/api/admin/user-tasks/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const completedTasks = await db
        .select({
          id: taskClicks.id,
          title: advertiserTasks.title,
          taskType: advertiserTasks.taskType,
          completedAt: taskClicks.clickedAt,
          reward: taskClicks.rewardAmount,
        })
        .from(taskClicks)
        .leftJoin(advertiserTasks, eq(taskClicks.taskId, advertiserTasks.id))
        .where(eq(taskClicks.publisherId, id))
        .orderBy(desc(taskClicks.clickedAt))
        .limit(200);
      res.json({ success: true, tasks: completedTasks });
    } catch (error) {
      console.error('❌ Error fetching user completed tasks:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch completed tasks' });
    }
  });

  // Ad-watching stats for a user (admin) — the frontend's Ads tab was calling
  // this endpoint, but it never existed on the backend, so the tab always
  // fell back to partial data from the users-list row.
  app.get('/api/admin/user-ads/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const targetUser = await storage.getUser(id);
      if (!targetUser) return res.status(404).json({ success: false, message: 'User not found' });

      // Ads watched since the user's last completed withdrawal (mirrors the
      // same calculation used for withdrawal eligibility).
      const lastWithdrawal = await db
        .select({ createdAt: withdrawals.createdAt })
        .from(withdrawals)
        .where(and(
          eq(withdrawals.userId, id),
          sql`LOWER(CAST(${withdrawals.status} AS TEXT)) IN ('completed', 'approved')`
        ))
        .orderBy(desc(withdrawals.createdAt))
        .limit(1);

      let adsWatchedSinceLastWithdrawal: number;
      if (lastWithdrawal.length === 0) {
        adsWatchedSinceLastWithdrawal = (targetUser as any).adsWatched || 0;
      } else {
        const adsCountResult = await db
          .select({ count: sql<number>`count(*)` })
          .from(earnings)
          .where(and(
            eq(earnings.userId, id),
            eq(earnings.source, 'ad_watch'),
            gte(earnings.createdAt, lastWithdrawal[0].createdAt as Date)
          ));
        adsWatchedSinceLastWithdrawal = Number(adsCountResult[0]?.count || 0);
      }

      res.json({
        success: true,
        ads: {
          adsWatched: (targetUser as any).adsWatched || 0,
          adsWatchedToday: (targetUser as any).adsWatchedToday || 0,
          dailyAdsWatched: (targetUser as any).dailyAdsWatched || 0,
          monetagAdsWatchedToday: (targetUser as any).monetagAdsWatchedToday || 0,
          gigapubAdsWatchedToday: (targetUser as any).gigapubAdsWatchedToday || 0,
          usladsAdsWatchedToday: (targetUser as any).usladsAdsWatchedToday || 0,
          adsWatchedSinceLastWithdrawal,
          lastAdWatch: (targetUser as any).lastAdWatch || null,
        },
      });
    } catch (error) {
      console.error('❌ Error fetching user ad stats:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch ad stats' });
    }
  });

  // Ambassador info for a user (admin)
  app.get('/api/admin/user-ambassador/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const [ambassador] = await db
        .select({
          id: ambassadors.id,
          promoCodeName: ambassadors.promoCodeName,
          promoPrefix: ambassadors.promoPrefix,
          totalClaims: ambassadors.totalClaims,
          totalEarningsUsd: ambassadors.totalEarningsUsd,
          status: ambassadors.status,
          channelVerified: ambassadors.channelVerified,
          createdAt: ambassadors.createdAt,
          channelTitle: ambassadorApplications.channelTitle,
          channelUsername: ambassadorApplications.channelUsername,
          subscriberCount: ambassadorApplications.subscriberCount,
        })
        .from(ambassadors)
        .leftJoin(ambassadorApplications, eq(ambassadors.applicationId, ambassadorApplications.id))
        .where(eq(ambassadors.userId, id))
        .limit(1);
      res.json({ success: true, ambassador: ambassador || null });
    } catch (error) {
      console.error('❌ Error fetching user ambassador info:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch ambassador info' });
    }
  });

  // Swap/conversion history for a user
  // Prizes settings may be stored either as JSON (e.g. '["$20","$10"]') or as
  // plain newline-separated text (e.g. "🤴🏻 $20\n💎 $10\n..."). Parse safely.
  app.get('/api/referrals/my-referrals', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.session?.user?.user?.id || req.user?.user?.id;
      if (!userId) return res.json({ referrals: [], total: 0, page: 1, pageSize: 10, totalPages: 0 });

      const referrer = await storage.getUser(userId);
      if (!referrer?.referralCode) return res.json({ referrals: [], total: 0, page: 1, pageSize: 10, totalPages: 0 });

      // The Friends page shows the complete referral list in local status tabs.
      // Keep a generous cap so older referrals are not silently omitted.
      const pageSize = 5000;
      const requestedPage = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const [{ count }] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(users)
        .where(eq(users.referredBy, referrer.referralCode));
      const total = Number(count || 0);
      const totalPages = Math.ceil(total / pageSize);
      const page = totalPages > 0 ? Math.min(requestedPage, totalPages) : 1;

      const myReferrals = await db
        .select({
          id: users.id,
          referralStatus: referrals.status,
          banned: users.banned,
          referralCreatedAt: referrals.createdAt,
          userCreatedAt: users.createdAt,
          username: users.username,
          firstName: users.firstName,
          lastName: users.lastName,
          profileImageUrl: users.profileImageUrl,
        })
        .from(users)
        .leftJoin(referrals, and(eq(referrals.refereeId, users.id), eq(referrals.referrerId, userId)))
        .where(eq(users.referredBy, referrer.referralCode))
        .orderBy(desc(users.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      const referralUserIds = myReferrals.map(referral => referral.id);
      const adCountRows = referralUserIds.length > 0
        ? await db
            .select({
              userId: earnings.userId,
              totalAdsWatched: sql<number>`COUNT(*)::int`,
              adsgramAdsWatched: sql<number>`COUNT(*) FILTER (WHERE ${earnings.description} = ${ADSGRAM_AD_EARNING_DESCRIPTION})::int`,
            })
            .from(earnings)
            .where(and(
              inArray(earnings.userId, referralUserIds),
              eq(earnings.source, 'ad_watch'),
            ))
            .groupBy(earnings.userId)
        : [];
      const adCountsByUser = new Map(adCountRows.map(row => [row.userId, {
        totalAdsWatched: Number(row.totalAdsWatched || 0),
        adsgramAdsWatched: Number(row.adsgramAdsWatched || 0),
      }]));

      const result = myReferrals.map(r => ({
        id: r.id,
        username: r.username || null,
        displayName: r.firstName
          ? `${r.firstName}${r.lastName ? ' ' + r.lastName : ''}`.trim()
          : (r.username || 'Unknown'),
        avatarUrl: r.profileImageUrl || null,
        totalAdsWatched: adCountsByUser.get(r.id)?.totalAdsWatched || 0,
        adsgramAdsWatched: adCountsByUser.get(r.id)?.adsgramAdsWatched || 0,
        status: (r.referralStatus === 'completed' || r.referralStatus === 'active')
          && r.banned !== true
          ? 'active'
          : 'pending',
        createdAt: r.referralCreatedAt || r.userCreatedAt,
      }));

      res.json({ referrals: result, total, page, pageSize, totalPages });
    } catch (error) {
      console.error('❌ Error fetching my referrals:', error);
      res.status(500).json({ referrals: [], total: 0, page: 1, pageSize: 10, totalPages: 0 });
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // AMBASSADOR PROGRAM ROUTES
  // ═══════════════════════════════════════════════════════════════════════════

  // Get current user's ambassador status
  app.get('/api/ambassador/status', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.userId, userId)).limit(1);
      const [application] = await db.select().from(ambassadorApplications)
        .where(eq(ambassadorApplications.userId, userId))
        .orderBy(desc(ambassadorApplications.createdAt)).limit(1);

      res.json({
        isAmbassador: !!ambassador && ambassador.status === 'active',
        ambassador: ambassador || null,
        application: application || null,
      });
    } catch (error) {
      console.error('Error fetching ambassador status:', error);
      res.status(500).json({ message: 'Failed to fetch ambassador status' });
    }
  });

  // Submit ambassador application
  app.post('/api/ambassador/apply', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { channelLink, termsAccepted } = req.body;

      if (!channelLink?.trim()) {
        return res.status(400).json({ success: false, message: 'Channel link is required' });
      }
      if (!termsAccepted) {
        return res.status(400).json({ success: false, message: 'You must accept the Terms & Conditions' });
      }

      // Check for existing active ambassador
      const [existingAmb] = await db.select().from(ambassadors).where(eq(ambassadors.userId, userId)).limit(1);
      if (existingAmb) {
        return res.status(400).json({ success: false, message: 'You are already an ambassador' });
      }

      // Check for existing pending application
      const [existingApp] = await db.select().from(ambassadorApplications)
        .where(and(eq(ambassadorApplications.userId, userId), eq(ambassadorApplications.status, 'pending'))).limit(1);
      if (existingApp) {
        return res.status(400).json({ success: false, message: 'You already have a pending application' });
      }

      // ── Verify bot admin status FIRST (no bypass) ────────────────────────────
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const cleanLink = channelLink.trim()
        .replace('https://t.me/', '').replace('http://t.me/', '')
        .replace('t.me/', '').replace(/^@/, '').split('/')[0];

      if (!botToken) {
        return res.status(503).json({ success: false, message: 'Bot is not configured. Please contact support.' });
      }

      const { checkBotCanPostToChannel, getBotUsername } = await import('./telegram');
      const channelIdentifier = cleanLink.startsWith('-') ? cleanLink : `@${cleanLink}`;
      const permCheck = await checkBotCanPostToChannel(botToken, channelIdentifier);
      const botName = await getBotUsername();

      if (!permCheck.chatId) {
        return res.status(400).json({
          success: false,
          message: `Channel not found. Make sure the username is correct and the channel is public. (tried: ${channelIdentifier})`,
        });
      }
      if (!permCheck.isAdmin) {
        return res.status(400).json({
          success: false,
          message: `@${botName} is not an administrator in this channel. Please:\n1. Open your channel settings\n2. Add @${botName} as administrator\n3. Enable "Post Messages" permission\n4. Then submit your application again.`,
        });
      }
      if (!permCheck.hasPostPermission) {
        return res.status(400).json({
          success: false,
          message: `@${botName} is an admin in your channel but "Post Messages" permission is disabled. Please enable it and try again.`,
        });
      }

      // ── Fetch additional channel metadata ────────────────────────────────────
      let channelTitle: string | null = null;
      let channelUsername: string | null = null;
      let subscriberCount: number | null = null;

      try {
        const chatResp = await fetch(`https://api.telegram.org/bot${botToken}/getChat?chat_id=${channelIdentifier}`);
        if (chatResp.ok) {
          const chatData = await chatResp.json();
          if (chatData.ok && chatData.result) {
            channelTitle = chatData.result.title || null;
            channelUsername = chatData.result.username || null;
          }
        }
        const countResp = await fetch(`https://api.telegram.org/bot${botToken}/getChatMemberCount?chat_id=${channelIdentifier}`);
        if (countResp.ok) {
          const countData = await countResp.json();
          if (countData.ok) subscriberCount = countData.result;
        }
      } catch (_) {}

      // ── Minimum subscriber requirement ───────────────────────────────────────
      if (subscriberCount !== null && subscriberCount < 500) {
        return res.status(400).json({
          success: false,
          message: `Your channel needs at least 500 subscribers to apply. Current count: ${subscriberCount.toLocaleString()}. Please grow your channel and try again.`,
        });
      }

      // ── Duplicate channel protection ─────────────────────────────────────────
      // Reject if this channel username is already linked to another ambassador or pending application
      if (channelUsername) {
        const [existingAppByChannel] = await db
          .select({ id: ambassadorApplications.id, userId: ambassadorApplications.userId })
          .from(ambassadorApplications)
          .where(and(
            eq(ambassadorApplications.channelUsername, channelUsername),
            sql`${ambassadorApplications.status} IN ('pending', 'approved')`
          ))
          .limit(1);
        if (existingAppByChannel && existingAppByChannel.userId !== userId) {
          return res.status(400).json({
            success: false,
            message: 'This channel is already registered with another ambassador account.',
          });
        }
      }

      const [application] = await db.insert(ambassadorApplications).values({
        userId,
        channelLink: channelLink.trim(),
        channelTitle,
        channelUsername,
        subscriberCount,
        status: 'pending',
        termsAccepted: true,
      }).returning();

      // Notify admins
      try {
        const user = await storage.getUser(userId);
        const adminIds = await getAllAdminTelegramIds();
        const { sendTelegramMessage } = await import('./telegram');
        for (const adminId of adminIds) {
          await sendTelegramMessage(
            `📢 <b>New Ambassador Application</b>\n\n` +
            `👤 User: ${user?.firstName || ''} ${user?.lastName || ''} (@${user?.username || 'N/A'})\n` +
            `🆔 Telegram ID: ${user?.telegram_id || 'N/A'}\n` +
            `📣 Channel: ${channelLink.trim()}\n` +
            `📋 Title: ${channelTitle || 'N/A'}\n` +
            `👥 Subscribers: ${subscriberCount ?? 'N/A'}\n\n` +
            `Review in Admin Panel → Ambassador Applications`,
            { parse_mode: 'HTML', chat_id: adminId }
          ).catch(() => {});
        }
      } catch (_) {}

      res.json({ success: true, application });
    } catch (error) {
      console.error('Error submitting ambassador application:', error);
      res.status(500).json({ success: false, message: 'Failed to submit application' });
    }
  });

  // Get ambassador dashboard data
  app.get('/api/ambassador/dashboard', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.userId, userId)).limit(1);
      if (!ambassador) return res.status(404).json({ message: 'Not an ambassador' });

      // Get recent promo history (individual earnings) with claim user info
      const historyRows = await db.select({
        id: ambassadorEarnings.id,
        promoCode: ambassadorEarnings.promoCode,
        commissionUsd: ambassadorEarnings.commissionUsd,
        createdAt: ambassadorEarnings.createdAt,
        claimUserUsername: users.username,
        claimUserFirstName: users.firstName,
      }).from(ambassadorEarnings)
        .leftJoin(users, eq(ambassadorEarnings.claimUserId, users.id))
        .where(eq(ambassadorEarnings.ambassadorId, ambassador.id))
        .orderBy(desc(ambassadorEarnings.createdAt))
        .limit(200);

      // Get all promo codes for this ambassador (by prefix) with usage counts
      const prefix2 = (ambassador.promoPrefix || ambassador.promoCodeName).toUpperCase();
      const allAmbassadorCodes = await db.select().from(promoCodes)
        .where(sql`UPPER(${promoCodes.code}) LIKE ${prefix2 + '%'}`)
        .orderBy(desc(promoCodes.createdAt))
        .limit(50);

      // Build grouped per-promo-code history
      const claimsByCode: Record<string, typeof historyRows> = {};
      for (const row of historyRows) {
        if (!claimsByCode[row.promoCode]) claimsByCode[row.promoCode] = [];
        claimsByCode[row.promoCode].push(row);
      }

      const promoCodeHistory = allAmbassadorCodes.map(pc => {
        const claims = claimsByCode[pc.code] || [];
        const totalEarnings = claims.reduce((sum, c) => sum + parseFloat(c.commissionUsd || '0'), 0);
        const isExpired = (pc.usageLimit && (pc.usageCount || 0) >= pc.usageLimit) ||
          (pc.expiresAt ? new Date(pc.expiresAt) < new Date() : false);
        const status = (!pc.isActive || isExpired) ? 'expired' : 'active';
        const claimsUsed = pc.usageCount || 0;
        const maxClaims = pc.usageLimit || null;
        const remainingClaims = maxClaims !== null ? Math.max(0, maxClaims - claimsUsed) : null;
        const totalRewardsDistributed = (parseFloat(pc.rewardAmount || '0') * claimsUsed).toString();
        return {
          promoCode: pc.code,
          totalClaims: claims.length,
          totalEarnings: totalEarnings.toFixed(4),
          createdAt: pc.createdAt,
          expiresAt: pc.expiresAt,
          rewardAmount: pc.rewardAmount,
          usageLimit: maxClaims,
          usageCount: claimsUsed,
          remainingClaims,
          totalRewardsDistributed,
          status,
          claims: claims.map(c => ({
            id: c.id,
            username: c.claimUserUsername || null,
            firstName: c.claimUserFirstName || null,
            claimedAt: c.createdAt,
            rewardGranted: pc.rewardAmount,
          })),
        };
      });

      // Keep flat history for backward compat
      const history = historyRows.slice(0, 50).map(r => ({
        id: r.id,
        promoCode: r.promoCode,
        commissionUsd: r.commissionUsd,
        createdAt: r.createdAt,
        claimUserUsername: r.claimUserUsername,
      }));

      // Get today/week/month claims from earnings table
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const [todayStats] = await db.select({ count: sql<number>`count(*)`, sum: sql<string>`COALESCE(SUM(commission_usd), 0)` })
        .from(ambassadorEarnings).where(and(eq(ambassadorEarnings.ambassadorId, ambassador.id), gte(ambassadorEarnings.createdAt, todayStart)));
      const [weekStats] = await db.select({ count: sql<number>`count(*)`, sum: sql<string>`COALESCE(SUM(commission_usd), 0)` })
        .from(ambassadorEarnings).where(and(eq(ambassadorEarnings.ambassadorId, ambassador.id), gte(ambassadorEarnings.createdAt, weekStart)));
      const [monthStats] = await db.select({ count: sql<number>`count(*)`, sum: sql<string>`COALESCE(SUM(commission_usd), 0)` })
        .from(ambassadorEarnings).where(and(eq(ambassadorEarnings.ambassadorId, ambassador.id), gte(ambassadorEarnings.createdAt, monthStart)));

      // Get active promo codes for this ambassador (prefix-based: code starts with promoCodeName)
      const prefix = (ambassador.promoPrefix || ambassador.promoCodeName).toUpperCase();
      const activePromos = await db.select().from(promoCodes)
        .where(and(
          sql`UPPER(${promoCodes.code}) LIKE ${prefix + '%'}`,
          eq(promoCodes.isActive, true),
          sql`(${promoCodes.expiresAt} IS NULL OR ${promoCodes.expiresAt} > NOW())`
        )).limit(10);

      res.json({
        ambassador,
        stats: {
          todayClaims: Number(todayStats?.count || 0),
          weekClaims: Number(weekStats?.count || 0),
          monthClaims: Number(monthStats?.count || 0),
          lifetimeClaims: ambassador.totalClaims || 0,
          todayEarnings: todayStats?.sum || '0',
          weekEarnings: weekStats?.sum || '0',
          monthEarnings: monthStats?.sum || '0',
          totalEarnings: ambassador.totalEarningsUsd || '0',
        },
        promoHistory: history,
        promoCodeHistory,
        activePromos,
      });
    } catch (error) {
      console.error('Error fetching ambassador dashboard:', error);
      res.status(500).json({ message: 'Failed to fetch dashboard' });
    }
  });

  // Update daily promo schedule
  app.post('/api/ambassador/schedule', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { dailyPromoCount, postingTimes, postingMode, requireChannelJoin } = req.body;

      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.userId, userId)).limit(1);
      if (!ambassador) return res.status(404).json({ message: 'Not an ambassador' });

      const updates: any = { updatedAt: new Date() };

      if (Array.isArray(postingTimes)) {
        // Validate: strict HH:MM (00-23 hours, 00-59 minutes), max 3 entries, deduplicated + sorted
        const validTimes = [...new Set(
          postingTimes
            .filter((t: any) => {
              if (typeof t !== 'string') return false;
              const m = t.match(/^(\d{2}):(\d{2})$/);
              if (!m) return false;
              const h = parseInt(m[1], 10);
              const min = parseInt(m[2], 10);
              return h >= 0 && h <= 23 && min >= 0 && min <= 59;
            })
            .slice(0, 3)
        )].sort();
        updates.postingSchedule = JSON.stringify(validTimes);
        updates.dailyPromoCount = Math.max(1, Math.min(3, validTimes.length || 1));

        // Recalculate nextPromoAt from the new schedule so the scheduler fires
        // at the correct time immediately — without this, the old nextPromoAt
        // (set at approval, e.g. 12 h out) would be used and the schedule ignored.
        if (validTimes.length > 0) {
          const now = new Date();
          const nowMins = now.getUTCHours() * 60 + now.getUTCMinutes();
          const timeMins = validTimes.map((t: string) => {
            const parts = t.split(':');
            return parseInt(parts[0]!, 10) * 60 + parseInt(parts[1]!, 10);
          });
          const nextMins = timeMins.find((t: number) => t > nowMins);
          const next = new Date();
          if (nextMins !== undefined) {
            next.setUTCHours(Math.floor(nextMins / 60), nextMins % 60, 0, 0);
          } else {
            // All slots already passed today — wrap to first slot tomorrow
            next.setUTCDate(next.getUTCDate() + 1);
            next.setUTCHours(Math.floor(timeMins[0]! / 60), timeMins[0]! % 60, 0, 0);
          }
          updates.nextPromoAt = next;
        }
      } else if (dailyPromoCount !== undefined) {
        const count = Math.max(1, Math.min(3, parseInt(dailyPromoCount) || 1));
        updates.dailyPromoCount = count;
      }

      // Posting mode (automatic / manual) — when switching to manual, clear nextPromoAt
      if (postingMode === 'automatic' || postingMode === 'manual') {
        updates.postingMode = postingMode;
        if (postingMode === 'manual') {
          updates.nextPromoAt = null; // stop scheduler from auto-posting
        } else if (postingMode === 'automatic' && !updates.nextPromoAt) {
          // Re-enable scheduler: set next time from schedule
          const { getNextScheduledTimeExport } = await import('./telegram');
          updates.nextPromoAt = getNextScheduledTimeExport(ambassador.postingSchedule ?? null);
        }
      }

      // Require channel join for promo code claims
      if (typeof requireChannelJoin === 'boolean') {
        updates.requireChannelJoin = requireChannelJoin;
      }

      await db.update(ambassadors).set(updates).where(eq(ambassadors.id, ambassador.id));

      const schedule = updates.postingSchedule ? JSON.parse(updates.postingSchedule) : null;
      res.json({
        success: true,
        dailyPromoCount: updates.dailyPromoCount ?? ambassador.dailyPromoCount,
        postingSchedule: schedule,
        postingMode: updates.postingMode ?? (ambassador as any).postingMode ?? 'automatic',
        requireChannelJoin: updates.requireChannelJoin ?? (ambassador as any).requireChannelJoin ?? false,
      });
    } catch (error) {
      console.error('Error updating ambassador schedule:', error);
      res.status(500).json({ message: 'Failed to update schedule' });
    }
  });

  // Verify bot is admin with Post Messages permission in ambassador's channel
  // Pre-verify a channel before the user submits an application (no ambassador record required)
  app.post('/api/ambassador/pre-verify-channel', authenticateTelegram, async (req: any, res) => {
    try {
      const { channelLink } = req.body;
      if (!channelLink?.trim()) {
        return res.status(400).json({ success: false, message: 'Channel link is required.' });
      }

      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) return res.status(500).json({ success: false, message: 'Bot not configured.' });

      const cleanLink = channelLink.trim()
        .replace('https://t.me/', '').replace('http://t.me/', '')
        .replace('t.me/', '').replace(/^@/, '').split('/')[0];
      const channelIdentifier = cleanLink.startsWith('-') ? cleanLink : `@${cleanLink}`;

      const { checkBotCanPostToChannel, getBotUsername } = await import('./telegram');
      const check = await checkBotCanPostToChannel(botToken, channelIdentifier);
      const botName = await getBotUsername();

      if (!check.chatId) {
        return res.json({ success: false, verified: false, message: `Channel not found. Make sure the username is correct and the channel is public. (tried: ${channelIdentifier})` });
      }
      if (!check.isAdmin) {
        return res.json({ success: false, verified: false, message: `@${botName} is not an administrator in this channel. Please add it as administrator with "Post Messages" permission, then verify again.` });
      }
      if (!check.hasPostPermission) {
        return res.json({ success: false, verified: false, message: `@${botName} is an admin but "Post Messages" permission is disabled. Please enable it and verify again.` });
      }

      const countResp = await fetch(`https://api.telegram.org/bot${botToken}/getChatMemberCount?chat_id=${channelIdentifier}`);
      if (countResp.ok) {
        const countData = await countResp.json();
        const subscriberCount = countData.ok ? Number(countData.result) : null;
        if (subscriberCount !== null && subscriberCount < 500) {
          return res.json({ success: false, verified: false, message: `Your channel needs at least 500 subscribers to apply. Current count: ${subscriberCount.toLocaleString()}. Please grow your channel and try again.` });
        }
      }

      res.json({ success: true, verified: true, message: `✅ Channel verified! @${botName} can post to this channel.` });
    } catch (error) {
      console.error('Error pre-verifying channel:', error);
      res.status(500).json({ success: false, message: 'Failed to verify channel.' });
    }
  });

  app.post('/api/ambassador/verify-channel', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.userId, userId)).limit(1);
      if (!ambassador) return res.status(404).json({ message: 'Not an ambassador' });

      // Accept optional channelUsername override, fall back to application
      const [application] = await db.select().from(ambassadorApplications)
        .where(eq(ambassadorApplications.id, ambassador.applicationId || '')).limit(1);
      const rawChannel = req.body.channelUsername || application?.channelUsername || '';
      if (!rawChannel) {
        return res.status(400).json({ success: false, message: 'No channel found for this ambassador.' });
      }

      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) return res.status(500).json({ success: false, message: 'Bot not configured.' });

      // Normalize to @username or numeric id
      const channelIdentifier = rawChannel.startsWith('-')
        ? rawChannel
        : '@' + rawChannel.replace('https://t.me/', '').replace('http://t.me/', '').replace(/^@/, '').split('/')[0];

      const { checkBotCanPostToChannel } = await import('./telegram');
      const check = await checkBotCanPostToChannel(botToken, channelIdentifier);

      console.log(`🔍 Ambassador verify-channel [${ambassador.id}]:`, {
        channelIdentifier,
        isAdmin: check.isAdmin,
        hasPostPermission: check.hasPostPermission,
        canPost: check.canPost,
        chatId: check.chatId,
        chatType: check.chatType,
        error: check.error,
      });

      if (!check.chatId) {
        return res.json({ success: false, verified: false, message: 'Could not find this channel. Make sure the username is correct and the channel is public.' });
      }

      if (!check.isAdmin) {
        return res.json({
          success: false, verified: false,
          message: `The bot is not an administrator in your channel. Please add @${await (await import('./telegram')).getBotUsername()} as administrator with Post Messages permission.`,
        });
      }

      if (!check.hasPostPermission) {
        return res.json({
          success: false, verified: false,
          message: `⚠️ The bot is an administrator but does not have permission to post messages. Please enable "Post Messages" for @${await (await import('./telegram')).getBotUsername()} and verify again.`,
        });
      }

      // All good — save verified channel ID (numeric, stable across username changes)
      await db.update(ambassadors).set({
        channelVerified: true,
        channelId: check.chatId,
        updatedAt: new Date(),
      }).where(eq(ambassadors.id, ambassador.id));

      console.log(`✅ Ambassador channel verified [${ambassador.id}]: chatId=${check.chatId}`);
      res.json({ success: true, verified: true, message: '✅ Channel verified! The bot can now post to your channel.' });
    } catch (error) {
      console.error('Error verifying channel:', error);
      res.status(500).json({ success: false, message: 'Failed to verify channel.' });
    }
  });

  // Post Now — immediately generate and post a promo (manual mode: 24 h rate limit)
  app.post('/api/ambassador/post-now', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.userId, userId)).limit(1);
      if (!ambassador) return res.status(404).json({ message: 'Not an ambassador' });
      if (ambassador.status !== 'active') return res.status(403).json({ message: 'Ambassador account is not active' });

      // Cooldown rate limit for manual mode — uses ambassador_posting_cooldown setting
      const mode = (ambassador as any).postingMode ?? 'automatic';
      if (mode === 'manual') {
        const [cooldownSetting] = await db.select({ v: adminSettings.settingValue })
          .from(adminSettings).where(eq(adminSettings.settingKey, 'ambassador_posting_cooldown')).limit(1);
        const cooldownHours = parseInt(cooldownSetting?.v || '24');
        const cooldownMs = cooldownHours * 60 * 60 * 1000;
        const lastAt: Date | null = (ambassador as any).manualPostLastAt;
        if (lastAt) {
          const msSinceLast = Date.now() - new Date(lastAt).getTime();
          if (msSinceLast < cooldownMs) {
            const msRemaining = cooldownMs - msSinceLast;
            const hLeft = Math.floor(msRemaining / 3600000);
            const mLeft = Math.floor((msRemaining % 3600000) / 60000);
            return res.status(429).json({
              success: false,
              message: `Manual post limit: 1 post per ${cooldownHours} hours. Next post available in ${hLeft}h ${mLeft}m.`,
              nextAvailableAt: new Date(new Date(lastAt).getTime() + cooldownMs).toISOString(),
            });
          }
        }
      }

      const { sendAmbassadorPromo } = await import('./telegram');
      const code = await sendAmbassadorPromo(ambassador.id);
      if (!code) {
        return res.status(500).json({
          success: false,
          message: `The bot failed to post to your channel. Check that @${await (await import('./telegram')).getBotUsername()} is still an administrator with Post Messages permission enabled.`,
        });
      }

      // Record manual post timestamp
      if (mode === 'manual') {
        await db.update(ambassadors)
          .set({ manualPostLastAt: new Date(), updatedAt: new Date() } as any)
          .where(eq(ambassadors.id, ambassador.id));
      }

      res.json({ success: true, code, message: `✅ Promo posted to your channel! Code: ${code}` });
    } catch (error) {
      console.error('Error posting promo now:', error);
      res.status(500).json({ success: false, message: 'Failed to post promo' });
    }
  });

  // Request custom promo code name
  app.post('/api/ambassador/request-promo-name', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = req.user.user.id;
      const { promoCodeName } = req.body;

      if (!promoCodeName?.trim()) {
        return res.status(400).json({ success: false, message: 'Promo code name is required' });
      }
      const cleanName = promoCodeName.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleanName.length < 3 || cleanName.length > 20) {
        return res.status(400).json({ success: false, message: 'Promo code name must be 3-20 alphanumeric characters' });
      }

      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.userId, userId)).limit(1);
      if (!ambassador) return res.status(404).json({ message: 'Not an ambassador' });

      // Check if name is taken
      const [existing] = await db.select().from(ambassadors)
        .where(sql`UPPER(${ambassadors.promoCodeName}) = ${cleanName}`).limit(1);
      if (existing && existing.id !== ambassador.id) {
        return res.status(400).json({ success: false, message: 'This promo code name is already taken' });
      }

      await db.update(ambassadors).set({
        customPromoRequest: cleanName,
        customPromoRequestStatus: 'pending',
        updatedAt: new Date(),
      }).where(eq(ambassadors.id, ambassador.id));

      // Notify admins
      try {
        const user = await storage.getUser(userId);
        const adminIds = await getAllAdminTelegramIds();
        const { sendTelegramMessage } = await import('./telegram');
        for (const adminId of adminIds) {
          await sendTelegramMessage(
            `🎯 <b>Custom Promo Name Request</b>\n\n` +
            `👤 Ambassador: @${user?.username || user?.firstName || 'N/A'}\n` +
            `📛 Requested Name: <b>${cleanName}</b>\n\n` +
            `Review in Admin Panel → Ambassadors`,
            { parse_mode: 'HTML', chat_id: adminId }
          ).catch(() => {});
        }
      } catch (_) {}

      res.json({ success: true, message: 'Request submitted for admin review' });
    } catch (error) {
      console.error('Error requesting promo name:', error);
      res.status(500).json({ message: 'Failed to submit request' });
    }
  });

  // ── Admin: Ambassador Applications ─────────────────────────────────────────
  app.get('/api/admin/ambassadors/applications', authenticateAdmin, async (req: any, res) => {
    try {
      const applications = await db
        .select({
          id: ambassadorApplications.id,
          userId: ambassadorApplications.userId,
          channelLink: ambassadorApplications.channelLink,
          channelTitle: ambassadorApplications.channelTitle,
          channelUsername: ambassadorApplications.channelUsername,
          subscriberCount: ambassadorApplications.subscriberCount,
          status: ambassadorApplications.status,
          rejectionReason: ambassadorApplications.rejectionReason,
          reviewedAt: ambassadorApplications.reviewedAt,
          createdAt: ambassadorApplications.createdAt,
          username: users.username,
          firstName: users.firstName,
          lastName: users.lastName,
          telegramId: users.telegram_id,
        })
        .from(ambassadorApplications)
        .innerJoin(users, eq(ambassadorApplications.userId, users.id))
        .orderBy(desc(ambassadorApplications.createdAt));

      res.json({ applications });
    } catch (error) {
      console.error('Error fetching ambassador applications:', error);
      res.status(500).json({ message: 'Failed to fetch applications' });
    }
  });

  // Admin: Approve ambassador application
  app.post('/api/admin/ambassadors/applications/:id/approve', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const [application] = await db.select().from(ambassadorApplications)
        .where(eq(ambassadorApplications.id, id)).limit(1);
      if (!application) return res.status(404).json({ message: 'Application not found' });
      if (application.status !== 'pending') {
        return res.status(400).json({ message: 'Application is not pending' });
      }

      // Check if user is already ambassador
      const [existingAmb] = await db.select().from(ambassadors)
        .where(eq(ambassadors.userId, application.userId)).limit(1);
      if (existingAmb) {
        // Just update application status
        await db.update(ambassadorApplications).set({ status: 'approved', reviewedAt: new Date() })
          .where(eq(ambassadorApplications.id, id));
        return res.json({ success: true, message: 'Application approved (already ambassador)' });
      }

      // ── Mandatory channel verification FIRST — never create records before this passes ──
      const approveBot = process.env.TELEGRAM_BOT_TOKEN;
      if (!approveBot) {
        return res.status(503).json({ message: 'Bot token not configured. Cannot verify channel.' });
      }
      const { checkBotCanPostToChannel: checkApprove } = await import('./telegram');
      const rawLink = application.channelUsername || application.channelLink || '';
      const approveChannelId = rawLink.startsWith('-')
        ? rawLink
        : '@' + rawLink
            .replace('https://t.me/', '').replace('http://t.me/', '')
            .replace('t.me/', '').replace(/^@/, '').split('/')[0];

      const approveCheck = await checkApprove(approveBot, approveChannelId);
      if (!approveCheck.chatId) {
        return res.status(400).json({ message: `Channel not found (tried "${approveChannelId}"). Cannot approve until channel is accessible.` });
      }
      if (!approveCheck.canPost) {
        const reason = !approveCheck.isAdmin
          ? `The bot is not an administrator in this channel.`
          : `The bot lacks "Post Messages" permission.`;
        return res.status(400).json({ message: `Cannot approve: ${reason} Ask the user to fix this and re-apply.` });
      }
      console.log(`✅ Channel verified for incoming approval — chatId=${approveCheck.chatId} channel="${approveChannelId}"`);

      // ── Channel verified — now safe to write to DB ────────────────────────────
      const user = await storage.getUser(application.userId);
      const baseName = (user?.username || user?.firstName || 'GemsZ').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      let promoCodeName = baseName;
      let suffix = 1;
      while (true) {
        const [taken] = await db.select({ id: ambassadors.id }).from(ambassadors)
          .where(sql`UPPER(${ambassadors.promoCodeName}) = ${promoCodeName}`).limit(1);
        if (!taken) break;
        promoCodeName = `${baseName}${suffix++}`;
      }

      // Create ambassador record with channel already verified
      const firstPromoAt = new Date(Date.now() + 60 * 1000);
      const [ambassador] = await db.insert(ambassadors).values({
        userId: application.userId,
        applicationId: id,
        promoCodeName,
        promoPrefix: promoCodeName,
        status: 'active',
        dailyPromoCount: 1,
        nextPromoAt: firstPromoAt,
        channelVerified: true,
        channelId: approveCheck.chatId,
      }).returning();

      // Update application status
      await db.update(ambassadorApplications).set({ status: 'approved', reviewedAt: new Date() })
        .where(eq(ambassadorApplications.id, id));

      console.log(`✅ Ambassador ${ambassador.id} created with verified channel: ${approveCheck.chatId}`);

      // Notify user
      try {
        if (user?.telegram_id) {
          const { getBotUsername, sendUserTelegramNotification } = await import('./telegram');
          const botUsername = (await getBotUsername())?.replace(/^@/, '') || 'SwagBuxBot';
          const promoReward = Math.max(0, Number(await storage.getAppSetting('ambassador_promo_reward', '0.10')) || 0.10);
          const commissionUsd = Math.max(0, Number(await storage.getAppSetting('ambassador_commission_usd', '0.0005')) || 0.0005);
          const miniAppUrl = `https://t.me/${botUsername}/MyWAdz?startapp=page_ambassador`;
          await sendUserTelegramNotification(
            String(user.telegram_id),
            `<b>🎉 Congratulations!</b>\n\n` +
            `You're now a <b>${botUsername}</b> Ambassador!\n\n` +
            `Your promo code prefix: <b>${promoCodeName}</b>\n\n` +
            `Your first promo post will go out shortly. After that, a new post will be published automatically every <b>12 hours</b> (2 posts per day).\n\n` +
            `Every time someone claims your code, they receive <b>${promoReward.toLocaleString('en-US', { maximumFractionDigits: 4 })} GRAM</b> and you earn <b>${commissionUsd.toLocaleString('en-US', { maximumFractionDigits: 4 })} GRAM</b>!\n\n` +
            `Open the app to view your Ambassador Dashboard.`,
            { inline_keyboard: [[{ text: 'Open Ambassador Dashboard', web_app: { url: miniAppUrl } }]] },
            'HTML'
          );
        }
      } catch (_) {}

      // Fire first promo post immediately (async — don't block the response)
      setTimeout(async () => {
        try {
          const { sendAmbassadorPromo } = await import('./telegram');
          await sendAmbassadorPromo(ambassador.id);
        } catch (err) {
          console.error('First promo post error for new ambassador:', err);
        }
      }, 5_000);

      res.json({ success: true, ambassador });
    } catch (error) {
      console.error('Error approving ambassador application:', error);
      res.status(500).json({ message: 'Failed to approve application' });
    }
  });

  // Admin: Reject ambassador application
  app.post('/api/admin/ambassadors/applications/:id/reject', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const [application] = await db.select().from(ambassadorApplications)
        .where(eq(ambassadorApplications.id, id)).limit(1);
      if (!application) return res.status(404).json({ message: 'Application not found' });

      await db.update(ambassadorApplications).set({
        status: 'rejected',
        rejectionReason: reason || null,
        reviewedAt: new Date(),
      }).where(eq(ambassadorApplications.id, id));

      // Notify user
      try {
        const user = await storage.getUser(application.userId);
        if (user?.telegram_id) {
          const { sendTelegramMessage } = await import('./telegram');
          await sendTelegramMessage(
            `📋 <b>Ambassador Application Update</b>\n\n` +
            `Unfortunately, your application was not approved at this time.\n` +
            `${reason ? `Reason: ${reason}\n` : ''}` +
            `\nYou can reapply in the future.`,
            { parse_mode: 'HTML', chat_id: user.telegram_id }
          );
        }
      } catch (_) {}

      res.json({ success: true });
    } catch (error) {
      console.error('Error rejecting ambassador application:', error);
      res.status(500).json({ message: 'Failed to reject application' });
    }
  });

  // Admin: Get all ambassadors
  app.get('/api/admin/ambassadors', authenticateAdmin, async (req: any, res) => {
    try {
      const allAmbassadors = await db
        .select({
          id: ambassadors.id,
          userId: ambassadors.userId,
          promoCodeName: ambassadors.promoCodeName,
          customPromoRequest: ambassadors.customPromoRequest,
          customPromoRequestStatus: ambassadors.customPromoRequestStatus,
          dailyPromoCount: ambassadors.dailyPromoCount,
          totalClaims: ambassadors.totalClaims,
          totalEarningsUsd: ambassadors.totalEarningsUsd,
          status: ambassadors.status,
          channelId: ambassadors.channelId,
          channelVerified: ambassadors.channelVerified,
          lastPromoSentAt: ambassadors.lastPromoSentAt,
          createdAt: ambassadors.createdAt,
          username: users.username,
          firstName: users.firstName,
          lastName: users.lastName,
          telegramId: users.telegram_id,
        })
        .from(ambassadors)
        .innerJoin(users, eq(ambassadors.userId, users.id))
        .orderBy(desc(ambassadors.createdAt));

      res.json({ ambassadors: allAmbassadors });
    } catch (error) {
      console.error('Error fetching ambassadors:', error);
      res.status(500).json({ message: 'Failed to fetch ambassadors' });
    }
  });

  // Admin: Approve custom promo name request
  app.post('/api/admin/ambassadors/:id/approve-promo-name', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.id, id)).limit(1);
      if (!ambassador) return res.status(404).json({ message: 'Ambassador not found' });
      if (!ambassador.customPromoRequest) return res.status(400).json({ message: 'No pending request' });

      const newName = ambassador.customPromoRequest;
      // Check uniqueness
      const [taken] = await db.select({ id: ambassadors.id }).from(ambassadors)
        .where(and(sql`UPPER(${ambassadors.promoCodeName}) = ${newName}`, sql`${ambassadors.id} != ${id}`)).limit(1);
      if (taken) return res.status(400).json({ message: 'Name already taken' });

      await db.update(ambassadors).set({
        promoCodeName: newName,
        promoPrefix: newName,   // keep promoPrefix in sync so COALESCE picks the new name
        customPromoRequest: null,
        customPromoRequestStatus: 'approved',
        updatedAt: new Date(),
      }).where(eq(ambassadors.id, id));

      // Notify user
      try {
        const user = await storage.getUser(ambassador.userId);
        if (user?.telegram_id) {
          const { sendTelegramMessage } = await import('./telegram');
          await sendTelegramMessage(
            `✅ <b>Custom Promo Name Approved!</b>\n\nYour new promo code name is: <b>${newName}</b>`,
            { parse_mode: 'HTML', chat_id: user.telegram_id }
          );
        }
      } catch (_) {}

      res.json({ success: true });
    } catch (error) {
      console.error('Error approving promo name:', error);
      res.status(500).json({ message: 'Failed to approve' });
    }
  });

  // Admin: Reject custom promo name request
  app.post('/api/admin/ambassadors/:id/reject-promo-name', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.id, id)).limit(1);
      if (!ambassador) return res.status(404).json({ message: 'Ambassador not found' });

      await db.update(ambassadors).set({
        customPromoRequest: null,
        customPromoRequestStatus: 'rejected',
        updatedAt: new Date(),
      }).where(eq(ambassadors.id, id));

      // Notify user
      try {
        const user = await storage.getUser(ambassador.userId);
        if (user?.telegram_id) {
          const { sendTelegramMessage } = await import('./telegram');
          await sendTelegramMessage(
            `❌ <b>Custom Promo Name Rejected</b>\n\nYour request was not approved. Your current promo code name remains: <b>${ambassador.promoCodeName}</b>`,
            { parse_mode: 'HTML', chat_id: user.telegram_id }
          );
        }
      } catch (_) {}

      res.json({ success: true });
    } catch (error) {
      console.error('Error rejecting promo name:', error);
      res.status(500).json({ message: 'Failed to reject' });
    }
  });

  // Admin: Post promo NOW to an ambassador's channel (manual trigger)
  app.post('/api/admin/ambassadors/:id/post-now', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const [ambassador] = await db.select().from(ambassadors).where(eq(ambassadors.id, id)).limit(1);
      if (!ambassador) return res.status(404).json({ message: 'Ambassador not found' });
      if (ambassador.status !== 'active') return res.status(400).json({ success: false, message: 'Ambassador is not active' });
      if (!ambassador.channelId) return res.status(400).json({ success: false, message: 'No verified channel — ambassador must verify their channel first' });

      const { sendAmbassadorPromo } = await import('./telegram');
      const code = await sendAmbassadorPromo(ambassador.id);
      if (!code) {
        return res.status(500).json({
          success: false,
          message: 'Failed to post to the ambassador\'s channel. The bot may lack Post Messages permission, or the stored channel ID is stale. Check server logs for the exact Telegram API error.',
        });
      }

      res.json({ success: true, code, message: `✅ Promo posted to channel! Code: ${code}` });
    } catch (error) {
      console.error('Admin post-now error:', error);
      res.status(500).json({ success: false, message: 'Internal error posting promo' });
    }
  });

  // Admin: Bulk re-verify all active ambassador channels via bot API
  app.post('/api/admin/ambassadors/reverify-all', authenticateAdmin, async (req: any, res) => {
    try {
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) return res.status(500).json({ success: false, message: 'Bot token not configured.' });

      const { checkBotCanPostToChannel } = await import('./telegram');
      const allAmbs = await db.select().from(ambassadors).where(eq(ambassadors.status, 'active'));

      const results: { id: string; channelId: string | null; verified: boolean; error?: string }[] = [];

      for (const amb of allAmbs) {
        if (!amb.channelId) {
          results.push({ id: amb.id, channelId: null, verified: false, error: 'No channel ID stored' });
          continue;
        }
        try {
          const check = await checkBotCanPostToChannel(botToken, amb.channelId);
          const verified = check.canPost === true;
          await db.update(ambassadors).set({ channelVerified: verified, updatedAt: new Date() })
            .where(eq(ambassadors.id, amb.id));
          results.push({ id: amb.id, channelId: amb.channelId, verified, error: check.error });
        } catch (err: any) {
          results.push({ id: amb.id, channelId: amb.channelId, verified: false, error: err?.message });
        }
      }

      const verifiedCount = results.filter(r => r.verified).length;
      res.json({ success: true, total: allAmbs.length, verified: verifiedCount, results });
    } catch (error) {
      console.error('Bulk reverify error:', error);
      res.status(500).json({ success: false, message: 'Internal error during bulk reverification.' });
    }
  });

  // Admin: Suspend/Unsuspend ambassador
  app.post('/api/admin/ambassadors/:id/suspend', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { suspend } = req.body;
      const newStatus = suspend ? 'suspended' : 'active';
      await db.update(ambassadors).set({ status: newStatus, updatedAt: new Date() })
        .where(eq(ambassadors.id, id));
      res.json({ success: true, status: newStatus });
    } catch (error) {
      console.error('Error suspending ambassador:', error);
      res.status(500).json({ message: 'Failed to update ambassador status' });
    }
  });

  // Admin: Permanently delete an ambassador
  // Removes the ambassador profile and settings while leaving the user's normal account intact.
  // After deletion the user can submit a brand-new application.
  app.delete('/api/admin/ambassadors/:id', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;

      const [amb] = await db.select().from(ambassadors).where(eq(ambassadors.id, id)).limit(1);
      if (!amb) return res.status(404).json({ success: false, message: 'Ambassador not found' });

      // Delete ambassador earnings first (FK dependency)
      await db.delete(ambassadorEarnings).where(eq(ambassadorEarnings.ambassadorId, id));

      // Delete ambassador record
      await db.delete(ambassadors).where(eq(ambassadors.id, id));

      // Reset linked application so the user can re-apply with a clean slate
      if (amb.applicationId) {
        await db.update(ambassadorApplications)
          .set({ status: 'rejected', rejectionReason: 'Profile deleted by admin', reviewedAt: new Date() })
          .where(eq(ambassadorApplications.id, amb.applicationId));
      }
      // Also clear any other non-pending applications for this user so status page is clean
      await db.update(ambassadorApplications)
        .set({ status: 'rejected', rejectionReason: 'Profile deleted by admin', reviewedAt: new Date() })
        .where(and(eq(ambassadorApplications.userId, amb.userId), sql`${ambassadorApplications.status} != 'pending'`));

      console.log(`🗑️ Ambassador ${id} (userId: ${amb.userId}) permanently deleted by admin`);
      res.json({ success: true, message: 'Ambassador deleted. The user can re-apply.' });
    } catch (error) {
      console.error('Error deleting ambassador:', error);
      res.status(500).json({ success: false, message: 'Failed to delete ambassador' });
    }
  });

  // Admin: Get ambassador program settings
  app.get('/api/admin/ambassadors/settings', authenticateAdmin, async (req: any, res) => {
    try {
      const defaults: Record<string, string> = {
        ambassador_program_enabled:    'true',
        ambassador_commission_usd:     '0.0005',
        ambassador_promo_reward:       '0.10',
        ambassador_max_claims:         '100',
        ambassador_posting_cooldown:   '24',
        ambassador_auto_posting:       'true',
        ambassador_daily_limit:        '2',
        ambassador_promo_expiry_hours: '24',
      };
      const rows = await db.select({ k: adminSettings.settingKey, v: adminSettings.settingValue })
        .from(adminSettings)
        .where(sql`${adminSettings.settingKey} IN (${sql.join(Object.keys(defaults).map(k => sql`${k}`), sql`, `)})`);
      const settings: Record<string, string> = { ...defaults };
      for (const row of rows) settings[row.k] = row.v;
      res.json(settings);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch settings' });
    }
  });

  // Admin: Update ambassador program settings
  app.post('/api/admin/ambassadors/settings', authenticateAdmin, async (req: any, res) => {
    try {
      const {
        ambassadorProgramEnabled,
        ambassadorCommissionUsd,
        ambassadorPromoRewardUsd,
        ambassadorMaxClaims,
        ambassadorPostingCooldown,
        ambassadorAutoPosting,
        ambassadorDailyLimit,
        ambassadorPromoExpiryHours,
      } = req.body;

      const updates: Record<string, string> = {};
      if (ambassadorProgramEnabled  !== undefined) updates['ambassador_program_enabled']    = ambassadorProgramEnabled  ? 'true' : 'false';
      if (ambassadorCommissionUsd !== undefined) {
        const usd = Math.max(0, Number(ambassadorCommissionUsd) || 0);
        updates['ambassador_commission_usd'] = usd.toFixed(8);
      }
      if (ambassadorPromoRewardUsd  !== undefined) updates['ambassador_promo_reward']        = Math.max(0, Number(ambassadorPromoRewardUsd) || 0).toFixed(8);
      if (ambassadorMaxClaims       !== undefined) updates['ambassador_max_claims']          = String(parseInt(ambassadorMaxClaims)         || 100);
      if (ambassadorPostingCooldown !== undefined) updates['ambassador_posting_cooldown']   = String(parseInt(ambassadorPostingCooldown)   || 24);
      if (ambassadorAutoPosting     !== undefined) updates['ambassador_auto_posting']        = ambassadorAutoPosting     ? 'true' : 'false';
      if (ambassadorDailyLimit      !== undefined) updates['ambassador_daily_limit']         = String(parseInt(ambassadorDailyLimit)        || 2);
      if (ambassadorPromoExpiryHours !== undefined) updates['ambassador_promo_expiry_hours'] = String(parseInt(ambassadorPromoExpiryHours) || 24);

      for (const [key, value] of Object.entries(updates)) {
        await db.insert(adminSettings)
          .values({ settingKey: key, settingValue: value, description: 'Ambassador setting' })
          .onConflictDoUpdate({ target: adminSettings.settingKey, set: { settingValue: value, updatedAt: new Date() } });
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ message: 'Failed to update settings' });
    }
  });

  // Public ambassador directory — shows all active ambassadors
  app.get('/api/ambassadors/directory', async (req: any, res) => {
    try {
      const programEnabled = await storage.getAppSetting('ambassador_program_enabled', 'true');
      if (programEnabled === 'false') {
        return res.json({ success: true, ambassadors: [] });
      }

      const activeAmbassadors = await db
        .select({
          id: ambassadors.id,
          promoCodeName: ambassadors.promoCodeName,
          channelId: ambassadors.channelId,
          channelTitle: ambassadorApplications.channelTitle,
          channelUsername: ambassadorApplications.channelUsername,
          subscriberCount: ambassadorApplications.subscriberCount,
          totalClaims: ambassadors.totalClaims,
          createdAt: ambassadors.createdAt,
        })
        .from(ambassadors)
        .leftJoin(ambassadorApplications, eq(ambassadors.applicationId, ambassadorApplications.id))
        .where(eq(ambassadors.status, 'active'))
        .orderBy(desc(ambassadors.totalClaims));

      res.json({
        success: true,
        ambassadors: activeAmbassadors.map(a => ({
          ...a,
          channelLink: a.channelUsername ? `https://t.me/${a.channelUsername}` : null,
        }))
      });
    } catch (error) {
      console.error('Error fetching ambassador directory:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch ambassadors' });
    }
  });

  // Admin: View ambassador earning stats with full claim history
  app.get('/api/admin/ambassadors/:id/stats', authenticateAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const claimUser = alias(users, 'claimUser');

      const [history, totals] = await Promise.all([
        db
          .select({
            id: ambassadorEarnings.id,
            promoCode: ambassadorEarnings.promoCode,
            commissionUsd: ambassadorEarnings.commissionUsd,
            claimUserId: ambassadorEarnings.claimUserId,
            claimedAt: ambassadorEarnings.createdAt,
            // User who claimed
            claimUserName: claimUser.firstName,
            claimUserUsername: claimUser.username,
            claimUserCode: claimUser.referralCode,
            // Reward the user received
            userRewardAmount: promoCodeUsage.rewardAmount,
          })
          .from(ambassadorEarnings)
          .leftJoin(claimUser, eq(ambassadorEarnings.claimUserId, claimUser.id))
          .leftJoin(
            promoCodeUsage,
            and(
              eq(promoCodeUsage.promoCodeId, ambassadorEarnings.promoCodeId),
              eq(promoCodeUsage.userId, ambassadorEarnings.claimUserId),
            ),
          )
          .where(eq(ambassadorEarnings.ambassadorId, id))
          .orderBy(desc(ambassadorEarnings.createdAt))
          .limit(200),

        db
          .select({
            totalClaims: sql<number>`count(*)`,
            totalEarningsUsd: sql<string>`COALESCE(SUM(${ambassadorEarnings.commissionUsd}), 0)`,
            totalRewardGiven: sql<string>`COALESCE(SUM(${promoCodeUsage.rewardAmount}), 0)`,
          })
          .from(ambassadorEarnings)
          .leftJoin(
            promoCodeUsage,
            and(
              eq(promoCodeUsage.promoCodeId, ambassadorEarnings.promoCodeId),
              eq(promoCodeUsage.userId, ambassadorEarnings.claimUserId),
            ),
          )
          .where(eq(ambassadorEarnings.ambassadorId, id)),
      ]);

      res.json({ history, totals: totals[0] });
    } catch (error) {
      console.error('❌ Error fetching ambassador stats:', error);
      res.status(500).json({ message: 'Failed to fetch stats' });
    }
  });

  // Helper: generate + send daily promo code for an ambassador
  async function generateAmbassadorPromoCode(ambassadorId: string, promoCodeName: string): Promise<void> {
    try {
      // Load all ambassador settings dynamically from DB
      const settingKeys = ['ambassador_promo_reward', 'ambassador_max_claims', 'ambassador_promo_expiry_hours', 'ambassador_commission_usd'];
      const settingRows = await db.select({ k: adminSettings.settingKey, v: adminSettings.settingValue })
        .from(adminSettings)
        .where(sql`${adminSettings.settingKey} IN (${sql.join(settingKeys.map(k => sql`${k}`), sql`, `)})`);
      const getSetting = (key: string, def: string) => settingRows.find(r => r.k === key)?.v ?? def;

      const rewardAmount = getSetting('ambassador_promo_reward', '0.10');
      const maxClaims = parseInt(getSetting('ambassador_max_claims', '100'));
      const expiryHours = parseInt(getSetting('ambassador_promo_expiry_hours', '24'));
      const commissionUsd = Math.max(0, Number(getSetting('ambassador_commission_usd', '0.0005')) || 0.0005);

      const codeUpper = promoCodeName.toUpperCase();
      const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);

      // Upsert the promo code for today
      const existing = await db.select().from(promoCodes)
        .where(eq(promoCodes.code, codeUpper)).limit(1);

      if (existing.length > 0) {
        await db.update(promoCodes).set({
          usageCount: 0,
          usageLimit: maxClaims,
          perUserLimit: 1,
          isActive: true,
          expiresAt,
          rewardAmount,
          rewardType: 'GRAM',
          updatedAt: new Date(),
        }).where(eq(promoCodes.code, codeUpper));
      } else {
        await db.insert(promoCodes).values({
          code: codeUpper,
          rewardAmount,
          rewardType: 'GRAM',
          usageLimit: maxClaims,
          perUserLimit: 1,
          isActive: true,
          expiresAt,
        });
      }

      // Update last promo sent time
      await db.update(ambassadors).set({ lastPromoSentAt: new Date(), updatedAt: new Date() })
        .where(eq(ambassadors.id, ambassadorId));

      // Send promo to ambassador via Telegram
      const [ambassador] = await db.select({ userId: ambassadors.userId })
        .from(ambassadors).where(eq(ambassadors.id, ambassadorId)).limit(1);
      if (ambassador) {
        const user = await storage.getUser(ambassador.userId);
        if (user?.telegram_id) {
          const rewardUsdDisplay = `${Math.max(0, Number(rewardAmount) || 0).toLocaleString('en-US', { maximumFractionDigits: 4 })} GRAM`;
          const { sendTelegramMessage } = await import('./telegram');
          await sendTelegramMessage(
            `🎯 <b>Your Daily Promo Code is Ready!</b>\n\n` +
            `📛 Code: <code>${codeUpper}</code>\n` +
            `🎁 Reward: <b>${rewardUsdDisplay}</b>\n` +
            `👥 Max Claims: <b>${maxClaims}</b>\n` +
            `⏰ Valid for ${expiryHours} hours\n\n` +
            `Share this code with your followers!\n` +
            `You earn <b>${commissionUsd.toLocaleString('en-US', { maximumFractionDigits: 4 })} GRAM</b> for every successful claim.\n\n` +
            `Post it in your channel now! 🚀`,
            { parse_mode: 'HTML', chat_id: user.telegram_id }
          ).catch(() => {});
        }
      }
    } catch (err) {
      console.error(`Failed to generate promo for ambassador ${ambassadorId}:`, err);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ANTI-FRAUD REFERRAL NETWORK — Admin API
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const {
      buildReferralTree,
      detectFraudClusters,
      analyzeNetwork,
      banUserFully,
      markUnderReview,
      banWithScope,
      freezeUserRewards,
      unfreezeUserRewards,
      removeReferralEarnings,
      restoreAccount,
      getReviewQueue,
      getModerationLogs,
    } = await import('./referralNetwork');

    // GET /api/admin/fraud/referral-tree/:userId
    app.get('/api/admin/fraud/referral-tree/:userId', authenticateAdmin, async (req: any, res) => {
      try {
        const { userId } = req.params;
        const tree = await buildReferralTree(userId);
        if (!tree) return res.status(404).json({ success: false, message: 'User not found' });
        res.json({ success: true, tree });
      } catch (err: any) {
        console.error('referral-tree error:', err);
        res.status(500).json({ success: false, message: err.message });
      }
    });

    // GET /api/admin/fraud/clusters/:userId
    app.get('/api/admin/fraud/clusters/:userId', authenticateAdmin, async (req: any, res) => {
      try {
        const { userId } = req.params;
        const clusters = await detectFraudClusters(userId);
        res.json({ success: true, clusters });
      } catch (err: any) {
        res.status(500).json({ success: false, message: err.message });
      }
    });

    // GET /api/admin/fraud/network/:userId  — full analysis (tree + clusters)
    app.get('/api/admin/fraud/network/:userId', authenticateAdmin, async (req: any, res) => {
      try {
        const { userId } = req.params;
        const analysis = await analyzeNetwork(userId);
        res.json({ success: true, ...analysis });
      } catch (err: any) {
        res.status(500).json({ success: false, message: err.message });
      }
    });

    // GET /api/admin/fraud/review-queue
    app.get('/api/admin/fraud/review-queue', authenticateAdmin, async (req: any, res) => {
      try {
        const queue = await getReviewQueue();
        res.json({ success: true, queue });
      } catch (err: any) {
        res.status(500).json({ success: false, message: err.message });
      }
    });

    // GET /api/admin/fraud/moderation-logs
    app.get('/api/admin/fraud/moderation-logs', authenticateAdmin, async (req: any, res) => {
      try {
        const limit = parseInt(String(req.query.limit ?? '100'));
        const targetUserId = req.query.userId as string | undefined;
        const logs = await getModerationLogs(limit, targetUserId);
        res.json({ success: true, logs });
      } catch (err: any) {
        res.status(500).json({ success: false, message: err.message });
      }
    });

    // POST /api/admin/fraud/action
    // body: { userId, action, scope?, reason }
    // action: ban_user | ban_direct | ban_network | freeze | unfreeze | remove_earnings | restore | mark_review
    app.post('/api/admin/fraud/action', authenticateAdmin, async (req: any, res) => {
      try {
        const admin = req.user;
        const adminId = admin?.telegram_id || admin?.id || 'unknown';
        const adminName = admin?.username || admin?.firstName || 'Admin';
        const { userId, action, scope, reason } = req.body;

        if (!userId || !action || !reason) {
          return res.status(400).json({ success: false, message: 'userId, action, and reason are required' });
        }

        let result: any;

        switch (action) {
          case 'ban_user':
            result = await banUserFully(userId, reason, adminId, adminName);
            break;
          case 'ban_direct':
            result = await banWithScope(userId, 'direct', reason, adminId, adminName);
            break;
          case 'ban_network':
            result = await banWithScope(userId, 'network', reason, adminId, adminName);
            break;
          case 'freeze':
            result = await freezeUserRewards(userId, reason, adminId, adminName);
            break;
          case 'unfreeze':
            result = await unfreezeUserRewards(userId, reason, adminId, adminName);
            break;
          case 'remove_earnings':
            result = await removeReferralEarnings(userId, reason, adminId, adminName);
            break;
          case 'restore':
            result = await restoreAccount(userId, reason, adminId, adminName);
            break;
          case 'mark_review':
            result = await markUnderReview(userId, reason, adminId, adminName);
            break;
          default:
            return res.status(400).json({ success: false, message: `Unknown action: ${action}` });
        }

        res.json(result);
      } catch (err: any) {
        console.error('fraud/action error:', err);
        res.status(500).json({ success: false, message: err.message });
      }
    });
  }
  // ═══════════════════════════════════════════════════════════════════════════
  // END ANTI-FRAUD REFERRAL NETWORK
  // ═══════════════════════════════════════════════════════════════════════════


  // ── Twice-daily ad counter reset scheduler ───────────────────────────────────
  // Resets ads_watched_today, monetag_ads_watched_today, gigapub_ads_watched_today
  // for ALL users at 12:00 AM IST (18:30 UTC) and 12:00 PM IST (06:30 UTC).
  // Per-request reset logic above handles edge cases; this is the authoritative bulk reset.
  (function scheduleAdReset() {
    function nextResetTime(): Date {
      const now = new Date();
      // Candidate times today (UTC)
      const candidates = [
        new Date(now.getFullYear(), now.getMonth(), now.getDate()), // placeholder, set below
        new Date(now.getFullYear(), now.getMonth(), now.getDate()),
      ];
      candidates[0].setUTCHours(6, 30, 0, 0);
      candidates[1].setUTCHours(18, 30, 0, 0);
      const future = candidates.filter(d => d.getTime() > now.getTime()).sort((a, b) => a.getTime() - b.getTime());
      if (future.length > 0) return future[0];
      // Both already passed today — schedule for 06:30 UTC tomorrow
      const tomorrow = new Date(now);
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
      tomorrow.setUTCHours(6, 30, 0, 0);
      return tomorrow;
    }

    async function runReset() {
      try {
        await db.execute(sql`
          UPDATE users SET
            ads_watched_today         = 0,
            monetag_ads_watched_today = 0,
            gigapub_ads_watched_today = 0,
            uslads_ads_watched_today  = 0,
            updated_at                = NOW()
        `);
        console.log(`✅ [Ad Reset] Twice-daily ad counters reset at ${new Date().toISOString()} (12AM/12PM IST)`);
      } catch (err) {
        console.error('❌ [Ad Reset] Failed to reset ad counters:', err);
      }
      // Schedule the next one
      const next = nextResetTime();
      const delay = next.getTime() - Date.now();
      console.log(`⏰ [Ad Reset] Next reset scheduled at ${next.toISOString()} (in ${Math.round(delay / 60000)}m)`);
      setTimeout(runReset, delay);
    }

    const first = nextResetTime();
    const delay = first.getTime() - Date.now();
    console.log(`⏰ [Ad Reset] Twice-daily reset scheduler started. First reset at ${first.toISOString()} (in ${Math.round(delay / 60000)}m)`);
    setTimeout(runReset, delay);
  })();

  return httpServer;
}
