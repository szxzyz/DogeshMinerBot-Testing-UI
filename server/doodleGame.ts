import type { Express } from 'express';
import crypto from 'crypto';
import { pool } from './db';
import { authenticateTelegram } from './auth';
import { adWatchRateLimit } from './securityMiddleware';
import { milliUsd } from './flappyRewards';
import {
  currentGameResetPeriod, eligibleGameRewardMilli, ensureGameRewardPeriod,
  findPendingGameReward, gameNextResetAt, gameResetPeriodForStartedAt,
  GAME_REWARD_CAP_MILLI, GAME_REWARD_CAP_USD, MAX_GAME_DURATION_MS,
  MAX_GAME_SESSIONS_PER_RESET, rewardMilliForGameScore,
} from './gameRewardPolicy';

const AD_SESSION_MAX_AGE_MS = 15 * 60_000;
const todayUtc = () => new Date().toISOString().slice(0, 10);
const gameName = (game: string) => game === 'doodle' ? 'Doodle Jump' : 'Floppy Santa';

async function readStatus(userId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
    const periodKey = currentGameResetPeriod();
    const daily = await ensureGameRewardPeriod(client, userId, periodKey);
    const [user, pendingGameReward] = await Promise.all([
      client.query('SELECT COALESCE(usd_balance,0)::text AS usd_balance FROM users WHERE id=$1', [userId]),
      findPendingGameReward(client, userId),
    ]);
    await client.query('COMMIT');
    const sessionsUsed = Number(daily?.sessions_used ?? 0);
    const dailyEarned = Number(daily?.daily_earned ?? 0);
    const capReached = dailyEarned >= GAME_REWARD_CAP_MILLI / 1000;
    return {
      periodKey, nextResetAt: gameNextResetAt(), sessionsUsed,
      sessionsRemaining: capReached ? 0 : Math.max(0, MAX_GAME_SESSIONS_PER_RESET - sessionsUsed),
      maxDailySessions: MAX_GAME_SESSIONS_PER_RESET,
      dailyEarned: String(daily?.daily_earned ?? '0.000'),
      dailyLimit: GAME_REWARD_CAP_USD,
      usdBalance: String(user.rows[0]?.usd_balance ?? '0'), pendingGameReward,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

async function currentBalance(client: any, userId: string): Promise<string> {
  const result = await client.query('SELECT COALESCE(usd_balance,0)::text AS balance FROM users WHERE id=$1', [userId]);
  return String(result.rows[0]?.balance ?? '0');
}

export function registerDoodleGameRoutes(app: Express) {
  app.get('/api/game/doodle/status', authenticateTelegram, async (req: any, res) => {
    try { return res.json({ success: true, ...(await readStatus(String(req.user.user.id))) }); }
    catch (error) {
      console.error('Doodle status failed:', error);
      return res.status(500).json({ success: false, message: 'Unable to load Doodle Jump status.' });
    }
  });

  app.get('/api/game/doodle/claims', authenticateTelegram, async (req: any, res) => {
    try {
      const userId = String(req.user.user.id);
      const result = await pool.query(`
        SELECT s.id AS "sessionId", s.game_date::text AS "gameDate", s.final_score AS score,
          s.base_reward_amount::text AS "baseReward", s.reward_amount::text AS reward
        FROM doodle_game_sessions s
        WHERE s.user_id=$1 AND s.status='pending_claim'
        ORDER BY s.completed_at ASC NULLS FIRST
      `, [userId]);
      return res.json({ success: true, claims: result.rows });
    } catch (error) {
      console.error('Doodle pending claims failed:', error);
      return res.status(500).json({ success: false, message: 'Unable to load pending Doodle rewards.' });
    }
  });

  app.post('/api/game/doodle/start', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    const userId = String(req.user.user.id);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
      const pending = await findPendingGameReward(client, userId);
      if (pending) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          success: false, errorType: 'claim_pending',
          message: `Claim your pending ${gameName(pending.game)} reward before starting another game.`,
          ...(await readStatus(userId)),
          pendingGameReward: pending,
        });
      }
      const periodKey = currentGameResetPeriod();
      const daily = await ensureGameRewardPeriod(client, userId, periodKey);
      const used = Number(daily?.sessions_used ?? 0);
      if (used >= MAX_GAME_SESSIONS_PER_RESET || Number(daily?.daily_earned ?? 0) >= GAME_REWARD_CAP_MILLI / 1000) {
        await client.query('COMMIT');
        return res.status(429).json({
          success: false,
          errorType: used >= MAX_GAME_SESSIONS_PER_RESET ? 'sessions_exhausted' : 'daily_cap_reached',
          message: used >= MAX_GAME_SESSIONS_PER_RESET
            ? 'All 5 game sessions for this reset period are used. Try again after the app reset timer.'
            : 'The $0.005 game reward cap is reached. Games unlock after the app reset timer.',
          ...(await readStatus(userId)),
        });
      }
      const day = todayUtc();
      await client.query('INSERT INTO doodle_game_daily (user_id,game_date) VALUES ($1,$2::date) ON CONFLICT DO NOTHING', [userId, day]);
      const sessionId = crypto.randomUUID();
      await client.query(
        "INSERT INTO doodle_game_sessions (id,user_id,game_date,status,started_at,reset_period_key) VALUES ($1,$2,$3::date,'playing',NOW(),$4)",
        [sessionId, userId, day, periodKey],
      );
      await client.query('UPDATE game_reward_periods SET sessions_used=sessions_used+1,updated_at=NOW() WHERE user_id=$1 AND period_key=$2', [userId, periodKey]);
      await client.query('COMMIT');
      return res.json({ success: true, sessionId, ...(await readStatus(userId)) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Doodle game start failed:', error);
      return res.status(500).json({ success: false, message: 'Could not start a Doodle Jump session.' });
    } finally { client.release(); }
  });

  app.post('/api/game/doodle/finish', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    const userId = String(req.user.user.id);
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const score = Number(req.body?.score);
    const durationMs = Number(req.body?.durationMs);
    if (!sessionId || sessionId.length > 80 || !Number.isSafeInteger(score) || score < 0 || score > 10000 || !Number.isFinite(durationMs) || durationMs < 0) {
      return res.status(400).json({ success: false, message: 'Invalid final Doodle Jump result.' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
      const sessionResult = await client.query('SELECT * FROM doodle_game_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [sessionId, userId]);
      const game = sessionResult.rows[0];
      if (!game) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Doodle game session was not found.' }); }
      if (game.status === 'pending_claim' || game.status === 'completed') {
        const balance = await currentBalance(client, userId);
        const best = await client.query('SELECT COALESCE(MAX(final_score),0) AS best_score FROM doodle_game_sessions WHERE user_id=$1 AND final_score IS NOT NULL', [userId]);
        const currentPeriod = await ensureGameRewardPeriod(client, userId, currentGameResetPeriod());
        await client.query('COMMIT');
        const sessionsRemaining = Number(currentPeriod?.daily_earned ?? 0) >= GAME_REWARD_CAP_MILLI / 1000 ? 0 : Math.max(0, MAX_GAME_SESSIONS_PER_RESET - Number(currentPeriod?.sessions_used ?? 0));
        return res.json({ success: true, duplicate: true, claimRequired: game.status === 'pending_claim', finalScore: game.final_score, bestScore: Number(best.rows[0]?.best_score ?? 0), baseReward: String(game.base_reward_amount ?? '0.000'), reward: String(game.reward_amount ?? '0.000'), dailyEarned: String(game.daily_earned_after ?? '0.000'), dailyLimit: GAME_REWARD_CAP_USD, usdBalance: balance, sessionsRemaining });
      }
      if (game.status !== 'playing') { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'Doodle game session is no longer active.' }); }
      const actualDuration = Date.now() - new Date(game.started_at).getTime();
      if (actualDuration < 1200 || actualDuration > MAX_GAME_DURATION_MS || Math.abs(actualDuration - durationMs) > 120_000) {
        await client.query('ROLLBACK'); return res.status(400).json({ success: false, errorType: 'invalid_duration', message: 'The Doodle Jump result did not pass time validation.' });
      }
      const maxPlausibleScore = Math.max(0, Math.floor((actualDuration - 900) / 380));
      if (score > maxPlausibleScore) {
        await client.query('ROLLBACK'); return res.status(400).json({ success: false, errorType: 'implausible_score', message: 'The final score did not pass server validation.' });
      }
      const periodKey = game.reset_period_key || gameResetPeriodForStartedAt(game.started_at);
      const daily = await ensureGameRewardPeriod(client, userId, periodKey);
      if (!daily) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'The game reset-period record is missing.' }); }
      const baseMilli = rewardMilliForGameScore(score);
      const rewardMilli = eligibleGameRewardMilli(baseMilli, Number(daily.daily_earned));
      const newStatus = rewardMilli > 0 ? 'pending_claim' : 'completed';
      await client.query(
        'UPDATE doodle_game_sessions SET status=$2,final_score=$3,base_reward_amount=$4::numeric,reward_amount=$5::numeric,daily_earned_after=$6::numeric,duration_ms=$7,completed_at=NOW(),reset_period_key=$8 WHERE id=$1',
        [sessionId, newStatus, score, milliUsd(baseMilli), milliUsd(rewardMilli), String(daily.daily_earned), Math.round(actualDuration), periodKey],
      );
      const balance = await currentBalance(client, userId);
      const best = await client.query('SELECT COALESCE(MAX(final_score),0) AS best_score FROM doodle_game_sessions WHERE user_id=$1 AND final_score IS NOT NULL', [userId]);
      const currentPeriod = await ensureGameRewardPeriod(client, userId, currentGameResetPeriod());
      await client.query('COMMIT');
      const sessionsRemaining = Number(currentPeriod?.daily_earned ?? 0) >= GAME_REWARD_CAP_MILLI / 1000 ? 0 : Math.max(0, MAX_GAME_SESSIONS_PER_RESET - Number(currentPeriod?.sessions_used ?? 0));
      return res.json({
        success: true, claimRequired: rewardMilli > 0, finalScore: score,
        bestScore: Number(best.rows[0]?.best_score ?? 0), baseReward: milliUsd(baseMilli),
        reward: milliUsd(rewardMilli), dailyEarned: String(daily.daily_earned),
        dailyLimit: GAME_REWARD_CAP_USD,
        sessionsRemaining,
        usdBalance: balance,
        pendingGameReward: rewardMilli > 0 ? { game: 'doodle', sessionId, score, reward: milliUsd(rewardMilli) } : null,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Doodle score verification failed:', error);
      return res.status(500).json({ success: false, message: 'Could not verify this Doodle Jump result.' });
    } finally { client.release(); }
  });

  app.post('/api/game/doodle/claim', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    const userId = String(req.user.user.id);
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const adSessionId = typeof req.body?.adSessionId === 'string' ? req.body.adSessionId : '';
    if (!sessionId || sessionId.length > 80 || !adSessionId || adSessionId.length > 180) {
      return res.status(400).json({ success: false, message: 'Invalid Doodle reward claim.' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
      const sessionResult = await client.query('SELECT * FROM doodle_game_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [sessionId, userId]);
      const game = sessionResult.rows[0];
      if (!game) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Doodle reward was not found.' }); }
      if (game.status === 'completed') {
        const balance = await currentBalance(client, userId);
        const currentPeriod = await ensureGameRewardPeriod(client, userId, currentGameResetPeriod());
        await client.query('COMMIT');
        const sessionsRemaining = Number(currentPeriod?.daily_earned ?? 0) >= GAME_REWARD_CAP_MILLI / 1000 ? 0 : Math.max(0, MAX_GAME_SESSIONS_PER_RESET - Number(currentPeriod?.sessions_used ?? 0));
        return res.json({ success: true, duplicate: true, reward: String(game.reward_amount ?? '0.000'), usdBalance: balance, dailyEarned: String(game.daily_earned_after ?? '0.000'), dailyLimit: GAME_REWARD_CAP_USD, sessionsRemaining });
      }
      if (game.status !== 'pending_claim') { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'This Doodle reward is not ready to claim.' }); }
      const periodKey = game.reset_period_key || gameResetPeriodForStartedAt(game.started_at);
      const daily = await ensureGameRewardPeriod(client, userId, periodKey);
      if (!daily) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'The game reset-period record is missing.' }); }
      const rewardMilli = eligibleGameRewardMilli(rewardMilliForGameScore(Number(game.final_score)), Number(daily.daily_earned));
      if (rewardMilli <= 0) {
        await client.query("UPDATE doodle_game_sessions SET status='completed',reward_amount=0,daily_earned_after=$2::numeric,completed_at=NOW() WHERE id=$1", [sessionId, String(daily.daily_earned)]);
        await client.query("UPDATE ad_sessions SET status='failed',used_at=NOW() WHERE id=$1 AND user_id=$2 AND context='doodle_reward_claim' AND status='pending'", [adSessionId, userId]);
        const balance = await currentBalance(client, userId);
        const currentPeriod = await ensureGameRewardPeriod(client, userId, currentGameResetPeriod());
        await client.query('COMMIT');
        const sessionsRemaining = Number(currentPeriod?.daily_earned ?? 0) >= GAME_REWARD_CAP_MILLI / 1000 ? 0 : Math.max(0, MAX_GAME_SESSIONS_PER_RESET - Number(currentPeriod?.sessions_used ?? 0));
        return res.json({ success: true, reward: '0.000', capReached: true, dailyEarned: String(daily.daily_earned), dailyLimit: GAME_REWARD_CAP_USD, usdBalance: balance, sessionsRemaining });
      }
      const adResult = await client.query('SELECT id,user_id,context,ad_type,status,registered_at FROM ad_sessions WHERE id=$1 FOR UPDATE', [adSessionId]);
      const ad = adResult.rows[0];
      if (!ad || ad.user_id !== userId || ad.context !== 'doodle_reward_claim' || ad.ad_type !== 'adsgram' || ad.status !== 'pending') {
        await client.query('ROLLBACK'); return res.status(400).json({ success: false, errorType: 'invalid_ad_session', message: 'A verified Doodle reward-claim ad is required.' });
      }
      if (Date.now() - new Date(ad.registered_at).getTime() > AD_SESSION_MAX_AGE_MS) {
        await client.query('ROLLBACK'); return res.status(400).json({ success: false, errorType: 'expired_ad_session', message: 'The Doodle claim ad expired. Start a new claim.' });
      }
      const proof = await client.query("SELECT id FROM ad_reward_callbacks WHERE session_id=$1 AND user_id=$2 AND provider='adsgram' LIMIT 1", [adSessionId, userId]);
      if (!proof.rowCount) {
        await client.query('ROLLBACK'); return res.status(202).json({ success: false, pending: true, errorType: 'verification_pending', message: 'Waiting for AdsGram to verify the completed advertisement. You can retry this check.' });
      }
      const inserted = await client.query('INSERT INTO doodle_game_reward_claims (game_session_id,ad_session_id,user_id,game_date) VALUES ($1,$2,$3,$4::date) ON CONFLICT DO NOTHING RETURNING game_session_id', [sessionId, adSessionId, userId, game.game_date]);
      if (!inserted.rowCount) {
        await client.query('ROLLBACK'); return res.status(409).json({ success: false, errorType: 'duplicate_claim', message: 'This Doodle session reward has already been claimed.' });
      }
      const amount = milliUsd(rewardMilli);
      const balanceResult = await client.query('SELECT COALESCE(usd_balance,0)::text AS balance FROM users WHERE id=$1 FOR UPDATE', [userId]);
      const balance = Number(balanceResult.rows[0]?.balance ?? 0) + rewardMilli / 1000;
      const dailyEarned = Number(daily.daily_earned) + rewardMilli / 1000;
      const transactionId = crypto.randomUUID();
      await client.query('UPDATE users SET usd_balance=COALESCE(usd_balance,0)+$2::numeric,total_earned=COALESCE(total_earned,0)+$2::numeric,total_earnings=COALESCE(total_earnings,0)+$2::numeric,updated_at=NOW() WHERE id=$1', [userId, amount]);
      await client.query('UPDATE game_reward_periods SET daily_earned=daily_earned+$3::numeric,updated_at=NOW() WHERE user_id=$1 AND period_key=$2', [userId, periodKey, amount]);
      await client.query("INSERT INTO earnings (user_id,amount,source,description,currency) VALUES ($1,$2::numeric,'doodle_jump',$3,'USD')", [userId, amount, `Doodle Jump reward for score ${game.final_score} (${sessionId})`]);
      await client.query("INSERT INTO transactions (id,user_id,amount,type,source,description,metadata) VALUES ($1,$2,$3::numeric,'addition','doodle_jump',$4,$5::jsonb)", [transactionId, userId, amount, `Claimed Doodle Jump reward for score ${game.final_score}`, JSON.stringify({ gameSessionId: sessionId, score: game.final_score, baseReward: String(game.base_reward_amount), claimedAfterRewardedAd: true, adSessionId, dailyCap: GAME_REWARD_CAP_USD, resetPeriodKey: periodKey })]);
      await client.query("UPDATE doodle_game_sessions SET status='completed',reward_amount=$2::numeric,daily_earned_after=$3::numeric,transaction_id=$4,completed_at=NOW(),reset_period_key=$5 WHERE id=$1", [sessionId, amount, dailyEarned.toFixed(3), transactionId, periodKey]);
      await client.query("UPDATE ad_sessions SET status='used',used_at=NOW() WHERE id=$1 AND status='pending'", [adSessionId]);
      const currentPeriod = await ensureGameRewardPeriod(client, userId, currentGameResetPeriod());
      await client.query('COMMIT');
      const currentSessionsRemaining = Number(currentPeriod?.daily_earned ?? 0) >= GAME_REWARD_CAP_MILLI / 1000
        ? 0 : Math.max(0, MAX_GAME_SESSIONS_PER_RESET - Number(currentPeriod?.sessions_used ?? 0));
      return res.json({ success: true, reward: amount, baseReward: String(game.base_reward_amount), dailyEarned: dailyEarned.toFixed(3), dailyLimit: GAME_REWARD_CAP_USD, usdBalance: balance.toFixed(10), transactionId, sessionsRemaining: currentSessionsRemaining });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Doodle reward claim failed:', error);
      return res.status(500).json({ success: false, message: 'Could not complete the Doodle reward claim.' });
    } finally { client.release(); }
  });
}
