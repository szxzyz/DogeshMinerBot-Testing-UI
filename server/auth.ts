// Modern Telegram WebApp Authentication System
// Replaces legacy Replit OAuth with clean Telegram-only auth

import express, { type RequestHandler } from "express";
import session from "express-session";
import connectPg from "connect-pg-simple";
import crypto from "crypto";
import { storage } from "./storage";
import { pool } from "./db";
import { 
  validateDeviceAndDetectDuplicate, 
  banUserForMultipleAccounts,
  sendWarningToMainAccount,
  createBanLog,
  type DeviceInfo 
} from "./deviceTracking";
import { computeRiskScore, persistRiskScore, checkRateLimit, checkKnownBotSignature } from "./fraudDetection";
import { users } from "../shared/schema";
import { db } from "./db";
import { eq, sql } from "drizzle-orm";
import { verifyTelegramInitData, isRecentTimestamp } from "./securityUtils";
import { getMembershipSnapshot, isMembershipExemptPath } from './membership';

// One process-wide secret. If SESSION_SECRET is unset we still generate a
// random secret (which invalidates sessions on restart) but never a hardcoded
// credential; WebSocket tokens use the same secret.
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export function getSessionSecret(): string {
  return SESSION_SECRET;
}

// Helper to extract client IP from request. Express's `req.ip` honours the
// configured `trust proxy` setting; prefer it over manually trusting an
// attacker-supplied X-Forwarded-For header.
function getClientIP(req: any): string {
  if (typeof req.ip === 'string' && req.ip.trim()) return req.ip.trim();
  return req.socket?.remoteAddress || req.connection?.remoteAddress || 'unknown';
}

// Session configuration
export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week
  const pgStore = connectPg(session);
  
  // Configure session store using the same SSL-configured pool as the main database
  const sessionStore = new pgStore({
    pool: pool as any, // Reuse the SSL-configured pool from db.ts
    createTableIfMissing: false,
    ttl: Math.floor(sessionTtl / 1000), // TTL expects seconds, not milliseconds
    tableName: "sessions",
  });
  
  return session({
    secret: SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      // The API and the Mini App are served by the same Express process, so
      // SameSite=Lax is sufficient and blocks cross-site form POSTs. If a
      // deployment truly needs cross-site cookies it can opt in explicitly,
      // but CSRF middleware still validates Origin/Referer and requires an
      // un-forgeable custom header when the browser omits both.
      sameSite: (process.env.COOKIE_SAME_SITE === 'none' ? 'none' : 'lax') as 'none' | 'lax',
      maxAge: sessionTtl,
    },
  });
}

// Verify Telegram WebApp data integrity and freshness.
// `maxAgeSeconds` defaults to 24h for normal login; callers that protect
// high-risk admin actions pass a shorter window.
export function verifyTelegramWebAppData(
  initData: string,
  botToken: string,
  options: { maxAgeSeconds?: number } = {},
): { isValid: boolean; user?: any; authDate?: number } {
  const result = verifyTelegramInitData(initData, botToken, options);
  if (!result.isValid) {
    // Do not log the hash, initData body or user id here. The bot id (the
    // numeric prefix of the token) is not a secret and identifies which bot
    // the server is verifying against, so a token mismatch is diagnosable.
    const botId = String(botToken || '').split(':')[0] || 'unknown';
    console.warn(`❌ Telegram data verification failed: ${result.error || 'invalid'} (server bot id: ${botId})`
      + (result.error === 'invalid_hash' ? ' — initData was signed by a different bot than TELEGRAM_BOT_TOKEN' : ''));
    return { isValid: false };
  }
  return { isValid: true, user: result.user, authDate: result.authDate };
}

/**
 * Mark the server-side session as having been created from verified Telegram
 * initData. Sensitive middleware can then distinguish a real Telegram session
 * from any future cookie-only auth path.
 */
export function markSessionTelegramVerified(req: any, userId: string, authDate?: number): void {
  if (!req?.session) return;
  req.session.telegramVerified = true;
  req.session.telegramVerifiedAt = Date.now();
  req.session.telegramAuthDate = authDate ?? null;
  req.session.telegramUserId = String(userId);
}

export function isSessionTelegramVerified(req: any): boolean {
  if (!req?.session) return false;
  return req.session.telegramVerified === true ||
    Boolean(req.session?.user?.telegramUser) ||
    Boolean(req.user?.telegramUser);
}

