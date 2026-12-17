import { db } from './db';
import { adminSettings } from '../shared/schema';
import { eq } from 'drizzle-orm';
import { config } from './config';

/**
 * Mandatory Telegram channel + payment-group membership.
 *
 * Membership is always verified server-side with the Telegram Bot API
 * (getChatMember) for each destination independently. The frontend only ever
 * receives the result; it can never assert membership itself.
 */

export type MembershipDestination = { joined: boolean; link: string; name: string };
export interface MembershipSnapshot {
  required: boolean;
  verification: 'ok' | 'unavailable';
  channel: MembershipDestination;
  group: MembershipDestination;
  retryAfterSeconds?: number;
  // Sanitized reason when verification failed (never contains credentials).
  failure?: 'invalid_user_id' | 'timeout' | 'network' | 'chat_not_found' | 'bot_not_admin' | 'telegram_error';
}

/**
 * The Telegram numeric user id for a request.
 *
 * NOTE: req.session.telegramUserId stores the *database* user id (a UUID),
 * not the Telegram id, so it must only be used when it is actually numeric.
 * The verified initData user and the persisted users.telegram_id are the
 * reliable sources.
 */
export function resolveTelegramUserId(req: any): string {
  const candidates = [
    req.user?.telegramUser?.id,
    req.user?.user?.telegram_id,
    req.session?.telegramUserId,
  ].map((value) => String(value ?? '').trim());
  return candidates.find((value) => /^\d{3,20}$/.test(value)) || '';
}

const CHANNEL = {
  id: config.telegram.membershipChannelId,
  link: config.telegram.membershipChannelUrl,
  name: 'Channel',
};
const GROUP = {
  id: config.telegram.membershipGroupId,
  link: config.telegram.membershipGroupUrl,
  name: 'Payment group',
};

// ── Setting (live, no restart needed) ─────────────────────────────────────
const SETTING_CACHE_MS = 5_000;
let settingCache: { value: boolean; at: number } | null = null;

export async function getMandatoryMembershipEnabled(force = false): Promise<boolean> {
  if (!force && settingCache && Date.now() - settingCache.at < SETTING_CACHE_MS) return settingCache.value;
  try {
    const [row] = await db.select({ v: adminSettings.settingValue }).from(adminSettings)
      .where(eq(adminSettings.settingKey, 'mandatory_membership_enabled')).limit(1);
    // Default OFF: membership is optional unless an admin enables it.
    const value = row ? String(row.v).trim() === 'true' : false;
    settingCache = { value, at: Date.now() };
    return value;
  } catch {
    // A database hiccup must not silently turn the requirement back on when
    // the default is off; reuse the last known value when available.
    return settingCache?.value ?? false;
  }
}

export function invalidateMembershipSettingCache(): void {
  settingCache = null;
}

// ── getChatMember ────────────────────────────────────────────────────────
type ChatMembership = { status: 'member' | 'not_member' | 'error'; detail?: string };

