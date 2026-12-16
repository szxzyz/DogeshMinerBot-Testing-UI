import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './db';
import { achievementClaims, achievements, earnings, referrals, withdrawals } from '../shared/schema';
import { storage } from './storage';
import { consecutiveActiveDays, istDayKey } from './achievementUtils';

/**
 * Achievements are computed from verified server-side records only:
 * - ads_watched: one `earnings` row per genuinely completed ad (the ad
 *   session is atomically consumed before the row is written).
 * - tasks_completed: successful task reward rows in the ledger (a click's
 *   `claimed_at` is committed before the reward, so it is not proof alone).
 * - referrals: activated referral relationships.
 * - withdrawals: paid withdrawals only (payment reference + deducted).
 * - activity_streak_days: consecutive IST days with positive GRAM activity
 *   or a completed daily mission.
 */
export type AchievementMetric =
  | 'ads_watched'
  | 'tasks_completed'
  | 'referrals'
  | 'activity_streak_days'
  | 'withdrawals';

const AD_SOURCES = ['ad_watch', 'mission_ad'];
const TASK_SOURCES = [
  'task_completion', 'daily_task_completion', 'task_share', 'task_channel',
  'task_community', 'starter_task', 'gigapub_short_link',
];
const PAID_WITHDRAWAL_STATUSES = ['approved', 'paid', 'completed', 'success', 'successfull'];

export async function getActivityDayKeys(userId: string, executor: any = db): Promise<string[]> {
  const result = await executor.execute(sql`
    WITH days AS (
      SELECT DISTINCT TO_CHAR(created_at + INTERVAL '5 hours 30 minutes', 'YYYY-MM-DD') AS d
      FROM earnings
      WHERE user_id = ${userId} AND amount::numeric > 0 AND source <> 'withdrawal'
      UNION
      SELECT DISTINCT reset_date AS d
      FROM daily_missions
      WHERE user_id = ${userId} AND completed = true
    )
    SELECT d FROM days ORDER BY d DESC
  `);
  const rows: any[] = result?.rows ?? [];
  return rows.map((row) => String(row.d)).filter(Boolean);
}

export async function getMetricValue(userId: string, metric: string, executor: any = db): Promise<number> {
  switch (metric) {
    case 'ads_watched': {
      const [row] = await executor.select({ count: sql<number>`count(*)::int` }).from(earnings).where(and(
        eq(earnings.userId, userId),
        inArray(earnings.source, AD_SOURCES),
        eq(earnings.currency, 'GRAM'),
        sql`${earnings.amount} > 0`,
      ));
      return Number(row?.count || 0);
    }
    case 'tasks_completed': {
      const [row] = await executor.select({ count: sql<number>`count(*)::int` }).from(earnings).where(and(
        eq(earnings.userId, userId),
        inArray(earnings.source, TASK_SOURCES),
        sql`${earnings.amount} > 0`,
      ));
      return Number(row?.count || 0);
    }
    case 'referrals': {
      const [row] = await executor.select({ count: sql<number>`count(*)::int` }).from(referrals).where(and(
        eq(referrals.referrerId, userId),
        inArray(referrals.status, ['completed', 'active']),
      ));
      return Number(row?.count || 0);
    }
    case 'withdrawals': {
      const [row] = await executor.select({ count: sql<number>`count(*)::int` }).from(withdrawals).where(and(
        eq(withdrawals.userId, userId),
        eq(withdrawals.deducted, true),
        sql`NULLIF(TRIM(${withdrawals.transactionHash}), '') IS NOT NULL`,
        sql`LOWER(TRIM(CAST(${withdrawals.status} AS TEXT))) IN ('approved','paid','completed','success','successfull')`,
      ));
      return Number(row?.count || 0);
    }
    case 'activity_streak_days': {
      const dayKeys = await getActivityDayKeys(userId, executor);
      return consecutiveActiveDays(dayKeys, istDayKey());
    }
    default:
      return 0;
  }
}

async function getAchievementsEnabled(): Promise<boolean> {
  const value = await storage.getAppSetting('achievements_enabled', 'true');
  return value !== 'false';
}

export interface UserAchievement {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  metric: string;
  threshold: number;
  rewardGram: string;
  isActive: boolean;
  progress: number;
  unlocked: boolean;
  claimed: boolean;
  claimedAt: string | null;
  canClaim: boolean;
}

export async function getAchievementsForUser(userId: string): Promise<{ enabled: boolean; achievements: UserAchievement[] }> {
  const enabled = await getAchievementsEnabled();
  const catalog = await db.select().from(achievements).orderBy(asc(achievements.sortOrder), asc(achievements.id));
  const claims = await db.select().from(achievementClaims).where(eq(achievementClaims.userId, userId));
  const claimByAchievement = new Map(claims.map((claim) => [claim.achievementId, claim]));
  const metricCache = new Map<string, number>();
  const metric = async (name: string) => {
    if (!metricCache.has(name)) metricCache.set(name, await getMetricValue(userId, name));
    return metricCache.get(name)!;
  };
  const list: UserAchievement[] = [];
  for (const item of catalog) {
    const progress = await metric(item.metric);
    const claim = claimByAchievement.get(item.id);
    const reward = Number(item.rewardGram || 0);
    const unlocked = progress >= item.threshold;
    list.push({
      id: item.id,
      title: item.title,
      description: item.description,
      icon: item.icon,
      metric: item.metric,
      threshold: item.threshold,
      rewardGram: item.rewardGram,
      isActive: item.isActive,
      progress,
      unlocked,
      claimed: Boolean(claim),
      claimedAt: claim?.claimedAt ? new Date(claim.claimedAt).toISOString() : null,
      canClaim: Boolean(item.isActive) && unlocked && !claim && reward > 0,
    });
  }
  return { enabled, achievements: list };
}

export type ClaimResult =
  | { success: true; reward: number; achievementId: string }
  | { success: false; status: 400 | 404 | 409; message: string };

export async function claimAchievement(userId: string, achievementId: string): Promise<ClaimResult> {
  return await db.transaction(async (tx) => {
    const [item] = await tx.select().from(achievements).where(eq(achievements.id, achievementId)).limit(1).for('share');
    if (!item) return { success: false, status: 404, message: 'Achievement not found' };
    if (!item.isActive) return { success: false, status: 400, message: 'Achievement is not available' };
    const reward = Number(item.rewardGram || 0);
    if (!(reward > 0)) return { success: false, status: 400, message: 'Reward is not configured yet' };

    // Recompute from verified records inside the transaction.
    const progress = await getMetricValue(userId, item.metric, tx);
    if (progress < item.threshold) return { success: false, status: 400, message: 'Achievement not unlocked yet' };

    const [claim] = await tx.insert(achievementClaims).values({
      userId,
      achievementId: item.id,
      progressAtClaim: progress,
      rewardGram: reward.toFixed(8),
    }).onConflictDoNothing().returning({ id: achievementClaims.id });
    if (!claim) return { success: false, status: 409, message: 'Achievement already claimed' };

    // Same transaction: claim row + earnings ledger + transaction log + GRAM credit.
    await storage.addEarningInTx(tx, {
      userId,
      amount: reward.toFixed(8),
      source: 'achievement',
      description: `Achievement: ${item.title}`,
    });
    return { success: true, reward, achievementId: item.id };
  });
}
