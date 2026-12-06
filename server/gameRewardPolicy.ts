import { getNextResetTime, getResetPeriodKey } from './resetPeriod';

export const MAX_GAME_SESSIONS_PER_RESET = 5;
export const GAME_REWARD_CAP_MILLI = 5;
export const GAME_REWARD_CAP_USD = '0.005';
export const MAX_GAME_DURATION_MS = 30 * 60_000;

export function rewardMilliForGameScore(score: number): number {
  if (score >= 750) return 15;
  if (score >= 500) return 10;
  if (score >= 250) return 5;
  if (score >= 100) return 2;
  if (score >= 50) return 1;
  return 0;
}

export function eligibleGameRewardMilli(baseMilli: number, dailyEarned: number): number {
  const earnedMilli = Math.round(dailyEarned * 1000);
  return Math.min(baseMilli, Math.max(0, GAME_REWARD_CAP_MILLI - earnedMilli));
}

export function currentGameResetPeriod(date: Date = new Date()): string {
  return getResetPeriodKey(date);
}

export function gameResetPeriodForStartedAt(value: Date | string): string {
  return getResetPeriodKey(value instanceof Date ? value : new Date(value));
}

export function gameResetPeriodStart(periodKey: string): Date {
  const match = /^(\d{4}-\d{2}-\d{2})-(AM|PM)$/.exec(periodKey);
  if (!match) throw new Error(`Invalid game reset period key: ${periodKey}`);
  const [year, month, day] = match[1].split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, match[2] === 'AM' ? 6 : 18, 30, 0, 0));
}

export function gameNextResetAt(date: Date = new Date()): string {
  return getNextResetTime(date).toISOString();
}

/**
 * Creates the shared per-user reset-period row and backfills current-period
 * session counts and game earnings once, so the stricter shared policy also
 * accounts for game activity from before this policy was deployed.
 * Caller must already hold a transaction and lock the user's row.
 */
export async function ensureGameRewardPeriod(client: any, userId: string, periodKey: string) {
  const inserted = await client.query(
    'INSERT INTO game_reward_periods (user_id, period_key) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING period_key',
    [userId, periodKey],
  );

  if (inserted.rowCount) {
    const start = gameResetPeriodStart(periodKey);
    const end = new Date(start.getTime() + 12 * 60 * 60 * 1000);
    const [sessions, earnings] = await Promise.all([
      client.query(`
        SELECT COUNT(*)::int AS sessions_used FROM (
          SELECT started_at FROM flappy_game_sessions WHERE user_id=$1 AND started_at >= $2 AND started_at < $3
          UNION ALL
          SELECT started_at FROM doodle_game_sessions WHERE user_id=$1 AND started_at >= $2 AND started_at < $3
        ) game_sessions
      `, [userId, start, end]),
      client.query(`
        SELECT COALESCE(SUM(amount),0)::numeric AS daily_earned
        FROM earnings
        WHERE user_id=$1 AND source IN ('flappy_game','doodle_jump') AND created_at >= $2 AND created_at < $3
      `, [userId, start, end]),
    ]);
    const used = Number(sessions.rows[0]?.sessions_used ?? 0);
    const earned = Math.min(GAME_REWARD_CAP_MILLI / 1000, Number(earnings.rows[0]?.daily_earned ?? 0));
    await client.query(
      'UPDATE game_reward_periods SET sessions_used=$3,daily_earned=$4::numeric,updated_at=NOW() WHERE user_id=$1 AND period_key=$2',
      [userId, periodKey, used, earned.toFixed(3)],
    );
  }

  const result = await client.query(
    'SELECT sessions_used,daily_earned::text AS daily_earned FROM game_reward_periods WHERE user_id=$1 AND period_key=$2 FOR UPDATE',
    [userId, periodKey],
  );
  return result.rows[0] as { sessions_used: number; daily_earned: string } | undefined;
}

export async function findPendingGameReward(client: any, userId: string) {
  const result = await client.query(`
    SELECT game_type, session_id, final_score, reward_amount::text AS reward_amount
    FROM (
      SELECT 'floppy'::text AS game_type, id AS session_id, final_score, reward_amount, completed_at
      FROM flappy_game_sessions WHERE user_id=$1 AND status='pending_claim'
      UNION ALL
      SELECT 'doodle'::text AS game_type, id AS session_id, final_score, reward_amount, completed_at
      FROM doodle_game_sessions WHERE user_id=$1 AND status='pending_claim'
    ) pending_games
    ORDER BY completed_at ASC NULLS FIRST
    LIMIT 1
  `, [userId]);
  const row = result.rows[0];
  return row ? {
    game: String(row.game_type),
    sessionId: String(row.session_id),
    score: Number(row.final_score ?? 0),
    reward: String(row.reward_amount ?? '0.000'),
  } : null;
}
