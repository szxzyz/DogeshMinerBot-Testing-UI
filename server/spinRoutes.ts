import type { Express } from "express";
import crypto from "crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { referrals, spinData, spinHistory, transactions, users } from "../shared/schema";
import { db } from "./db";
import { requireAuth } from "./auth";
import { ensureSpinBalance, grantSpinsOnce } from "./spinRewards";

const BASE_COOLDOWN_MS = 4 * 60 * 60 * 1000;
const FRIEND_SPEEDUP = 0.003;
const WEIGHT_TOTAL = 960;
const REWARDS = [
  { type: "USD", amount: 0.0003, label: "$0.0003", weight: 850 },
  { type: "TON", amount: 0.01, label: "0.01 TON", weight: 20 },
  { type: "USD", amount: 0.002, label: "$0.002", weight: 22 },
  { type: "TON", amount: 0.03, label: "0.03 TON", weight: 50 },
  { type: "USD", amount: 0.005, label: "$0.005", weight: 6 },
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
  return `${decimalString(amount)} TON`;
}

function formatHistoryReward(history: any) {
  return {
    type: history.rewardType,
    amount: Number(history.rewardAmount),
    label: history.prizeLabel || displayReward(history.rewardType, Number(history.rewardAmount)),
    multiplier: 1,
  };
}

async function getActiveFriendCount(tx: any, userId: string) {
  const rows = await tx.select({ id: referrals.id })
    .from(referrals)
    .innerJoin(users, eq(users.id, referrals.refereeId))
    .where(and(
      eq(referrals.referrerId, userId),
      inArray(referrals.status, ["completed", "active"]),
      sql`COALESCE(${users.banned}, false) = false`,
    ));
  return rows.length;
}

function cooldownMs(activeFriends: number) {
  return Math.max(60_000, Math.round(BASE_COOLDOWN_MS * Math.max(0, 1 - activeFriends * FRIEND_SPEEDUP)));
}

async function getFreeSpinState(tx: any, userId: string, activeFriends: number) {
  const [lastFreeSpin] = await tx.select({ createdAt: spinHistory.createdAt })
    .from(spinHistory)
    .where(and(eq(spinHistory.userId, userId), eq(spinHistory.spinType, "free")))
    .orderBy(desc(spinHistory.createdAt))
    .limit(1);
  const cooldown = cooldownMs(activeFriends);
  const nextFreeSpinAt = lastFreeSpin?.createdAt
    ? new Date(new Date(lastFreeSpin.createdAt).getTime() + cooldown)
    : null;
  const freeSpinAvailable = !nextFreeSpinAt || nextFreeSpinAt.getTime() <= Date.now();
  return { freeSpinAvailable, nextFreeSpinAt: freeSpinAvailable ? null : nextFreeSpinAt, cooldown };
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
    for (const referral of rows) await grantSpinsOnce(tx, userId, "referral", referral.id);
  });
}