/**
 * Persist the authenticated user in the server-side session.
 *
 * The session id is regenerated whenever the authenticated account changes (or
 * when no session existed) to prevent session fixation. Reconnects for the same
 * account keep their id so an open WebSocket is not invalidated by each API
 * request carrying initData.
 */
export async function establishAuthenticatedSession(
  req: any,
  userContext: any,
  authDate?: number,
): Promise<void> {
  const nextUserId = userContext?.user?.id;
  const currentUserId = req.session?.user?.user?.id;
  const shouldRegenerate = Boolean(nextUserId) && nextUserId !== currentUserId;

  if (shouldRegenerate) {
    await new Promise<void>((resolve, reject) => {
      req.session.regenerate((error: Error | null) => (error ? reject(error) : resolve()));
    });
  }

  req.user = userContext;
  req.session.user = userContext;
  markSessionTelegramVerified(req, String(nextUserId || userContext?.telegramUser?.id || ""), authDate);
  await new Promise<void>((resolve, reject) => {
    req.session.save((error: Error | null) => (error ? reject(error) : resolve()));
  });
}

/**
 * Middleware for value-moving actions. Requires proof that the current request
 * was authenticated by signed Telegram data (header HMAC or a session created
 * from it) within STEP_UP_MAX_AGE_MS.
 */
export const requireRecentTelegramAuth: RequestHandler = (req: any, res, next) => {
  try {
    const maxAgeMs = 24 * 60 * 60 * 1000;
    const headerData = req.headers["x-telegram-data"];
    if (typeof headerData === "string" && headerData) {
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (botToken) {
        const result = verifyTelegramInitData(headerData, botToken, { maxAgeSeconds: maxAgeMs / 1000 });
        const requestUserId = req.user?.user?.id ?? req.session?.user?.user?.id;
        const requestTelegramId = String(req.user?.user?.telegram_id ?? req.user?.telegramUser?.id ?? "");
        if (
          result.isValid &&
          result.user &&
          requestUserId &&
          requestTelegramId &&
          String(result.user.id) === requestTelegramId &&
          isRecentTimestamp((result.authDate || 0) * 1000, maxAgeMs)
        ) {
          req.telegramAuthFreshAt = Date.now();
          return next();
        }
      }
    }

    if (
      isSessionTelegramVerified(req) &&
      isRecentTimestamp(req.session?.telegramVerifiedAt, maxAgeMs)
    ) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: "Please reopen the app from Telegram to verify this action.",
      errorType: "step_up_required",
      error_code: "STEP_UP_REQUIRED",
    });
  } catch {
    return res.status(403).json({
      success: false,
      message: "Please reopen the app from Telegram to verify this action.",
      errorType: "step_up_required",
      error_code: "STEP_UP_REQUIRED",
    });
  }
};

