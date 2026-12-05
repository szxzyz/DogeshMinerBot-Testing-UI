import type { Express } from 'express';
import crypto from 'crypto';
import { pool } from './db';
import { authenticateTelegram } from './auth';
import { adWatchRateLimit } from './securityMiddleware';
import { milliUsd } from './flappyRewards';

const MAX_DAILY_SESSIONS = 5;
const DAILY_CAP_MILLI = 5;
const AD_SESSION_MAX_AGE_MS = 15 * 60_000;
const MAX_GAME_DURATION_MS = 30 * 60_000;
const todayUtc = () => new Date().toISOString().slice(0, 10);

function rewardMilliForDoodleScore(score: number): number {
  if (score >= 1000) return 20;
  if (score >= 750) return 15;
  if (score >= 500) return 10;
  if (score >= 250) return 5;
  if (score >= 100) return 2;
  if (score >= 50) return 1;
  return 0;
}

function eligibleMilli(baseMilli: number, dailyEarned: number): number {
  const usedMilli = Math.round(dailyEarned * 1000);
  return Math.min(baseMilli, Math.max(0, DAILY_CAP_MILLI - usedMilli));
}

async function readStatus(userId: string) {
  const day = todayUtc();
  await pool.query('INSERT INTO doodle_game_daily (user_id,game_date) VALUES ($1,$2::date) ON CONFLICT DO NOTHING', [userId, day]);
  const [dailyResult, userResult] = await Promise.all([
    pool.query('SELECT sessions_used,daily_earned FROM doodle_game_daily WHERE user_id=$1 AND game_date=$2::date', [userId, day]),
    pool.query('SELECT COALESCE(usd_balance,0)::text AS usd_balance FROM users WHERE id=$1', [userId]),
  ]);
  const daily = dailyResult.rows[0];
  return {
    day,
    sessionsUsed: Number(daily?.sessions_used ?? 0),
    sessionsRemaining: Math.max(0, MAX_DAILY_SESSIONS - Number(daily?.sessions_used ?? 0)),
    maxDailySessions: MAX_DAILY_SESSIONS,
    dailyEarned: String(daily?.daily_earned ?? '0.000'),
    dailyLimit: milliUsd(DAILY_CAP_MILLI),
    usdBalance: String(userResult.rows[0]?.usd_balance ?? '0'),
  };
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
        SELECT s.id AS "sessionId", s.game_date::text AS "gameDate", s.final_score AS "score",
          s.base_reward_amount::text AS "baseReward", s.reward_amount::text AS "reward"
        FROM doodle_game_sessions s
        JOIN doodle_game_daily d ON d.user_id=s.user_id AND d.game_date=s.game_date
        WHERE s.user_id=$1 AND s.status='pending_claim' AND d.daily_earned < $2::numeric
        ORDER BY s.completed_at ASC
      `, [userId, milliUsd(DAILY_CAP_MILLI)]);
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
      const day = todayUtc();
      await client.query('INSERT INTO doodle_game_daily (user_id,game_date) VALUES ($1,$2::date) ON CONFLICT DO NOTHING', [userId, day]);
      const dailyResult = await client.query('SELECT sessions_used FROM doodle_game_daily WHERE user_id=$1 AND game_date=$2::date FOR UPDATE', [userId, day]);
      const sessionsUsed = Number(dailyResult.rows[0]?.sessions_used ?? MAX_DAILY_SESSIONS);
      if (sessionsUsed >= MAX_DAILY_SESSIONS) {
        await client.query('COMMIT');
        return res.status(429).json({ success: false, errorType: 'sessions_exhausted', message: 'All 5 Doodle Jump sessions are used for today. Try again after the daily reset.', ...(await readStatus(userId)) });
      }
      const sessionId = crypto.randomUUID();
      await client.query('UPDATE doodle_game_daily SET sessions_used=sessions_used+1,updated_at=NOW() WHERE user_id=$1 AND game_date=$2::date', [userId, day]);
      await client.query("INSERT INTO doodle_game_sessions (id,user_id,game_date,status,started_at) VALUES ($1,$2,$3::date,'playing',NOW())", [sessionId, userId, day]);
      await client.query('COMMIT');
      return res.json({ success: true, sessionId, ...(await readStatus(userId)) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Doodle game start failed:', error);
      return res.status(500).json({ success: false, message: 'Could not start a Doodle Jump session.' });
    } finally { client.release(); }
  });

  // Scores are assigned server-side from fixed score bands. Finish accepts a
  // client score only after session ownership, elapsed time, and a conservative
  // maximum-score-per-duration plausibility check pass.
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
      const sessionResult = await client.query('SELECT * FROM doodle_game_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [sessionId, userId]);
      const game = sessionResult.rows[0];
      if (!game) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Doodle game session was not found.' }); }
      if (game.status === 'pending_claim' || game.status === 'completed') {
        const balance = await currentBalance(client, userId);
        await client.query('COMMIT');
        const [best, status] = await Promise.all([
          pool.query('SELECT COALESCE(MAX(final_score),0) AS best_score FROM doodle_game_sessions WHERE user_id=$1 AND final_score IS NOT NULL', [userId]),
          readStatus(userId),
        ]);
        return res.json({ success: true, duplicate: true, claimRequired: game.status === 'pending_claim', finalScore: game.final_score, bestScore: Number(best.rows[0]?.best_score ?? 0), baseReward: String(game.base_reward_amount ?? '0.000'), reward: String(game.reward_amount ?? '0.000'), dailyEarned: String(game.daily_earned_after ?? status.dailyEarned), dailyLimit: milliUsd(DAILY_CAP_MILLI), sessionsRemaining: status.sessionsRemaining, usdBalance: balance });
      }
      if (game.status !== 'playing') { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'Doodle game session is no longer active.' }); }
      const actualDuration = Date.now() - new Date(game.started_at).getTime();
      if (actualDuration < 1200 || actualDuration > MAX_GAME_DURATION_MS || Math.abs(actualDuration - durationMs) > 120_000) {
        await client.query('ROLLBACK'); return res.status(400).json({ success: false, errorType: 'invalid_duration', message: 'The Doodle Jump result did not pass time validation.' });
      }
      // The world is client-rendered; reject scores that exceed a generous
      // maximum climb rate measured against the server's session timestamp.
      const maxPlausibleScore = Math.max(0, Math.floor((actualDuration - 900) / 380));
      if (score > maxPlausibleScore) {
        await client.query('ROLLBACK'); return res.status(400).json({ success: false, errorType: 'implausible_score', message: 'The final score did not pass server validation.' });
      }
      const dailyResult = await client.query('SELECT * FROM doodle_game_daily WHERE user_id=$1 AND game_date=$2::date FOR UPDATE', [userId, game.game_date]);
      const daily = dailyResult.rows[0];
      if (!daily) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'Doodle daily record was not found.' }); }
      const baseMilli = rewardMilliForDoodleScore(score);
      const pendingMilli = eligibleMilli(baseMilli, Number(daily.daily_earned));
      const newStatus = pendingMilli > 0 ? 'pending_claim' : 'completed';
      await client.query("UPDATE doodle_game_sessions SET status=$2,final_score=$3,base_reward_amount=$4::numeric,reward_amount=$5::numeric,daily_earned_after=$6::numeric,duration_ms=$7,completed_at=NOW() WHERE id=$1", [sessionId, newStatus, score, milliUsd(baseMilli), milliUsd(pendingMilli), String(daily.daily_earned), Math.round(actualDuration)]);
      const balance = await currentBalance(client, userId);
      await client.query('COMMIT');
      const [best, status] = await Promise.all([
        pool.query('SELECT COALESCE(MAX(final_score),0) AS best_score FROM doodle_game_sessions WHERE user_id=$1 AND final_score IS NOT NULL', [userId]),
        readStatus(userId),
      ]);
      return res.json({ success: true, claimRequired: pendingMilli > 0, finalScore: score, bestScore: Number(best.rows[0]?.best_score ?? 0), baseReward: milliUsd(baseMilli), reward: milliUsd(pendingMilli), dailyEarned: String(daily.daily_earned), dailyLimit: milliUsd(DAILY_CAP_MILLI), usdBalance: balance, sessionsRemaining: status.sessionsRemaining });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Doodle score verification failed:', error);
      return res.status(500).json({ success: false, message: 'Could not verify this Doodle Jump result.' });
    } finally { client.release(); }
  });

  // Only a trusted AdsGram S2S callback creates proof that the user watched the
  // claim ad. Wallet and ledger updates occur atomically in this endpoint.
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
      const sessionResult = await client.query('SELECT * FROM doodle_game_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [sessionId, userId]);
      const game = sessionResult.rows[0];
      if (!game) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Doodle reward was not found.' }); }
      if (game.status === 'completed') {
        const [balance, dailyResult] = await Promise.all([
          currentBalance(client, userId),
          client.query('SELECT daily_earned FROM doodle_game_daily WHERE user_id=$1 AND game_date=$2::date', [userId, game.game_date]),
        ]);
        await client.query('COMMIT');
        return res.json({ success: true, duplicate: true, reward: String(game.reward_amount ?? '0.000'), usdBalance: balance, dailyEarned: String(dailyResult.rows[0]?.daily_earned ?? '0.000'), dailyLimit: milliUsd(DAILY_CAP_MILLI) });
      }
      if (game.status !== 'pending_claim') { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'This Doodle reward is not ready to claim.' }); }
      const dailyResult = await client.query('SELECT * FROM doodle_game_daily WHERE user_id=$1 AND game_date=$2::date FOR UPDATE', [userId, game.game_date]);
      const daily = dailyResult.rows[0];
      if (!daily) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'Doodle daily record was not found.' }); }
      const rewardMilli = eligibleMilli(rewardMilliForDoodleScore(Number(game.final_score)), Number(daily.daily_earned));
      if (rewardMilli <= 0) {
        await client.query("UPDATE doodle_game_sessions SET status='completed',reward_amount=0,daily_earned_after=$2::numeric,completed_at=NOW() WHERE id=$1", [sessionId, String(daily.daily_earned)]);
        await client.query('COMMIT');
        return res.status(409).json({ success: false, errorType: 'daily_cap_reached', message: 'The $0.005 daily reward limit has been reached. No more Doodle rewards can be claimed today.', dailyEarned: String(daily.daily_earned), dailyLimit: milliUsd(DAILY_CAP_MILLI) });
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
        await client.query('ROLLBACK'); return res.status(202).json({ success: false, pending: true, errorType: 'verification_pending', message: 'Waiting for AdsGram to verify the completed advertisement.' });
      }
      const inserted = await client.query('INSERT INTO doodle_game_reward_claims (game_session_id,ad_session_id,user_id,game_date) VALUES ($1,$2,$3,$4::date) ON CONFLICT DO NOTHING RETURNING game_session_id', [sessionId, adSessionId, userId, game.game_date]);
      if (!inserted.rowCount) {
        await client.query('ROLLBACK'); return res.status(409).json({ success: false, errorType: 'duplicate_claim', message: 'This Doodle session reward has already been claimed.' });
      }
      const balanceResult = await client.query('SELECT COALESCE(usd_balance,0)::text AS balance FROM users WHERE id=$1 FOR UPDATE', [userId]);
      let balance = Number(balanceResult.rows[0]?.balance ?? 0);
      const dailyEarned = Number(daily.daily_earned) + rewardMilli / 1000;
      const amount = milliUsd(rewardMilli);
      const transactionId = crypto.randomUUID();
      await client.query('UPDATE users SET usd_balance=COALESCE(usd_balance,0)+$2::numeric,total_earned=COALESCE(total_earned,0)+$2::numeric,total_earnings=COALESCE(total_earnings,0)+$2::numeric,updated_at=NOW() WHERE id=$1', [userId, amount]);
      await client.query('UPDATE doodle_game_daily SET daily_earned=daily_earned+$3::numeric,updated_at=NOW() WHERE user_id=$1 AND game_date=$2::date', [userId, game.game_date, amount]);
      await client.query("INSERT INTO earnings (user_id,amount,source,description,currency) VALUES ($1,$2::numeric,'doodle_jump',$3,'USD')", [userId, amount, `Doodle Jump reward for score ${game.final_score} (${sessionId})`]);
      await client.query("INSERT INTO transactions (id,user_id,amount,type,source,description,metadata) VALUES ($1,$2,$3::numeric,'addition','doodle_jump',$4,$5::jsonb)", [transactionId, userId, amount, `Claimed Doodle Jump reward for score ${game.final_score}`, JSON.stringify({ gameSessionId: sessionId, score: game.final_score, baseReward: String(game.base_reward_amount), claimedAfterRewardedAd: true, adSessionId, dailyCap: milliUsd(DAILY_CAP_MILLI) })]);
      balance += rewardMilli / 1000;
      await client.query("UPDATE doodle_game_sessions SET status='completed',reward_amount=$2::numeric,daily_earned_after=$3::numeric,transaction_id=$4,completed_at=NOW() WHERE id=$1", [sessionId, amount, dailyEarned.toFixed(3), transactionId]);
      await client.query("UPDATE ad_sessions SET status='used',used_at=NOW() WHERE id=$1 AND status='pending'", [adSessionId]);
      await client.query('COMMIT');
      return res.json({ success: true, reward: amount, baseReward: String(game.base_reward_amount), dailyEarned: dailyEarned.toFixed(3), dailyLimit: milliUsd(DAILY_CAP_MILLI), usdBalance: balance.toFixed(10), transactionId });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Doodle reward claim failed:', error);
      return res.status(500).json({ success: false, message: 'Could not complete the Doodle reward claim.' });
    } finally { client.release(); }
  });
}
