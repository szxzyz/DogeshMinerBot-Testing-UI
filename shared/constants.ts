export const APP_VERSION = "1.0.0";
// Legacy weekly referral and monthly-stars contests share this rank-based schedule.
export const WEEKLY_CONTEST_PRIZE_AMOUNTS_GRAM = ['0.50', '0.30', '0.20'] as const;
// Monthly Referral Contest prizes, ranks 1–20. The amounts total 10.00.
export const MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_GRAM = [
  '3.00', '1.70', '1.10', '0.80', '0.60', '0.50', '0.40', '0.30',
  '0.25', '0.25', '0.15', '0.15',
  '0.10', '0.10', '0.10', '0.10', '0.10', '0.10', '0.10', '0.10',
] as const;
export const REFERRAL_CONTEST_MIN_ACTIVE_FRIENDS = 3;
export const REFERRAL_CONTEST_FRIEND_MIN_EARNINGS_GRAM = '0.5000';
export const REFERRAL_CONTEST_FRIEND_MIN_ACTIVE_DAYS = 3;
// Automatic Ad Watch weekly contest prizes, ranks 1–10. The amounts total 0.50.
export const WEEKLY_AD_WATCH_PRIZE_AMOUNTS_GRAM = ['0.20', '0.10', '0.06', '0.04', '0.03', '0.02', '0.02', '0.01', '0.01', '0.01'] as const;
// Monthly Ad Watch contest prizes, ranks 1–30. The amounts total 5.00.
export const MONTHLY_AD_WATCH_PRIZE_AMOUNTS_GRAM = [
  '1.20', '0.70', '0.50', '0.35', '0.30', '0.20', '0.15',
  '0.10', '0.10', '0.10',
  '0.08', '0.08', '0.08', '0.08', '0.08', '0.08', '0.08', '0.08', '0.08', '0.08',
  '0.05', '0.05', '0.05', '0.05', '0.05', '0.05', '0.05', '0.05', '0.05', '0.05',
] as const;
export const MONTHLY_AD_WATCH_MIN_EARNINGS_GRAM = '0.5000';
export const DAILY_SITE_VISIT_REWARD_GRAM = '0.0002';
// Five qualifying days at two daily visits of 0.0002 each.
export const WEEKLY_AD_WATCH_MIN_EARNINGS_GRAM = '0.0100';
export const DAILY_SITE_VISIT_MIN_SECONDS = 10;
export const DAILY_SITE_VISIT_LINKS = [
  { id: '12467597', url: 'https://uplcm.com/4/12467597' },
  { id: '12467596', url: 'https://uplcm.com/4/12467596' },
] as const;
export const APP_COLORS = {
  primary: "#4aa8ff", // light blue
  background: "#000000", // pure black
  text: "#d9e6ff", // light white/blue
};
