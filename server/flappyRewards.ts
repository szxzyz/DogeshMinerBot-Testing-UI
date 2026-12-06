import { eligibleGameRewardMilli, rewardMilliForGameScore } from './gameRewardPolicy';

/** Shared Floppy Santa score mapping, returned as integer milli-USD. */
export const rewardMilliForScore = rewardMilliForGameScore;

/** Applies the shared $0.005 reset-period cap without floating-point arithmetic. */
export function eligibleRewardMilli(score: number, dailyEarned: number): number {
  return eligibleGameRewardMilli(rewardMilliForScore(score), dailyEarned);
}

export function milliUsd(value: number): string {
  return (value / 1000).toFixed(3);
}