// Modern Telegram authentication middleware
const authenticateTelegramBase: RequestHandler = async (req: any, res, next) => {
  try {
    const telegramData = req.headers['x-telegram-data'] || req.query.tgData;
    
    // Extract device tracking information
    const deviceId = req.headers['x-device-id'] as string;
    const deviceFingerprint = req.headers['x-device-fingerprint'];
    const clientIP = getClientIP(req);
    const userAgent = req.headers['user-agent'] as string;
    const appVersion = req.headers['x-app-version'] as string;
    
    // Build comprehensive device info for tracking
    let deviceInfo: DeviceInfo | null = null;
    if (deviceId || clientIP !== 'unknown') {
      let fingerprint: any = null;
      try {
        fingerprint = deviceFingerprint ? JSON.parse(deviceFingerprint as string) : {
          userAgent: userAgent,
          platform: req.headers['sec-ch-ua-platform'],
        };
      } catch (e) {
        fingerprint = { userAgent };
      }
      
      deviceInfo = {
        deviceId: deviceId || `ip_${clientIP}`,
        fingerprint,
        ip: clientIP,
        userAgent,
      };
    }

    // ── Known-bot signature — hard block, checked before EVERYTHING else ────
    // Placed here (not further down) so it can never be skipped by the
    // session-reuse shortcut, the dev-mode bypass, or the "same device,
    // different account → redirect to primary" logic below, all of which
    // return/next() early and would otherwise let a matching request through
    // without ever reaching the risk-scoring block.
    {
      const knownBot = checkKnownBotSignature(deviceInfo?.deviceId, deviceInfo?.fingerprint);
      if (knownBot.isKnownBot) {
        console.log(`🚫 Blocked at auth entry — known bot signature: ${knownBot.label} (deviceId=${deviceInfo?.deviceId})`);
        // Fire-and-forget: ban every existing account already using this
        // device/fingerprint, not just whichever one is logging in right now.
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
              WHERE device_id = ${deviceInfo?.deviceId}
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

    // Check for existing session first (before requiring Telegram data)
    if (!telegramData && req.session?.user?.user?.id) {
      console.log('🔄 Using existing session for user:', req.session.user.user.id);
      req.user = req.session.user;
      if (isSessionTelegramVerified(req)) {
        req.telegramAuthFreshAt = req.session.telegramVerifiedAt || null;
      }
      return next();
    }
    
    // Development mode - allow test users ONLY when TELEGRAM_BOT_TOKEN is not configured.
    // IMPORTANT: REPL_ID is NOT used here. Even on Replit, if the bot token is set this
    // bypass is disabled so production deployments are always fully authenticated.
    if (!telegramData && process.env.NODE_ENV === 'development' && !process.env.TELEGRAM_BOT_TOKEN) {
      console.log('🔧 Development mode (no bot token): Using test user authentication');
      
      const devAdminId = (process.env.DEV_ADMIN_ID || process.env.TELEGRAM_ADMIN_IDS || process.env.TELEGRAM_ADMIN_ID || '').split(',')[0].trim();
      const testUser = {
        id: devAdminId,
        username: 'testuser',
        first_name: 'Test',
        last_name: 'User'
      };
      
      const testUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
      
      const { user: upsertedUser } = await storage.upsertUser({
        id: testUserId,
        email: `${testUser.username}@telegram.user`,
        firstName: testUser.first_name,
        lastName: testUser.last_name,
        username: testUser.username,
        telegram_id: testUser.id.toString(),
        personalCode: testUser.username || testUser.id.toString(),
        totalEarnings: '0',
        adsWatched: 0,
        dailyAdsWatched: 0,
        dailyEarnings: '0',
        level: 1,
        flagged: false,
        banned: false,
        referralCode: 'ff0269235650', // Use migrated test user code
      });
      
      // Ensure test user has referral code
      if (!upsertedUser.referralCode) {
        await storage.generateReferralCode(upsertedUser.id);
      }
      
      const testContext = {
        telegramUser: { ...testUser, id: testUserId },
        user: upsertedUser
      };
      await establishAuthenticatedSession(req, testContext, Math.floor(Date.now() / 1000));
      return next();
    }
    
    if (!telegramData) {
      return res.status(401).json({ 
        message: "Authentication required. Please open this app from your Telegram app to continue.",
        telegram_required: true,
        error_code: "NO_TELEGRAM_DATA"
      });
    }
    
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      console.error('❌ TELEGRAM_BOT_TOKEN not configured');
      return res.status(500).json({ 
        message: "Service temporarily unavailable. Please try again later.",
        error_code: "AUTH_SERVICE_ERROR"
      });
    }
    
    // Verify Telegram data integrity and freshness
    const { isValid, user: telegramUser, authDate } = verifyTelegramWebAppData(telegramData, botToken);
    
    if (!isValid || !telegramUser) {
      console.log('❌ Authentication failed - invalid Telegram data');
      return res.status(401).json({ 
        message: "Authentication failed. Please restart the app from Telegram and try again.",
        error_code: "INVALID_AUTH_DATA"
      });
    }
    
    if (deviceInfo) {
      const deviceValidation = await validateDeviceAndDetectDuplicate(
        telegramUser.id.toString(),
        deviceInfo
      );
      
      // Same device, different Telegram account → seamlessly load the original/primary account.
      // We never ban for this — just redirect to their real account.
      if (deviceValidation.redirectToPrimary && deviceValidation.primaryAccountId) {
        try {
          const [primaryUser] = await db.select().from(users).where(eq(users.id, deviceValidation.primaryAccountId));
          if (primaryUser && !primaryUser.banned) {
            console.log(`🔄 Same-device login: serving primary account ${primaryUser.id} instead of new Telegram ${telegramUser.id}`);
            // Update last login tracking for the primary account
            await db.update(users).set({
              lastLoginAt: new Date(),
              lastLoginIp: clientIP,
              lastLoginUserAgent: userAgent,
            }).where(eq(users.id, primaryUser.id));

            // Keep the original account visible, but retain a server-side
            // marker so the secondary Telegram account cannot withdraw from
            // the primary account's balance.
            const primaryContext = {
              telegramUser,
              user: primaryUser,
              secondaryAccountBlocked: true,
              primaryAccountName: primaryUser.firstName || primaryUser.username || 'your primary account',
              primaryTelegramId: primaryUser.telegram_id,
            };
            await establishAuthenticatedSession(req, primaryContext, authDate);
            return next();
          }
        } catch (e) {
          console.error('⚠️ Failed to load primary account, falling through to normal login:', e);
        }
      }

      // Hard ban only if the account itself is explicitly flagged (manual admin ban).
      // Automated device-conflict bans are disabled in favour of account recovery above.
      if (deviceValidation.shouldBan) {
        const existingUser = await storage.getUserByTelegramId(telegramUser.id.toString());
        if (existingUser?.banned) {
          console.log(`🚫 Manually-banned account attempted login: ${existingUser.id}`);
          return res.status(403).json({
            banned: true,
            message: `Your account has been banned.${process.env.SUPPORT_BOT_LINK ? ` Contact support: ${process.env.SUPPORT_BOT_LINK}` : ''}`,
            reason: existingUser.bannedReason || "Account banned"
          });
        }
      }
    }
    
    // Get or create user in database using Telegram-specific method
    const { user: upsertedUser, isNewUser } = await storage.upsertTelegramUser(telegramUser.id.toString(), {
      email: `${telegramUser.username || telegramUser.id}@telegram.user`,
      firstName: telegramUser.first_name,
      lastName: telegramUser.last_name,
      username: telegramUser.username,
      profileImageUrl: telegramUser.photo_url || '',
      personalCode: telegramUser.username || telegramUser.id.toString(),
      totalEarnings: '0',
      adsWatched: 0,
      dailyAdsWatched: 0,
      dailyEarnings: '0',
      level: 1,
      flagged: false,
      banned: false,
      referralCode: '',
      ...(deviceInfo ? {
        deviceId: deviceInfo.deviceId,
        deviceFingerprint: deviceInfo.fingerprint || null,
        platform: (deviceInfo.fingerprint as any)?.platform || null,
      } : {}),
    } as any);
    
    // CRITICAL: Check if returning user is already banned
    if (upsertedUser.banned) {
      console.log(`🚫 Banned user attempted login: ${upsertedUser.id} (Telegram: ${telegramUser.id})`);
      return res.status(403).json({ 
        banned: true,
        message: `Your account has been banned due to suspicious multi-account activity.${process.env.SUPPORT_BOT_LINK ? ` Contact support: ${process.env.SUPPORT_BOT_LINK}` : ''}`,
        reason: upsertedUser.bannedReason || "Account banned"
      });
    }
    
    // Update user tracking data on every login (IP, user agent, app version, etc.)
    try {
      const trackingDeviceId = deviceId || deviceInfo?.deviceId;
      await db.update(users).set({
        lastLoginAt: new Date(),
        lastLoginIp: clientIP,
        lastLoginUserAgent: userAgent,
        lastLoginDevice: trackingDeviceId,
        deviceId: trackingDeviceId || undefined,
        isPrimaryAccount: true,
        appVersion: appVersion || undefined,
        browserFingerprint: deviceInfo?.fingerprint ? JSON.stringify(deviceInfo.fingerprint) : undefined,
        updatedAt: new Date(),
      }).where(eq(users.id, upsertedUser.id));
      console.log(`📍 Updated tracking data for user ${upsertedUser.id}: IP=${clientIP}`);
    } catch (trackingError) {
      console.error('⚠️ Failed to update user tracking data:', trackingError);
    }

    // ── Risk scoring (non-blocking, fire-and-forget) ──────────────────────
    // Compute and persist a risk score for every login. Does NOT ban.
    // Only used for admin visibility and flagging (score >= 56).
    setImmediate(async () => {
      try {
        // Rate-limit guard: skip scoring if user is hammering the auth endpoint
        if (checkRateLimit(`auth:${upsertedUser.id}`, 20)) return;

        const riskResult = await computeRiskScore({
          telegramId: telegramUser.id.toString(),
          userId: upsertedUser.id,
          deviceId: deviceInfo?.deviceId,
          fingerprint: deviceInfo?.fingerprint,
          ip: clientIP,
          userAgent,
          initData: telegramData as string,
          appVersion: appVersion || null,
          includeBehavior: false, // behavior analysis only at ad-watch time
        });

        await persistRiskScore(upsertedUser.id, riskResult);

        if (riskResult.level !== 'LOW') {
          console.log(`⚠️ Login risk [${riskResult.level}] score=${riskResult.score} user=${upsertedUser.id} platform=${riskResult.platformInfo.platform}`);
        }

        // Known-bot signature is a deterministic match (not a combined heuristic
        // that could false-positive on a legitimate user), so ban immediately
        // instead of waiting for manual review.
        const knownBotSignal = riskResult.signals.find((s) => s.startsWith('Known bot signature matched'));
        if (knownBotSignal) {
          await db.update(users).set({
            banned: true,
            bannedReason: knownBotSignal,
            updatedAt: new Date(),
          }).where(eq(users.id, upsertedUser.id));
          console.log(`🚫 Auto-banned user ${upsertedUser.id}: ${knownBotSignal}`);
        }
      } catch (riskErr) {
        // Never let risk scoring break auth
        console.error('⚠️ Risk scoring failed (non-critical):', riskErr);
      }
    });
    // ─────────────────────────────────────────────────────────────────────
    
    // Send welcome message for new users with referral code
    if (isNewUser) {
      try {
        const { sendWelcomeMessage } = await import('./telegram');
        await sendWelcomeMessage(telegramUser.id.toString());
      } catch (error) {
        console.error('❌ Failed to send welcome message:', error);
      }
    }
    
    const userContext = {
      telegramUser,
      user: upsertedUser
    };

    // Persist the authenticated account. Reusing an existing session for the
    // same account keeps its id; a new/different account regenerates it.
    await establishAuthenticatedSession(req, userContext, authDate);

    next();
  } catch (error) {
    console.error("❌ Telegram authentication error:", error);
    if (!res.headersSent) {
      res.status(503).json({
        message: "Database temporarily unavailable. Please try again in a moment.",
        error_code: "DATABASE_UNAVAILABLE",
      });
    }
  }
};

// Membership gate wraps the base Telegram authentication: after a user is
// authenticated, mandatory channel + payment-group membership is enforced
// server-side for every non-exempt API.
export const authenticateTelegram: RequestHandler = (req: any, res, next) => {
  authenticateTelegramBase(req, res, async (error?: any) => {
    if (error) return next(error);
    if (isMembershipExemptPath(String(req.path || ''))) return next();
    // Local development without a bot token cannot query Telegram.
    if (process.env.NODE_ENV === 'development' && !process.env.TELEGRAM_BOT_TOKEN) return next();
    try {
      const telegramUserId = String(
        req.session?.telegramUserId
        || req.user?.telegramUser?.id
        || req.user?.user?.telegram_id
        || '',
      );
      if (!telegramUserId) return next();
      const snapshot = await getMembershipSnapshot(telegramUserId);
      if (snapshot.verification === 'unavailable') {
        return res.status(503).json({
          success: false,
          errorType: 'membership_verification_unavailable',
          retry: true,
          message: 'Membership could not be verified right now. Please retry.',
        });
      }
      if (!snapshot.required || (snapshot.channel.joined && snapshot.group.joined)) return next();
      return res.status(403).json({
        success: false,
        errorType: 'membership_required',
        membership: snapshot,
        message: 'Join the official channel and payment group to continue.',
      });
    } catch (gateError) {
      console.error('Membership gate error:', gateError);
      return res.status(503).json({ success: false, errorType: 'membership_verification_unavailable', retry: true });
    }
  });
};

// Setup modern authentication system
export async function setupAuth(app: express.Express) {
  app.set("trust proxy", 1);
  app.use(getSession());
  
  console.log('✅ Modern Telegram WebApp authentication configured');
  
  // Clean auth routes
  app.get("/api/login", (req, res) => {
    res.json({ 
      message: "Please use Telegram WebApp authentication",
      telegram_required: true 
    });
  });
  
  app.get("/api/logout", (req, res) => {
    req.session.destroy(() => {
      res.json({ message: "Logged out successfully" });
    });
  });
}

// Simple authentication check middleware - also populates user from session
export const requireAuth: RequestHandler = (req: any, res, next) => {
  // Try to get user from req.user first, then from session
  if (!req.user && req.session?.user) {
    req.user = req.session.user;
  }
  
  if (!req.user || !req.user.user) {
    return res.status(401).json({ 
      message: "Authentication required. Please use Telegram WebApp.",
      telegram_required: true 
    });
  }
  next();
};

// optionalAuth is DEPRECATED and intentionally broken to fail-closed.
// All previously "optional" routes now use authenticateTelegram directly.
// Kept here only so old imports don't crash — it always returns 401.
export const optionalAuth: RequestHandler = (req: any, res, _next) => {
  console.error(`⚠️ [SECURITY] optionalAuth called on ${req.method} ${req.path} — this middleware is deprecated. Route must use authenticateTelegram instead.`);
  return res.status(401).json({
    success: false,
    message: "Authentication required.",
    errorType: "auth_required",
    telegram_required: true,
  });
};
