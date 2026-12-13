/**
 * Extends express-session's SessionData with application-specific fields.
 * Import this file anywhere that reads/writes custom session properties.
 */
import "express-session";

declare module "express-session" {
  interface SessionData {
    /** Set to `true` once the user passes Cloudflare Turnstile. */
    turnstileVerified?: boolean;
    /** Unix timestamp (ms) when turnstileVerified was last set. */
    turnstileVerifiedAt?: number;
    /** Telegram user data stored by authenticateTelegram middleware. */
    user?: any;
    /** True when the session was created/refreshed from signed Telegram initData. */
    telegramVerified?: boolean;
    /** Unix timestamp (ms) of the last signed Telegram authentication. */
    telegramVerifiedAt?: number;
    /** Telegram auth_date from the signed initData used to create the session. */
    telegramAuthDate?: number | null;
    /** Telegram numeric id bound to the session. */
    telegramUserId?: string;
    /** CSRF token for double-submit protection on cookie-authenticated requests. */
    csrfToken?: string;
  }
}
