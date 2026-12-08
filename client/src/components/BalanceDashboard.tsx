import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import type { CSSProperties } from 'react';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import { formatUserReward } from '@/lib/rewardFormat';
import { BalanceFireIcon, StatisticsIcon } from '@/components/TaskRewardIcons';

const noopButtonStyle: CSSProperties = { transform: 'none', cursor: 'default' };

export function EarningsPeriodCard() {
  const [period, setPeriod] = useState<7 | 30>(7);
  const { data: earnings } = useQuery<Array<{ date: string; amount: number }>>({
    queryKey: ['/api/earnings/chart', period],
    queryFn: async () => {
      const response = await fetch(`/api/earnings/chart?period=${period === 7 ? 'week' : '30days'}`, { credentials: 'include' });
      return response.ok ? response.json() : [];
    }, retry: false, staleTime: 60_000,
  });
  const periodEarned = (earnings ?? []).reduce((total, item) => total + (Number(item.amount) || 0), 0);

  return (
    <section className="angular-page-card home-card-surface balance-dashboard-earnings" aria-label="Recent earnings" style={{ position: 'relative', overflow: 'hidden', marginTop: 12, marginBottom: 10, padding: '10px 12px 11px', boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 7 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'rgba(249, 214, 1,0.92)', fontSize: 10, fontWeight: 850, letterSpacing: '0.15em' }}>LAST {period} DAYS</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}><strong style={{ color: '#EFEFEF', fontSize: 21, lineHeight: 1.1, letterSpacing: '-0.045em' }}>+{formatUserReward(periodEarned)}</strong><span style={{ color: 'rgba(239, 239, 239,0.78)', fontSize: 10 }}>earned</span></div>
        </div>
        <div className="filter-button-group" style={{ display: 'flex', gap: 6 }}>
          {([7, 30] as const).map(days => <button key={days} type="button" aria-pressed={period === days} onClick={() => setPeriod(days)} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 30, padding: '0 8px', border: period === days ? '1px solid rgba(183, 204, 255,0.38)' : 0, background: period === days ? 'linear-gradient(90deg, #3670FF, #4A82FF)' : '#242424', color: period === days ? '#EFEFEF' : 'rgba(255,255,255,0.68)', fontSize: 11, fontWeight: 800 }}>{days} days</button>)}
        </div>
      </div>
    </section>
  );
}

export default function BalanceDashboard({ showEarnings = true }: { showEarnings?: boolean }) {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 15_000, refetchInterval: 30_000 });
  const balance = Math.max(0, Number(user?.usdBalance ?? user?.earningBalance ?? 0) || 0);
  const withdrawalMinimum = Math.max(0, Number(appSettings?.minimumWithdrawalUSD ?? 0.1) || 0.1);
  const progress = withdrawalMinimum > 0 ? Math.min(100, (balance / withdrawalMinimum) * 100) : 0;

  return (
    <>
      <section className="angular-page-card home-card-surface balance-dashboard-card" aria-label="Balance dashboard" style={{ position: 'relative', overflow: 'hidden', marginBottom: 10, padding: '14px 12px 8px', boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
          <span style={{ fontSize: 11, letterSpacing: '0.16em', fontWeight: 850, color: 'rgba(239, 239, 239, 0.78)' }}>BALANCE</span>
          <span className="angular-cut-control" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 8px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', color: '#EFEFEF', fontSize: 11, fontWeight: 750 }}><BalanceFireIcon size={18} />1 day in a row</span>
        </div>

        <div style={{ color: '#F9D601', fontSize: 'clamp(42px, 12vw, 54px)', lineHeight: 1, fontWeight: 950, letterSpacing: '-0.065em', fontVariantNumeric: 'tabular-nums', marginBottom: 10, textShadow: '0 1px 0 rgba(0,0,0,0.18)' }}>{formatUserReward(balance)}</div>
        <div style={{ height: 7, overflow: 'hidden', background: 'rgba(0,0,0,0.2)', marginBottom: 7, borderRadius: 999 }}><div style={{ width: `${progress}%`, height: '100%', background: '#F9D601', boxShadow: 'none', borderRadius: 999 }} /></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 11, color: 'rgba(239, 239, 239,0.82)', fontSize: 11, lineHeight: 1.3, fontWeight: 600 }}>
          <span>You can withdraw from <strong style={{ color: '#EFEFEF' }}>{formatUserReward(withdrawalMinimum)}</strong></span>
          <span style={{ whiteSpace: 'nowrap' }}><strong style={{ color: '#EFEFEF' }}>{formatUserReward(Math.max(0, withdrawalMinimum - balance))}</strong> to go</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button type="button" onClick={() => setLocation('/statistics')} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 42, border: 0, background: '#1E1E1E', color: '#EFEFEF', fontSize: 13, fontWeight: 900, boxShadow: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}><StatisticsIcon size={24} /> Statistics</button>
          <button type="button" onClick={() => setWithdrawOpen(true)} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 42, border: 0, background: '#3670FF', color: '#EFEFEF', fontSize: 13, fontWeight: 850, boxShadow: 'none' }}>Withdraw</button>
        </div>

      </section>
      {showEarnings && <EarningsPeriodCard />}
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balance} />
    </>
  );
}
