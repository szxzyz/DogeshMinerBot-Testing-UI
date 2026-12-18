// USD market valuation of a DOGS balance (display-only; never an earning currency).
// Total Value = DOGS Balance × Current DOGS Market Price.
export function marketValueUsd(balanceDogs: number, priceUsd: number | null | undefined): number | null {
  const balance = Number(balanceDogs);
  const price = Number(priceUsd);
  if (!Number.isFinite(balance) || balance < 0) return null;
  if (priceUsd == null || !Number.isFinite(price) || price <= 0) return null;
  return Math.round(balance * price * 1e8) / 1e8;
}

/** Formats a USD market price without inventing values (e.g. 0.0001 -> "$0.0001"). */
export function formatUsdPrice(priceUsd: number | null | undefined): string | null {
  if (priceUsd == null) return null;
  const price = Number(priceUsd);
  if (!Number.isFinite(price) || price <= 0) return null;
  if (price >= 1) return `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const decimals = Math.min(8, Math.max(2, Math.ceil(-Math.log10(price)) + 2));
  return `$${price.toFixed(decimals).replace(/0+$/, '').replace(/\.$/, '')}`;
}

/** Formats a USD valuation, e.g. 0.1 -> "$0.10"; values below one cent show "<$0.01". */
export function formatUsdValue(valueUsd: number | null | undefined): string | null {
  if (valueUsd == null) return null;
  const value = Number(valueUsd);
  if (!Number.isFinite(value) || value < 0) return null;
  if (value > 0 && value < 0.01) return "<$0.01";
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
