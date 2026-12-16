import type { Express } from "express";
import { db } from "./db";
import { authenticateTelegram } from "./auth";
import { adSessions, adRewardCallbacks, earnings, transactions, users } from "../shared/schema";
import { and, eq, sql } from "drizzle-orm";

const GAMES = new Set(["flip-sense", "sliding-sense", "calculate-fast"]);
const DAILY_LIMIT = 5;
const BASE_REWARD = "0.001";
const SYMBOLS = ["☀", "◆", "●", "✿", "▲", "☾", "✦", "♥"];

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function makeQuestion() {
  const type = Math.floor(Math.random() * 3);
  if (type === 0) {
    const a = 10 + Math.floor(Math.random() * 40), b = 10 + Math.floor(Math.random() * 40);
    return { text: `${a} + ${b}`, answer: a + b };
  }
  if (type === 1) {
    const a = 20 + Math.floor(Math.random() * 50), b = 5 + Math.floor(Math.random() * Math.min(25, a - 4));
    return { text: `${a} − ${b}`, answer: a - b };
  }
  const a = 2 + Math.floor(Math.random() * 11), b = 2 + Math.floor(Math.random() * 11);
  return { text: `${a} × ${b}`, answer: a * b };
}
function makePuzzle() {
  const solved = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  let blank = 8, previous = -1;
  for (let step = 0; step < 18; step++) {
    const candidates = [blank - 3, blank + 3, ...(blank % 3 ? [blank - 1] : []), ...(blank % 3 < 2 ? [blank + 1] : [])]
      .filter((index) => index >= 0 && index < 9 && index !== previous);
    const next = candidates[Math.floor(Math.random() * candidates.length)];
    [solved[blank], solved[next]] = [solved[next], solved[blank]];
    previous = blank;
    blank = next;
  }
  return solved;
}
function publicChallenge(gameId: string, challenge: any) {
  if (gameId === "calculate-fast") return { questions: challenge.questions.map((q: any) => q.text) };
  return challenge;
}