export function registerSpinRoutes(app: Express) {
  app.get("/api/spin/status", requireAuth, async (req: any, res) => {
    try {
      const userId = String(req.user?.user?.id || "");
      if (!userId) return res.status(401).json({ error: "User not authenticated" });
      await syncAlreadyActiveReferrals(userId);
      const state = await db.transaction(async (tx) => {
        const row = await ensureSpinBalance(tx, userId);
        const activeFriends = await getActiveFriendCount(tx, userId);
        const free = await getFreeSpinState(tx, userId, activeFriends);
        return { row, activeFriends, free };
      });
      return res.json({
        success: true,
        freeSpinAvailable: state.free.freeSpinAvailable,
        referralSpins: Number(state.row.extraSpins || 0),
        activeFriends: state.activeFriends,
        cooldownHours: Number((state.free.cooldown / 3_600_000).toFixed(4)),
        nextFreeSpinAt: state.free.nextFreeSpinAt?.toISOString() || null,
        prizes: REWARDS.map((reward) => ({
          type: reward.type,
          amount: reward.amount,
          label: reward.label,
          oddsPercent: Number((reward.weight / WEIGHT_TOTAL * 100).toFixed(6)),
        })),
      });
    } catch (error) {
      console.error("Spin status failed:", error);
      return res.status(500).json({ error: "Could not load Spin status" });
    }
  });

  app.post("/api/spin/use", requireAuth, async (req: any, res) => {
    const userId = String(req.user?.user?.id || "");
    const requestId = req.body?.requestId;
    if (!userId) return res.status(401).json({ error: "User not authenticated" });
    if (typeof requestId !== "string" || !/^[A-Za-z0-9_-]{12,100}$/.test(requestId)) {
      return res.status(400).json({ error: "A valid spin request ID is required" });
    }

    try {
      const result = await db.transaction(async (tx) => {
        const [prior] = await tx.select().from(spinHistory).where(and(
          eq(spinHistory.userId, userId),
          eq(spinHistory.requestId, requestId),
        )).limit(1);
        if (prior) return { reward: formatHistoryReward(prior), prizeIndex: -1, duplicate: true };

        const state = await ensureSpinBalance(tx, userId);
        const activeFriends = await getActiveFriendCount(tx, userId);
        const free = await getFreeSpinState(tx, userId, activeFriends);
        const referralSpins = Number(state.extraSpins || 0);
        const useFreeSpin = free.freeSpinAvailable;
        if (!useFreeSpin && referralSpins < 1) throw new Error("SPIN_COOLDOWN");

        if (!useFreeSpin) {
          await tx.update(spinData).set({
            extraSpins: sql`COALESCE(${spinData.extraSpins}, 0) - 1`,
            updatedAt: new Date(),
          }).where(and(eq(spinData.userId, userId), sql`COALESCE(${spinData.extraSpins}, 0) >= 1`));
        }

        const chosen = chooseReward();
        const payout = Number(chosen.amount.toFixed(10));
        const payoutText = decimalString(payout);
        const prizeLabel = displayReward(chosen.type, payout);
        const metadata = { currency: chosen.type, requestId, spinSource: useFreeSpin ? "free" : "referral" };
        if (chosen.type === "USD") {
          await tx.update(users).set({ usdBalance: sql`COALESCE(${users.usdBalance}, 0) + ${payoutText}`, updatedAt: new Date() }).where(eq(users.id, userId));
        } else {
          await tx.update(users).set({ tonBalance: sql`COALESCE(${users.tonBalance}, 0) + ${payoutText}`, updatedAt: new Date() }).where(eq(users.id, userId));
        }
        await tx.insert(transactions).values({ userId, amount: payoutText, type: "addition", source: "spin_reward", description: `Spin reward: ${prizeLabel}`, metadata });
        await tx.insert(spinHistory).values({ userId, rewardType: chosen.type, rewardAmount: payoutText, spinType: useFreeSpin ? "free" : "referral", requestId, multiplier: 1, prizeLabel });
        const [updated] = await tx.select({ availableSpins: spinData.extraSpins }).from(spinData).where(eq(spinData.userId, userId)).limit(1);
        return { reward: { type: chosen.type, amount: payout, label: prizeLabel, multiplier: 1 }, availableSpins: Number(updated?.availableSpins || 0), prizeIndex: chosen.index, duplicate: false };
      });
      return res.json({ success: true, ...result });
    } catch (error) {
      if (error instanceof Error && error.message === "SPIN_COOLDOWN") return res.status(400).json({ error: "Your next free spin is still on cooldown" });
      console.error("Spin failed:", error);
      return res.status(500).json({ error: "Spin could not be completed" });
    }
  });

  // Ads and tasks no longer grant spins. Keep this explicit response for stale clients.
  app.post("/api/spin/adwatch", requireAuth, (_req, res) => res.status(410).json({ error: "Ads no longer grant spins" }));
  app.post("/api/spin/invite", requireAuth, (_req, res) => res.status(403).json({ success: false, error: "Referral activation is verified by the server" }));
  app.use("/api/spin", (_req, res) => res.status(404).json({ error: "Unknown Spin endpoint" }));
}
