const SCORE_REWARDS: Array<[number, number]> = [
  [0, 1],   // $0.001
  [20, 2],  // $0.002
  [50, 3],  // $0.003
  [100, 5], // $0.005
  [150, 10],// $0.010
];

/** Returns the score reward in integer milli-USD units. */
export function rewardMilliForScore(score: number): number {
  return [...SCORE_REWARDS].reverse().find(([min]) => score >= min)?.[1] ?? 1;
}

/** Applies the remaining daily cap without floating-point currency arithmetic. */
export function eligibleRewardMilli(score: number, dailyEarned: number): number {
  const remainingMilli = Math.max(0, 50 - Math.round(dailyEarned * 1000));
  return Math.min(rewardMilliForScore(score), remainingMilli);
}

export function milliUsd(value: number): string {
  return (value / 1000).toFixed(3);
}
