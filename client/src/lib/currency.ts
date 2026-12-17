// DOGS-only currency presentation (spec: exactly 2 decimal places,
// e.g. "0.02 DOGS", "25.00 DOGS"). Internal stored precision stays 8dp;
// display rounds to 2dp. Market-price quotes (MarketSections) are factual
// DOGS prices and intentionally do not use this helper.
export function dogsAmount(value: number | string | null | undefined): string {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}

export function formatDogs(value: number | string | null | undefined): string {
  return `${dogsAmount(value)} DOGS`;
}
