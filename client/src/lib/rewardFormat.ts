export function formatUserReward(value: string | number | null | undefined): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? `${amount.toFixed(4)} GRAM` : '0.0000 GRAM';
}
