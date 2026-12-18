// DOGS mining calculations (pure functions, shared by server + tests).
// Spec: 1 GH = 0.42 DOGS/hour; sessions run 4 hours.
export const DOGS_PER_GH_PER_HOUR = 0.42;
export const MINING_SESSION_SECONDS = 4 * 60 * 60;
export const MINING_DAILY_BONUS_GH = 0.5;
export const MINING_BONUS_COOLDOWN_SECONDS = 24 * 60 * 60;
export const DOGS_CHANNEL_BOT_TASK_REWARD = 25;
export const DOGS_MIN_WITHDRAWAL = 500;
export const DOGS_MAX_WITHDRAWAL = 1000;
export const DOGS_WITHDRAWAL_FEE_PERCENT = 7;

export function round8(n: number): number {
  return Math.round(n * 100000000) / 100000000;
}

/** DOGS earned per hour at a given mining power. */
export function hourlyDogs(powerGh: number): number {
  return round8(Math.max(0, powerGh) * DOGS_PER_GH_PER_HOUR);
}

/** DOGS earned for a full 4-hour session at a given mining power. */
export function sessionDogs(powerGh: number): number {
  return round8(hourlyDogs(powerGh) * (MINING_SESSION_SECONDS / 3600));
}

/** DOGS accrued after `elapsedSeconds` of a session (capped at session length). */
export function accruedDogs(powerGh: number, elapsedSeconds: number): number {
  const capped = Math.min(Math.max(0, elapsedSeconds), MINING_SESSION_SECONDS);
  return round8((Math.max(0, powerGh) * DOGS_PER_GH_PER_HOUR * capped) / 3600);
}

/** Seconds left in a session that started `elapsedSeconds` ago. */
export function remainingSeconds(elapsedSeconds: number): number {
  return Math.max(0, MINING_SESSION_SECONDS - Math.max(0, elapsedSeconds));
}

/** Withdrawal validation per DOGS spec: 500–1000 DOGS, 7% fee. */
export function withdrawalQuote(amountDogs: number): { ok: boolean; fee: number; net: number; error?: string } {
  const amount = Number(amountDogs);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, fee: 0, net: 0, error: 'Amount must be positive' };
  if (amount < DOGS_MIN_WITHDRAWAL) return { ok: false, fee: 0, net: 0, error: `Minimum withdrawal is ${DOGS_MIN_WITHDRAWAL.toFixed(2)} DOGS` };
  if (amount > DOGS_MAX_WITHDRAWAL) return { ok: false, fee: 0, net: 0, error: `Maximum withdrawal is ${DOGS_MAX_WITHDRAWAL.toFixed(2)} DOGS` };
  const fee = round8((amount * DOGS_WITHDRAWAL_FEE_PERCENT) / 100);
  return { ok: true, fee, net: round8(amount - fee) };
}
