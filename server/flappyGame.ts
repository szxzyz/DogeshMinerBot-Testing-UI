import type { Express } from 'express';
import crypto from 'crypto';
import { pool } from './db';
import { authenticateTelegram } from './auth';
import { adWatchRateLimit } from './securityMiddleware';
import { eligibleRewardMilli, milliUsd, rewardMilliForScore } from './flappyRewards';

const FREE_DAILY_ATTEMPTS = 5;
const DAILY_CAP_MILLI = 50;
const AD_SESSION_MAX_AGE_MS = 15 * 60_000;
const todayUtc = () => new Date().toISOString().slice(0, 10);

async function readStatus(userId: string) {
  const day = todayUtc();
  await pool.query('INSERT INTO flappy_game_daily (user_id, game_date) VALUES ($1, $2::date) ON CONFLICT DO NOTHING', [userId, day]);
  const result = await pool.query('SELECT free_attempts_used, ad_attempts_available, ad_attempts_used, daily_earned FROM flappy_game_daily WHERE user_id=$1 AND game_date=$2::date', [userId, day]);
  const [daily] = result.rows;
  const user = await pool.query('SELECT COALESCE(usd_balance, 0)::text AS usd_balance FROM users WHERE id = $1', [userId]);
  return {
    day,
    freeAttemptsRemaining: Math.max(0, FREE_DAILY_ATTEMPTS - Number(daily?.free_attempts_used ?? 0)),
    adAttemptsAvailable: Number(daily?.ad_attempts_available ?? 0),
    adAttemptsUsed: Number(daily?.ad_attempts_used ?? 0),
    dailyEarned: String(daily?.daily_earned ?? '0.000'),
    dailyLimit: milliUsd(DAILY_CAP_MILLI),
    usdBalance: String(user.rows[0]?.usd_balance ?? '0'),
  };
}

