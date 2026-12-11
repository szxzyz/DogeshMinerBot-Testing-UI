export const APP_VERSION = "1.0.0";
export const SWAG_TO_USD = 100_000; // 100,000 GEM = 1 USDT
// Legacy weekly referral and monthly-stars contests share this rank-based schedule.
export const WEEKLY_CONTEST_PRIZE_AMOUNTS_USD = ['0.50', '0.30', '0.20'] as const;
// Monthly Referral Contest prizes, ranks 1–20. The amounts total $10.00.
export const MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD = [
  '3.00', '1.70', '1.10', '0.80', '0.60', '0.50', '0.40', '0.30',
  '0.25', '0.25', '0.15', '0.15',
  '0.10', '0.10', '0.10', '0.10', '0.10', '0.10', '0.10', '0.10',
] as const;
export const REFERRAL_CONTEST_MIN_ACTIVE_FRIENDS = 3;
export const REFERRAL_CONTEST_FRIEND_MIN_EARNINGS_USD = '0.5000';
export const REFERRAL_CONTEST_FRIEND_MIN_ACTIVE_DAYS = 3;
// Automatic Ad Watch weekly contest prizes, ranks 1–10. The amounts total $0.50.
export const WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD = ['0.20', '0.10', '0.06', '0.04', '0.03', '0.02', '0.02', '0.01', '0.01', '0.01'] as const;
// Monthly Ad Watch contest prizes, ranks 1–30. The amounts total $5.00.
export const MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD = [
  '1.20', '0.70', '0.50', '0.35', '0.30', '0.20', '0.15',
  '0.10', '0.10', '0.10',
  '0.08', '0.08', '0.08', '0.08', '0.08', '0.08', '0.08', '0.08', '0.08', '0.08',
  '0.05', '0.05', '0.05', '0.05', '0.05', '0.05', '0.05', '0.05', '0.05', '0.05',
] as const;
export const MONTHLY_AD_WATCH_MIN_EARNINGS_USD = '0.5000';
export const DAILY_SITE_VISIT_REWARD_USD = '0.0002';
export const DAILY_SITE_VISIT_MIN_SECONDS = 10;
export const DAILY_SITE_VISIT_LINKS = [
  { id: '12467597', url: 'https://uplcm.com/4/12467597' },
  { id: '12467596', url: 'https://uplcm.com/4/12467596' },
  { id: '12467595', url: 'https://uplcm.com/4/12467595' },
  { id: '12467594', url: 'https://uplcm.com/4/12467594' },
  { id: '12467593', url: 'https://uplcm.com/4/12467593' },
  { id: '12467592', url: 'https://uplcm.com/4/12467592' },
  { id: '12467587', url: 'https://uplcm.com/4/12467587' },
  { id: '12467586', url: 'https://uplcm.com/4/12467586' },
  { id: '12467585', url: 'https://uplcm.com/4/12467585' },
  { id: '12467584', url: 'https://uplcm.com/4/12467584' },
  { id: '12467583', url: 'https://uplcm.com/4/12467583' },
  { id: '12467582', url: 'https://uplcm.com/4/12467582' },
  { id: '12467581', url: 'https://uplcm.com/4/12467581' },
  { id: '12467580', url: 'https://uplcm.com/4/12467580' },
  { id: '12467579', url: 'https://uplcm.com/4/12467579' },
  { id: '12467578', url: 'https://uplcm.com/4/12467578' },
  { id: '12467577', url: 'https://uplcm.com/4/12467577' },
  { id: '12467576', url: 'https://uplcm.com/4/12467576' },
  { id: '9771441', url: 'https://uplcm.com/4/9771441' },
  { id: '10266101', url: 'https://uplcm.com/4/10266101' },
] as const;
export const APP_COLORS = {
  primary: "#4aa8ff", // light blue
  background: "#000000", // pure black
  text: "#d9e6ff", // light white/blue
};

/**
 * Convert SWAG to USD
 * @param powAmount - Amount in SWAG
 * @returns Amount in USDT (GEM / 100,000)
 */
export function powToUSD(powAmount: number | string): number {
  const numValue = typeof powAmount === 'string' ? parseFloat(powAmount) : powAmount;
  return numValue / SWAG_TO_USD;
}

/**
 * Convert USD to SWAG
 * @param usdAmount - Amount in USD
 * @returns Amount in GEM (USDT * 100,000)
 */
export function usdToSWAG(usdAmount: number | string): number {
  const numValue = typeof usdAmount === 'string' ? parseFloat(usdAmount) : usdAmount;
  return Math.round(numValue * SWAG_TO_USD);
}

/**
 * Format large numbers into compact format (1k, 1.2M, 1B, 1T)
 * @param num - Number to format
 * @returns Formatted string (e.g., "1.2M", "154k", "24B", "1.5T")
 */
export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000_000_000) {
    return (num / 1_000_000_000_000).toFixed(1).replace(/\.0$/, '') + 'T';
  }
  if (num >= 1_000_000_000) {
    return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  }
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  }
  if (num >= 1_000) {
    return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
  }
  return num.toString();
}