async function getChatMembership(chatId: string, userId: string): Promise<ChatMembership> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { status: 'error', detail: 'bot token not configured' };
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${encodeURIComponent(userId)}`,
      { signal: AbortSignal.timeout(8_000) },
    );
    if (res.status === 429 || res.status >= 500) return { status: 'error', detail: `HTTP ${res.status}` };
    const data: any = await res.json().catch(() => null);
    if (!data?.ok) {
      const description = String(data?.description || 'getChatMember failed');
      console.warn(`[membership] getChatMember failed for chat=${chatId}: ${description}`);
      // The user simply never joined: Telegram reports them as not found.
      if (/user not found|USER_NOT_PARTICIPANT|PARTICIPANT_ID_INVALID/i.test(description)) {
        return { status: 'not_member', detail: description };
      }
      return { status: 'error', detail: description };
    }
    const memberStatus = String(data.result?.status || '').toLowerCase();
    if (['creator', 'administrator', 'member'].includes(memberStatus)) return { status: 'member' };
    // "restricted" users can still be members of the chat.
    if (memberStatus === 'restricted' && data.result?.is_member === true) return { status: 'member' };
    if (['left', 'kicked'].includes(memberStatus)) return { status: 'not_member' };
    return { status: 'not_member', detail: `status ${memberStatus || 'unknown'}` };
  } catch (error: any) {
    return { status: 'error', detail: error?.name === 'TimeoutError' ? 'timeout' : 'network error' };
  }
}

// ── Per-user cache with revalidation ────────────────────────────────────
const MEMBER_TTL_MS = 120_000;
const NON_MEMBER_TTL_MS = 20_000;
const ERROR_TTL_MS = 10_000;
const cache = new Map<string, { snapshot: MembershipSnapshot; at: number }>();

function ttlFor(snapshot: MembershipSnapshot): number {
  if (snapshot.verification === 'unavailable') return ERROR_TTL_MS;
  return snapshot.channel.joined && snapshot.group.joined ? MEMBER_TTL_MS : NON_MEMBER_TTL_MS;
}

export async function getMembershipSnapshot(userId: string, options: { force?: boolean } = {}): Promise<MembershipSnapshot> {
  const required = await getMandatoryMembershipEnabled();
  const empty: MembershipSnapshot = {
    required,
    verification: 'ok',
    channel: { joined: false, link: CHANNEL.link, name: CHANNEL.name },
    group: { joined: false, link: GROUP.link, name: GROUP.name },
  };
  if (!required) return empty;
  if (!/^\d{3,20}$/.test(String(userId || ''))) {
    console.warn('[membership] no numeric Telegram user id available for this request');
    return { ...empty, verification: 'unavailable', failure: 'invalid_user_id' };
  }

  const cached = cache.get(userId);
  if (!options.force && cached && Date.now() - cached.at < ttlFor(cached.snapshot)) {
    return { ...cached.snapshot, required };
  }

  // Resolve a public @username from the configured t.me link, used only as
  // a fallback when the numeric chat id is unreachable (wrong id, bot not yet
  // aware of the chat, etc.). This never weakens the check itself.
  const usernameFromLink = (link: string): string | null => {
    try {
      const slug = new URL(link).pathname.replace(/^\/+/, '').split('/')[0];
      return slug ? `@${slug}` : null;
    } catch {
      return null;
    }
  };
  const checkDestination = async (destination: { id: string; link: string; name: string }): Promise<ChatMembership> => {
    // The numeric id and the public @username can resolve to different chats
    // if the id is wrong or stale. Query both and accept membership from
    // either; only report an error when both lookups fail.
    const username = usernameFromLink(destination.link);
    const [byId, byName] = await Promise.all([
      getChatMembership(destination.id, userId),
      username ? getChatMembership(username, userId) : Promise.resolve({ status: 'not_member' as const, detail: 'no username' }),
    ]);
    if (byId.status === 'member' || byName.status === 'member') return { status: 'member' };
    if (byId.status === 'error' && byName.status === 'error') return { status: 'error', detail: `id: ${byId.detail}; username: ${byName.detail}` };
    if (byId.status === 'error' || byName.status === 'error') {
      console.warn(`[membership] ${destination.name}: one lookup failed (id=${byId.status}/${byId.detail ?? ''} username=${byName.status}/${byName.detail ?? ''}) but the other resolved`);
    }
    return { status: 'not_member' };
  };

  // Both destinations are checked independently.
  const [channel, group] = await Promise.all([
    checkDestination(CHANNEL),
    checkDestination(GROUP),
  ]);
  const failed = [channel, group].some((result) => result.status === 'error');
  const classifyFailure = (detail?: string): NonNullable<MembershipSnapshot['failure']> => {
    const d = String(detail || '').toLowerCase();
    if (d.includes('timeout')) return 'timeout';
    if (d.includes('network')) return 'network';
    if (d.includes('chat not found') || d.includes('peer_id_invalid')) return 'chat_not_found';
    if (d.includes('admin') || d.includes('member list') || d.includes('not enough rights') || d.includes('chat_write_forbidden')) return 'bot_not_admin';
    return 'telegram_error';
  };
  const snapshot: MembershipSnapshot = {
    required,
    verification: failed ? 'unavailable' : 'ok',
    channel: { joined: channel.status === 'member', link: CHANNEL.link, name: CHANNEL.name },
    group: { joined: group.status === 'member', link: GROUP.link, name: GROUP.name },
  };
  if (failed) {
    // Do not cache a half-checked "joined" state; a retry must re-check.
    snapshot.retryAfterSeconds = 5;
    snapshot.failure = classifyFailure(channel.detail || group.detail);
    console.warn('[membership] verification unavailable', { failure: snapshot.failure, channel: channel.detail, group: group.detail });
  }
  cache.set(userId, { snapshot, at: Date.now() });
  return snapshot;
}

export function isMembershipExemptPath(path: string): boolean {
  return [
    '/api/auth', '/api/membership', '/api/check-membership', '/api/check-country',
    '/api/config', '/api/app-settings', '/api/public', '/api/admin',
    '/api/telegram', '/api/internal', '/api/cron', '/api/backup', '/api/health',
  ].some((prefix) => path.startsWith(prefix));
}
