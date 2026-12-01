import type { Express } from "express";
import crypto from "crypto";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import {
  adRewardCallbacks,
  adSessions,
  referrals,
  spinAwards,
  spinData,
  spinHistory,
  transactions,
  users,
} from "../shared/schema";
import { db } from "./db";
import { storage } from "./storage";
import { requireAuth } from "./auth";
import { adWatchRateLimit } from "./securityMiddleware";
import { ensureSpinBalance, grantSpinsOnce } from "./spinRewards";
import { getNextResetTime } from "./resetPeriod";

const MAX_ADS_PER_PERIOD = 50;
const MULTIPLIERS = new Set([1, 5, 10, 50, 100]);
const WEIGHT_TOTAL = 1020;
const REWARDS = [
  { type: "USD", amount: 0.0003, label: "$0.0003", weight: 850 },
  { type: "TON", amount: 0.01, label: "0.01 TON", weight: 20 },
  { type: "USD", amount: 0.002, label: "$0.002", weight: 22 },
  { type: "TON", amount: 0.03, label: "0.03 TON", weight: 50 },
  { type: "USD", amount: 0.005, label: "$0.005", weight: 6 },
  { type: "SPINS", amount: 2, label: "2 spins", weight: 60 },
  { type: "TON", amount: 0.1, label: "0.1 TON", weight: 12 },
] as const;

function chooseReward() {
  let ticket = crypto.randomInt(WEIGHT_TOTAL);
  for (let index = 0; index < REWARDS.length; index += 1) {
    ticket -= REWARDS[index].weight;
    if (ticket < 0) return { ...REWARDS[index], index };
  }
  return { ...REWARDS[0], index: 0 };
}

function decimalString(amount: number) {
  return amount.toFixed(10).replace(/\.?0+$/, "");
}

function displayReward(type: string, amount: number) {
  if (type === "USD") return `$${decimalString(amount)}`;
  if (type === "TON") return `${decimalString(amount)} TON`;
  return `${amount} ${amount === 1 ? "spin" : "spins"}`;
}

function formatHistoryReward(history: any) {
  return {
    type: history.rewardType,
    amount: Number(history.rewardAmount),
    label: history.prizeLabel || displayReward(history.rewardType, Number(history.rewardAmount)),
    multiplier: Number(history.multiplier || 1),
  };
}

async function syncAlreadyActiveReferrals(userId: string) {
  const rows = await db.select({ id: referrals.id })
    .from(referrals)
    .innerJoin(users, eq(users.id, referrals.refereeId))
    .where(and(
      eq(referrals.referrerId, userId),
      inArray(referrals.status, ["completed", "active"]),
      sql`COALESCE(${users.banned}, false) = false`,
    ));
  if (!rows.length) return;
  await db.transaction(async (tx) => {
    for (const referral of rows) {
      await grantSpinsOnce(tx, userId, "referral", referral.id);
    }
  });
}