export function registerFlappyGameRoutes(app: Express) {
  app.get('/api/game/flappy/status', authenticateTelegram, async (req: any, res) => {
    try { return res.json({ success: true, ...(await readStatus(String(req.user.user.id))) }); }
    catch (error) { console.error('Flappy status failed:', error); return res.status(500).json({ success: false, message: 'Unable to load game status.' }); }
  });

  app.post('/api/game/flappy/start', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    const userId = String(req.user.user.id);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const day = todayUtc();
      await client.query('INSERT INTO flappy_game_daily (user_id, game_date) VALUES ($1, $2::date) ON CONFLICT DO NOTHING', [userId, day]);
      const daily = await client.query('SELECT * FROM flappy_game_daily WHERE user_id=$1 AND game_date=$2::date FOR UPDATE', [userId, day]);
      const row = daily.rows[0];
      let attemptType: 'free' | 'ad' | null = null;
      if (Number(row.free_attempts_used) < FREE_DAILY_ATTEMPTS) {
        await client.query('UPDATE flappy_game_daily SET free_attempts_used=free_attempts_used+1, updated_at=NOW() WHERE user_id=$1 AND game_date=$2::date', [userId, day]);
        attemptType = 'free';
      } else if (Number(row.ad_attempts_available) > 0) {
        await client.query('UPDATE flappy_game_daily SET ad_attempts_available=ad_attempts_available-1, ad_attempts_used=ad_attempts_used+1, updated_at=NOW() WHERE user_id=$1 AND game_date=$2::date', [userId, day]);
        attemptType = 'ad';
      }
      if (!attemptType) {
        await client.query('COMMIT');
        return res.status(429).json({ success: false, errorType: 'attempts_exhausted', message: 'Daily free attempts are used. Watch a verified rewarded ad to unlock another flight.', ...(await readStatus(userId)) });
      }
      const id = crypto.randomUUID();
      await client.query(`INSERT INTO flappy_game_sessions (id,user_id,game_date,attempt_type,status,started_at) VALUES ($1,$2,$3::date,$4,'playing',NOW())`, [id, userId, day, attemptType]);
      await client.query('COMMIT');
      return res.json({ success: true, sessionId: id, attemptType, ...(await readStatus(userId)) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Flappy start failed:', error);
      return res.status(500).json({ success: false, message: 'Could not start a game attempt.' });
    } finally { client.release(); }
  });

  app.post('/api/game/flappy/ad-unlock', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    const userId = String(req.user.user.id);
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    if (!sessionId || sessionId.length > 180) return res.status(400).json({ success: false, message: 'Invalid advertisement session.' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const session = await client.query(`SELECT id,user_id,ad_type,context,status,registered_at FROM ad_sessions WHERE id=$1 FOR UPDATE`, [sessionId]);
      const ad = session.rows[0];
      if (!ad || ad.user_id !== userId || ad.context !== 'flappy_attempt' || ad.ad_type !== 'adsgram' || ad.status !== 'pending') {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, errorType: 'invalid_session', message: 'Advertisement session is invalid or already used.' });
      }
      if (Date.now() - new Date(ad.registered_at).getTime() > AD_SESSION_MAX_AGE_MS) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, errorType: 'expired_session', message: 'Advertisement session expired. Try again.' });
      }
      const proof = await client.query(`SELECT id FROM ad_reward_callbacks WHERE session_id=$1 AND user_id=$2 AND provider='adsgram' LIMIT 1`, [sessionId, userId]);
      if (!proof.rowCount) {
        await client.query('ROLLBACK');
        return res.status(202).json({ success: false, pending: true, errorType: 'verification_pending', message: 'Waiting for the ad network to verify the completed advertisement.' });
      }
      const day = todayUtc();
      await client.query('INSERT INTO flappy_game_daily (user_id,game_date) VALUES ($1,$2::date) ON CONFLICT DO NOTHING', [userId, day]);
      const consumed = await client.query(`INSERT INTO flappy_game_ad_unlocks (ad_session_id,user_id,game_date) VALUES ($1,$2,$3::date) ON CONFLICT (ad_session_id) DO NOTHING RETURNING ad_session_id`, [sessionId, userId, day]);
      if (!consumed.rowCount) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, errorType: 'duplicate_ad', message: 'This advertisement was already used to unlock an attempt.' });
      }
      await client.query(`UPDATE flappy_game_daily SET ad_attempts_available=ad_attempts_available+1,updated_at=NOW() WHERE user_id=$1 AND game_date=$2::date`, [userId, day]);
      await client.query(`UPDATE ad_sessions SET status='used',used_at=NOW() WHERE id=$1 AND status='pending'`, [sessionId]);
      await client.query('COMMIT');
      return res.json({ success: true, message: 'One additional game attempt is ready.', ...(await readStatus(userId)) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Flappy ad unlock failed:', error);
      return res.status(500).json({ success: false, message: 'Unable to verify the advertisement right now.' });
    } finally { client.release(); }
  });

  app.post('/api/game/flappy/finish', authenticateTelegram, adWatchRateLimit, async (req: any, res) => {
    const userId = String(req.user.user.id);
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const score = Number(req.body?.score);
    const durationMs = Number(req.body?.durationMs);
    if (!sessionId || sessionId.length > 80 || !Number.isSafeInteger(score) || score < 0 || score > 10000 || !Number.isFinite(durationMs) || durationMs < 0) {
      return res.status(400).json({ success: false, message: 'Invalid final game result.' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query('SELECT * FROM flappy_game_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [sessionId,userId]);
      const game = found.rows[0];
      if (!game) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Game session was not found.' }); }
      if (game.status === 'completed') {
        await client.query('COMMIT');
        return res.json({ success: true, duplicate: true, finalScore: game.final_score, reward: String(game.reward_amount), usdBalance: String((await pool.query('SELECT usd_balance::text FROM users WHERE id=$1',[userId])).rows[0]?.usd_balance ?? '0'), dailyEarned: String(game.daily_earned_after ?? '0.000') });
      }
      if (game.status !== 'playing') { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'Game session is no longer active.' }); }
      const actualDuration = Date.now() - new Date(game.started_at).getTime();
      if (actualDuration < 900 || durationMs < 0 || Math.abs(actualDuration - durationMs) > 120_000) {
        await client.query('ROLLBACK'); return res.status(400).json({ success: false, errorType: 'invalid_duration', message: 'The game result could not be validated.' });
      }
      // Client-side gate placement is randomized. This bound rejects scores that
      // cannot be reached in the server-measured run time; it is not a replay of
      // the entire canvas simulation.
      const maxPlausibleScore = Math.max(0, Math.floor((actualDuration - 1_400) / 520));
      if (score > maxPlausibleScore) {
        await client.query('ROLLBACK'); return res.status(400).json({ success: false, errorType: 'implausible_score', message: 'The final score did not pass server validation.' });
      }
      const dailyResult = await client.query('SELECT * FROM flappy_game_daily WHERE user_id=$1 AND game_date=$2::date FOR UPDATE', [userId, game.game_date]);
      const daily = dailyResult.rows[0];
      if (!daily) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'Daily game record is missing.' }); }
      const baseMilli = rewardMilliForScore(score);
      const rewardMilli = eligibleRewardMilli(score, Number(daily.daily_earned));
      const base = baseMilli / 1000;
      const reward = rewardMilli / 1000;
      const transactionId = crypto.randomUUID();
      let walletBalance = Number((await client.query('SELECT COALESCE(usd_balance,0)::text AS balance FROM users WHERE id=$1 FOR UPDATE',[userId])).rows[0]?.balance ?? 0);
      let newDaily = Number(daily.daily_earned);
      if (reward > 0) {
        const amount = milliUsd(rewardMilli);
        await client.query(`UPDATE users SET usd_balance=COALESCE(usd_balance,0)+$2::numeric,total_earned=COALESCE(total_earned,0)+$2::numeric,total_earnings=COALESCE(total_earnings,0)+$2::numeric,updated_at=NOW() WHERE id=$1`, [userId,amount]);
        await client.query(`UPDATE flappy_game_daily SET daily_earned=daily_earned+$3::numeric,updated_at=NOW() WHERE user_id=$1 AND game_date=$2::date`, [userId,game.game_date,amount]);
        await client.query(`INSERT INTO earnings (user_id,amount,source,description,currency) VALUES ($1,$2::numeric,'flappy_game',$3,'USD')`, [userId,amount,`Flappy game reward for score ${score} (${sessionId})`]);
        await client.query(`INSERT INTO transactions (id,user_id,amount,type,source,description,metadata) VALUES ($1,$2,$3::numeric,'addition','flappy_game',$4,$5::jsonb)`, [transactionId,userId,amount,`Automatic Flappy game reward for score ${score}`,JSON.stringify({ gameSessionId: sessionId, score, baseReward: base.toFixed(3), autoCredited: true, dailyCap: milliUsd(DAILY_CAP_MILLI) })]);
        walletBalance += reward;
        newDaily += reward;
      }
      await client.query(`UPDATE flappy_game_sessions SET status='completed',final_score=$2,reward_amount=$3::numeric,daily_earned_after=$4::numeric,duration_ms=$5,transaction_id=$6,completed_at=NOW() WHERE id=$1`, [sessionId,score,milliUsd(rewardMilli),newDaily.toFixed(3),Math.round(actualDuration),reward>0?transactionId:null]);
      await client.query('COMMIT');
      const best = await client.query('SELECT COALESCE(MAX(final_score),0) AS best_score FROM flappy_game_sessions WHERE user_id=$1 AND status=\'completed\'',[userId]);
      return res.json({ success: true, finalScore: score, bestScore: Number(best.rows[0]?.best_score ?? 0), reward: milliUsd(rewardMilli), baseReward: milliUsd(baseMilli), dailyEarned: newDaily.toFixed(3), dailyLimit: milliUsd(DAILY_CAP_MILLI), usdBalance: walletBalance.toFixed(10), transactionId: reward > 0 ? transactionId : null });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Flappy settlement failed:', error);
      return res.status(500).json({ success: false, message: 'Could not settle this game reward.' });
    } finally { client.release(); }
  });
}
