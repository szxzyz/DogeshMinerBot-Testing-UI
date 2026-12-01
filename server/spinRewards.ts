import { sql } from "drizzle-orm";
import { spinAwards, spinData } from "../shared/schema";

/** Ensure the per-user spin balance exists; callers should invoke this in their transaction. */
export async function ensureSpinBalance(tx: any, userId: string) {
  await tx.insert(spinData).values({
    userId,
    freeSpinUsed: true,
    extraSpins: 0,
    spinAdsWatched: 0,
    inviteSpinsEarned: 0,
  }).onConflictDoNothing({ target: spinData.userId });
  const [row] = await tx.select().from(spinData).where(sql`${spinData.userId} = ${userId}`).for("update");
  if (!row) throw new Error("Could not initialize spin balance");
  return row;
}

/**
 * Add spins for a server-verified event. A unique source+event ID is the
 * idempotency gate, and the ledger insert and balance increment share a tx.
 */
export async function grantSpinsOnce(
  tx: any,
  userId: string,
  source: "ad" | "task" | "referral" | "prize",
  sourceEventId: string,
  spins = 1,
) {
  if (!Number.isInteger(spins) || spins <= 0) throw new Error("Spin award must be a positive integer");
  const [award] = await tx.insert(spinAwards).values({
    userId,
    source,
    sourceEventId,
    spins,
  }).onConflictDoNothing().returning({ id: spinAwards.id });
  if (!award) return false;

  await tx.insert(spinData).values({
    userId,
    freeSpinUsed: true,
    extraSpins: 0,
    spinAdsWatched: 0,
    inviteSpinsEarned: 0,
  }).onConflictDoNothing({ target: spinData.userId });

  const updates: Record<string, unknown> = {
    extraSpins: sql`COALESCE(${spinData.extraSpins}, 0) + ${spins}`,
    updatedAt: new Date(),
  };
  if (source === "referral") {
    updates.inviteSpinsEarned = sql`COALESCE(${spinData.inviteSpinsEarned}, 0) + ${spins}`;
  }
  const [updated] = await tx.update(spinData).set(updates).where(sql`${spinData.userId} = ${userId}`).returning({ userId: spinData.userId });
  if (!updated) throw new Error("Could not credit spin balance");
  return true;
}