export function registerSpinRoutes(app: Express) {
  // Public prize table makes the normalized original odds transparent. The
  // wheel display is not authoritative; outcomes are selected on the server.
  app.get("/api/spin/status", requireAuth, async (req: any, res) => {
    try {
      const userId = String(req.user?.user?.id || "");
      if (!userId) return res.status(401).json({ error: "User not authenticated" });
      await syncAlreadyActiveReferrals(userId);
      const periodKey = storage.getResetPeriod(new Date());
      const state = await db.transaction(async (tx) => {
        const row = await ensureSpinBalance(tx, userId);
        let adsWatched = Number(row.spinAdsWatched || 0);
        if (row.spinPeriodKey !== periodKey) {
          await tx.update(spinData).set({
            spinAdsWatched: 0,
            spinPeriodKey: periodKey,
            lastSpinDate: periodKey,
            updatedAt: new Date(),
          }).where(eq(spinData.userId, userId));
          adsWatched = 0;
        }
        return { availableSpins: Number(row.extraSpins || 0), adsWatched };
      });
      return res.json({
        success: true,
        availableSpins: state.availableSpins,
        spinAdsWatched: state.adsWatched,
        maxAdsPerPeriod: MAX_ADS_PER_PERIOD,
        resetPeriod: periodKey,
        nextResetAt: getNextResetTime().toISOString(),
        multipliers: [...MULTIPLIERS],
        prizes: REWARDS.map((reward) => ({
          type: reward.type,
          amount: reward.amount,
          label: reward.label,
          weight: reward.weight,
          oddsPercent: Number((reward.weight / WEIGHT_TOTAL * 100).toFixed(6)),
        })),
      });
    } catch (error) {
      console.error("Spin status failed:", error);
      return res.status(500).json({ error: "Could not load Spin & win status" });
    }
  });

  app.post("/api/spin/use", requireAuth, async (req: any, res) => {
    const userId = String(req.user?.user?.id || "");
    if (!userId) return res.status(401).json({ error: "User not authenticated" });
    const multiplier = Number(req.body?.multiplier ?? 1);
    const requestId = req.body?.requestId;
    if (!MULTIPLIERS.has(multiplier)) return res.status(400).json({ error: "Choose a supported multiplier" });
    if (typeof requestId !== "string" || !/^[A-Za-z0-9_-]{12,100}$/.test(requestId)) {
      return res.status(400).json({ error: "A valid spin request ID is required" });
    }

    try {
      const result = await db.transaction(async (tx) => {
        const [prior] = await tx.select().from(spinHistory).where(and(
          eq(spinHistory.userId, userId),
          eq(spinHistory.requestId, requestId),
        )).limit(1);
        if (prior) {
          const [balance] = await tx.select({ availableSpins: spinData.extraSpins }).from(spinData).where(eq(spinData.userId, userId)).limit(1);
          return { reward: formatHistoryReward(prior), availableSpins: Number(balance?.availableSpins || 0), prizeIndex: -1, duplicate: true };
        }

        const state = await ensureSpinBalance(tx, userId);
        // Recheck after the balance row lock: another request with the same
        // id may have committed while this transaction was waiting.
        const [committedRetry] = await tx.select().from(spinHistory).where(and(
          eq(spinHistory.userId, userId),
          eq(spinHistory.requestId, requestId),
        )).limit(1);
        if (committedRetry) {
          return {
            reward: formatHistoryReward(committedRetry),
            availableSpins: Number(state.extraSpins || 0),
            prizeIndex: -1,
            duplicate: true,
          };
        }
        if (Number(state.extraSpins || 0) < multiplier) throw new Error("INSUFFICIENT_SPINS");
        await tx.update(spinData).set({
          extraSpins: sql`COALESCE(${spinData.extraSpins}, 0) - ${multiplier}`,
          updatedAt: new Date(),
        }).where(and(
          eq(spinData.userId, userId),
          sql`COALESCE(${spinData.extraSpins}, 0) >= ${multiplier}`,
        ));

        const chosen = chooseReward();
        const payout = Number((chosen.amount * multiplier).toFixed(10));
        const payoutText = decimalString(payout);
        const prizeLabel = displayReward(chosen.type, payout);

        if (chosen.type === "USD") {
          await tx.update(users).set({
            usdBalance: sql`COALESCE(${users.usdBalance}, 0) + ${payoutText}`,
            updatedAt: new Date(),
          }).where(eq(users.id, userId));
          await tx.insert(transactions).values({
            userId,
            amount: payoutText,
            type: "addition",
            source: "spin_reward",
            description: `Spin & win reward: ${prizeLabel}`,
            metadata: { currency: "USD", multiplier, requestId, prize: chosen.label },
          });
        } else if (chosen.type === "TON") {
          await tx.update(users).set({
            tonBalance: sql`COALESCE(${users.tonBalance}, 0) + ${payoutText}`,
            updatedAt: new Date(),
          }).where(eq(users.id, userId));
          await tx.insert(transactions).values({
            userId,
            amount: payoutText,
            type: "addition",
            source: "spin_reward",
            description: `Spin & win reward: ${prizeLabel}`,
            metadata: { currency: "TON", multiplier, requestId, prize: chosen.label },
          });
        }

        const [history] = await tx.insert(spinHistory).values({
          userId,
          rewardType: chosen.type,
          rewardAmount: payoutText,
          spinType: "paid",
          requestId,
          multiplier,
          prizeLabel,
        }).returning({ id: spinHistory.id });
        if (chosen.type === "SPINS") {
          await grantSpinsOnce(tx, userId, "prize", history.id, payout);
        }
        const [updated] = await tx.select({ availableSpins: spinData.extraSpins }).from(spinData).where(eq(spinData.userId, userId)).limit(1);
        return {
          reward: { type: chosen.type, amount: payout, label: prizeLabel, multiplier },
          availableSpins: Number(updated?.availableSpins || 0),
          prizeIndex: chosen.index,
          duplicate: false,
        };
      });
      return res.json({ success: true, ...result });
    } catch (error) {
      if (error instanceof Error && error.message === "INSUFFICIENT_SPINS") {
        return res.status(400).json({ error: `You need ${multiplier} spins for this multiplier` });
      }
      console.error("Spin failed:", error);
      return res.status(500).json({ error: "Spin could not be completed" });
    }
  });

  app.post("/api/spin/adwatch", requireAuth, adWatchRateLimit, async (req: any, res) => {
    const userId = String(req.user?.user?.id || "");
    const sessionId = req.body?.sessionId;
    if (!userId) return res.status(401).json({ error: "User not authenticated" });
    if (typeof sessionId !== "string" || sessionId.length < 10 || sessionId.length > 180) {
      return res.status(400).json({ error: "Start and verify an ad before claiming a spin" });
    }
    try {
      const [session] = await db.select().from(adSessions).where(eq(adSessions.id, sessionId)).limit(1);
      if (!session || session.userId !== userId || session.context !== "spin_ad") {
        return res.status(400).json({ error: "Invalid Spin ad session" });
      }
      if (session.status === "used") {
        const [award] = await db.select({ id: spinAwards.id }).from(spinAwards)
          .where(and(eq(spinAwards.source, "ad"), eq(spinAwards.sourceEventId, sessionId))).limit(1);
        if (award) {
          const [balance] = await db.select({ availableSpins: spinData.extraSpins, spinAdsWatched: spinData.spinAdsWatched }).from(spinData).where(eq(spinData.userId, userId)).limit(1);
          return res.json({ success: true, alreadyRewarded: true, availableSpins: Number(balance?.availableSpins || 0), adsWatched: Number(balance?.spinAdsWatched || 0) });
        }
      }
      if (session.status !== "pending" || Date.now() - new Date(session.registeredAt as any).getTime() > 15 * 60_000) {
        return res.status(400).json({ error: "This ad session is expired or already used" });
      }
      const sessionElapsedMs = Date.now() - new Date(session.registeredAt as any).getTime();
      const backgroundDuration = Number(req.body?.backgroundDuration || 0);
      const backgroundEntered = req.body?.backgroundEntered === true;
      if (session.adType === "monetag" && (sessionElapsedMs < 5_000 || ((backgroundEntered || backgroundDuration > 0) && backgroundDuration < 5_000))) {
        return res.status(400).json({ error: "Ad session ended before the five-second minimum", errorType: "monetag_minimum_duration" });
      }
      const [callback] = await db.select({ id: adRewardCallbacks.id }).from(adRewardCallbacks).where(and(
        eq(adRewardCallbacks.sessionId, sessionId),
        eq(adRewardCallbacks.userId, userId),
        eq(adRewardCallbacks.provider, session.adType),
      )).limit(1);
      if (!callback) return res.status(202).json({ success: false, pending: true, errorType: "provider_verification_pending", message: "Waiting for ad network verification" });

      const periodKey = storage.getResetPeriod(new Date());
      const result = await db.transaction(async (tx) => {
        const state = await ensureSpinBalance(tx, userId);
        let adsWatched = Number(state.spinAdsWatched || 0);
        if (state.spinPeriodKey !== periodKey) adsWatched = 0;
        if (adsWatched >= MAX_ADS_PER_PERIOD) return { capped: true, adsWatched };

        const [claimedSession] = await tx.update(adSessions).set({ status: "used", usedAt: new Date() }).where(and(
          eq(adSessions.id, sessionId), eq(adSessions.userId, userId), eq(adSessions.context, "spin_ad"), eq(adSessions.status, "pending"),
        )).returning({ id: adSessions.id });
        if (!claimedSession) return { duplicate: true, adsWatched };

        await tx.update(spinData).set({
          spinAdsWatched: adsWatched + 1,
          spinPeriodKey: periodKey,
          lastSpinDate: periodKey,
          updatedAt: new Date(),
        }).where(eq(spinData.userId, userId));
        await grantSpinsOnce(tx, userId, "ad", sessionId);
        const [updated] = await tx.select({ availableSpins: spinData.extraSpins }).from(spinData).where(eq(spinData.userId, userId)).limit(1);
        return { capped: false, duplicate: false, adsWatched: adsWatched + 1, availableSpins: Number(updated?.availableSpins || 0) };
      });
      if (result.capped) return res.status(429).json({ error: "Spin ad limit reached for this reset period", adsWatched: result.adsWatched, maxAdsPerPeriod: MAX_ADS_PER_PERIOD });
      if (result.duplicate) return res.status(409).json({ error: "This ad session has already been claimed" });
      return res.json({ success: true, spinEarned: true, ...result });
    } catch (error) {
      console.error("Spin ad claim failed:", error);
      return res.status(500).json({ error: "Could not claim Spin ad reward" });
    }
  });

  // Referral spins are granted by the server when the Admin-configured ad rule
  // activates a referral. Never accept a client call as proof of activation.
  app.post("/api/spin/invite", requireAuth, (_req, res) => {
    return res.status(403).json({ success: false, error: "Referral activation is verified by the server" });
  });

  app.use("/api/spin", (_req, res) => res.status(404).json({ error: "Unknown Spin endpoint" }));
}