export function registerMiniGameRoutes(app: Express) {
  app.get("/api/mini-games/status", authenticateTelegram, async (req: any, res) => {
    try {
      const userId = String(req.user?.user?.id || "");
      const result = await db.execute(sql`
        SELECT COUNT(*)::int AS played
        FROM mini_game_runs
        WHERE user_id = ${userId}
          AND (started_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata')
          AND (started_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') < date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 day'
      `);
      const played = Number((result.rows as any[])[0]?.played || 0);
      res.json({ played, dailyLimit: DAILY_LIMIT, remaining: Math.max(0, DAILY_LIMIT - played), rewardUsd: BASE_REWARD });
    } catch (error) {
      console.error("Mini-game status failed:", error);
      res.status(500).json({ error: "Could not load mini-game status" });
    }
  });

  app.post("/api/mini-games/start", authenticateTelegram, async (req: any, res) => {
    const userId = String(req.user?.user?.id || "");
    const gameId = String(req.body?.gameId || "");
    if (!GAMES.has(gameId)) return res.status(400).json({ error: "Unknown game" });
    try {
      const challenge = gameId === "flip-sense"
        ? { deck: shuffle([...SYMBOLS, ...SYMBOLS]) }
        : gameId === "sliding-sense"
          ? { board: makePuzzle() }
          : { questions: Array.from({ length: 60 }, makeQuestion) };
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`mini-game-start:${userId}`}))`);
        const countResult = await tx.execute(sql`
          SELECT COUNT(*)::int AS played FROM mini_game_runs
          WHERE user_id = ${userId}
            AND (started_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata')
            AND (started_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') < date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 day'
        `);
        const played = Number((countResult.rows as any[])[0]?.played || 0);
        if (played >= DAILY_LIMIT) return { error: "daily_limit" as const, played };
        const sessionId = crypto.randomUUID();
        const inserted = await tx.execute(sql`
          INSERT INTO mini_game_runs (id, user_id, game_id, challenge)
          VALUES (${sessionId}, ${userId}, ${gameId}, ${JSON.stringify(challenge)}::jsonb)
          RETURNING started_at
        `);
        const startedAt = (inserted.rows as any[])[0].started_at;
        return { sessionId, gameId, challenge: publicChallenge(gameId, challenge), startedAt, played: played + 1 };
      });
      if ("error" in result) return res.status(429).json({ error: "Daily game limit reached", played: result.played, dailyLimit: DAILY_LIMIT });
      res.json({ ...result, dailyLimit: DAILY_LIMIT, remaining: DAILY_LIMIT - result.played, durationSeconds: 60 });
    } catch (error) {
      console.error("Mini-game start failed:", error);
      res.status(500).json({ error: "Could not start the game" });
    }
  });

  app.post("/api/mini-games/answer", authenticateTelegram, async (req: any, res) => {
    const userId = String(req.user?.user?.id || "");
    const sessionId = String(req.body?.sessionId || "");
    const answer = Number(req.body?.answer);
    if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !Number.isInteger(answer) || answer < 0 || answer > 10_000) {
      return res.status(400).json({ error: "Enter a valid answer" });
    }
    try {
      const result = await db.transaction(async (tx) => {
        const locked = await tx.execute(sql`SELECT * FROM mini_game_runs WHERE id = ${sessionId} AND user_id = ${userId} FOR UPDATE`);
        const run = (locked.rows as any[])[0];
        if (!run || run.game_id !== "calculate-fast" || run.completed_at) return { error: "session_invalid" as const };
        const elapsed = Date.now() - new Date(run.started_at).getTime();
        if (elapsed > 60_000) return { error: "time_expired" as const };
        const index = Number(run.answered_count || 0);
        const question = run.challenge?.questions?.[index];
        if (!question) return { error: "round_complete" as const };
        const correct = answer === Number(question.answer);
        const score = Number(run.score || 0) + (correct ? 1 : 0);
        await tx.execute(sql`UPDATE mini_game_runs SET answered_count = answered_count + 1, score = ${score} WHERE id = ${sessionId}`);
        return { correct, score, nextQuestionIndex: index + 1 };
      });
      if ("error" in result) {
        const messages: Record<string, string> = { session_invalid: "This game session is no longer active", time_expired: "The one-minute round has ended", round_complete: "You have answered all the questions" };
        return res.status(result.error === "time_expired" ? 410 : 400).json({ error: messages[result.error || ""] || "Could not check that answer" });
      }
      res.json(result);
    } catch (error) {
      console.error("Calculate Fast answer check failed:", error);
      res.status(500).json({ error: "Could not check the answer" });
    }
  });

  app.post("/api/mini-games/complete", authenticateTelegram, async (req: any, res) => {
    const userId = String(req.user?.user?.id || "");
    const sessionId = String(req.body?.sessionId || "");
    const events = req.body?.events;
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return res.status(400).json({ error: "Invalid game session" });
    try {
      const result = await db.transaction(async (tx) => {
        const locked = await tx.execute(sql`SELECT * FROM mini_game_runs WHERE id = ${sessionId} AND user_id = ${userId} FOR UPDATE`);
        const run = (locked.rows as any[])[0];
        if (!run) return { error: "session_missing" as const };
        if (run.completed_at) return { error: "already_completed" as const };
        const elapsed = Date.now() - new Date(run.started_at).getTime();
        if (elapsed < 1_000 || elapsed > 62_000) return { error: "time_invalid" as const };
        const challenge = run.challenge;
        let success = false;
        if (run.game_id === "flip-sense") {
          const flips = Array.isArray(events?.flips) ? events.flips : [];
          if (flips.length >= 16 && flips.length <= 128 && flips.every((n: any) => Number.isInteger(n) && n >= 0 && n < 16)) {
            const matched = new Set<number>();
            success = true;
            for (let i = 0; i < flips.length; i += 2) {
              const a = flips[i], b = flips[i + 1];
              if (b === undefined || a === b || matched.has(a) || matched.has(b) || challenge.deck[a] !== challenge.deck[b]) { success = false; break; }
              matched.add(a); matched.add(b);
            }
            success = success && matched.size === 16;
          }
        } else if (run.game_id === "sliding-sense") {
          const moves = Array.isArray(events?.moves) ? events.moves : [];
          if (moves.length >= 1 && moves.length <= 120 && moves.every((n: any) => Number.isInteger(n) && n >= 0 && n < 9)) {
            const board = [...challenge.board];
            success = true;
            for (const index of moves) {
              const blank = board.indexOf(0);
              const adjacent = Math.abs(index - blank) === 3 || (Math.floor(index / 3) === Math.floor(blank / 3) && Math.abs(index - blank) === 1);
              if (!adjacent) { success = false; break; }
              [board[index], board[blank]] = [board[blank], board[index]];
            }
            success = success && board.every((value: number, index: number) => value === index + 1 || (index === 8 && value === 0));
          }
        } else if (run.game_id === "calculate-fast") {
          success = Number(run.answered_count || 0) > 0 && Number(run.score || 0) > 0 && elapsed >= 55_000;
        }
        if (!success) return { error: "not_solved" as const };
        await tx.execute(sql`UPDATE mini_game_runs SET completed_at = NOW() WHERE id = ${sessionId} AND completed_at IS NULL`);
        return { success: true, rewardUsd: BASE_REWARD };
      });
      if ("error" in result) {
        const messages: Record<string, string> = {
          session_missing: "Game session not found", already_completed: "This round is already completed",
          time_invalid: "This round must be completed within 60 seconds", not_solved: "Keep solving the challenge before claiming",
        };
        return res.status(result.error === "session_missing" ? 404 : 400).json({ error: messages[result.error || ""] || "Could not verify the round" });
      }
      res.json(result);
    } catch (error) {
      console.error("Mini-game completion failed:", error);
      res.status(500).json({ error: "Could not verify the game result" });
    }
  });

  app.post("/api/mini-games/claim", authenticateTelegram, async (req: any, res) => {
    const userId = String(req.user?.user?.id || "");
    const sessionId = String(req.body?.sessionId || "");
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return res.status(400).json({ error: "Invalid game session" });
    try {
      const result = await db.transaction(async (tx) => {
        const locked = await tx.execute(sql`SELECT * FROM mini_game_runs WHERE id = ${sessionId} AND user_id = ${userId} FOR UPDATE`);
        const run = (locked.rows as any[])[0];
        if (!run || !run.completed_at) return { error: "not_completed" as const };
        if (run.claimed_at) return { error: "already_claimed" as const };
        await tx.execute(sql`UPDATE mini_game_runs SET claimed_at = NOW() WHERE id = ${sessionId} AND claimed_at IS NULL`);
        await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${BASE_REWARD}::numeric`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${BASE_REWARD}::numeric`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${BASE_REWARD}::numeric`, updatedAt: new Date(),
        }).where(eq(users.id, userId));
        const description = `Mini-game reward: ${run.game_id}`;
        await tx.insert(earnings).values({ userId, amount: BASE_REWARD, source: "mini_game", description, currency: "GRAM" });
        await tx.insert(transactions).values({ userId, amount: BASE_REWARD, type: "addition", source: "mini_game", description, metadata: { sessionId, gameId: run.game_id } });
        return { success: true, rewardUsd: BASE_REWARD };
      });
      if ("error" in result) return res.status(400).json({ error: result.error === "not_completed" ? "Finish the round before claiming" : "This reward was already claimed" });
      res.json(result);
    } catch (error) {
      console.error("Mini-game reward claim failed:", error);
      res.status(500).json({ error: "Could not claim this reward" });
    }
  });

  app.post("/api/mini-games/double-claim", authenticateTelegram, async (req: any, res) => {
    const userId = String(req.user?.user?.id || "");
    const sessionId = String(req.body?.sessionId || "");
    const adSessionId = String(req.body?.adSessionId || "");
    if (!/^[0-9a-f-]{36}$/i.test(sessionId) || typeof adSessionId !== "string" || adSessionId.length < 10 || adSessionId.length > 180) {
      return res.status(400).json({ error: "Invalid reward or ad session" });
    }
    try {
      const result = await db.transaction(async (tx) => {
        const locked = await tx.execute(sql`SELECT * FROM mini_game_runs WHERE id = ${sessionId} AND user_id = ${userId} FOR UPDATE`);
        const run = (locked.rows as any[])[0];
        if (!run?.claimed_at) return { error: "claim_base_first" as const };
        if (run.double_claimed_at) return { error: "already_doubled" as const };
        const adRows = await tx.execute(sql`SELECT id, status FROM ad_sessions WHERE id = ${adSessionId} AND user_id = ${userId} AND context = 'mini_game_double' FOR UPDATE`);
        const ad = (adRows.rows as any[])[0];
        if (!ad || ad.status !== "pending") return { error: "ad_session_invalid" as const };
        const proof = await tx.select({ id: adRewardCallbacks.id }).from(adRewardCallbacks).where(eq(adRewardCallbacks.sessionId, adSessionId)).limit(1);
        if (!proof.length) return { error: "ad_pending" as const };
        await tx.update(adSessions).set({ status: "used", usedAt: new Date() }).where(and(eq(adSessions.id, adSessionId), eq(adSessions.status, "pending")));
        await tx.execute(sql`UPDATE mini_game_runs SET double_claimed_at = NOW() WHERE id = ${sessionId} AND double_claimed_at IS NULL`);
        await tx.update(users).set({
          gramBalance: sql`COALESCE(${users.gramBalance}, 0) + ${BASE_REWARD}::numeric`,
          totalEarned: sql`COALESCE(${users.totalEarned}, 0) + ${BASE_REWARD}::numeric`,
          totalEarnings: sql`COALESCE(${users.totalEarnings}, 0) + ${BASE_REWARD}::numeric`, updatedAt: new Date(),
        }).where(eq(users.id, userId));
        const description = `Mini-game 2x ad bonus: ${run.game_id}`;
        await tx.insert(earnings).values({ userId, amount: BASE_REWARD, source: "mini_game_ad_bonus", description, currency: "GRAM" });
        await tx.insert(transactions).values({ userId, amount: BASE_REWARD, type: "addition", source: "mini_game_ad_bonus", description, metadata: { sessionId, adSessionId, gameId: run.game_id } });
        return { success: true, bonusUsd: BASE_REWARD, totalRewardUsd: "0.002" };
      });
      if ("error" in result) {
        if (result.error === "ad_pending") return res.status(202).json({ success: false, pending: true, errorType: "provider_verification_pending", message: "Still verifying your completed ad. Please wait a moment." });
        const messages: Record<string, string> = { claim_base_first: "Claim the normal reward first", already_doubled: "This round has already been doubled", ad_session_invalid: "Ad completion could not be verified" };
        return res.status(400).json({ error: messages[result.error || ""] || "Could not claim the 2x bonus" });
      }
      res.json(result);
    } catch (error) {
      console.error("Mini-game double reward claim failed:", error);
      res.status(500).json({ error: "Could not claim the ad bonus" });
    }
  });
}
