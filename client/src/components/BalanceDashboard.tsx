import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import type { CSSProperties } from 'react';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import { formatUserReward } from '@/lib/rewardFormat';
import { BalanceFireIcon, StatisticsIcon } from '@/components/TaskRewardIcons';
import { marketValueUsd, formatUsdPrice, formatUsdValue } from '../../../shared/marketValuation';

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
          <div style={{ color: 'rgba(85,168,232,0.85)', fontSize: 10, fontWeight: 850, letterSpacing: '0.15em' }}>LAST {period} DAYS</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}><strong style={{ color: '#fff', fontSize: 21, lineHeight: 1.1, letterSpacing: '-0.045em' }}>+{formatUserReward(periodEarned)}</strong><span style={{ color: 'rgba(233,213,255,0.78)', fontSize: 10 }}>earned</span></div>
        </div>
        <div className="filter-button-group" style={{ display: 'flex', gap: 6 }}>
          {([7, 30] as const).map(days => <button key={days} type="button" aria-pressed={period === days} onClick={() => setPeriod(days)} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 30, padding: '0 8px', border: period === days ? '1px solid rgba(85,168,232,0.38)' : 0, background: period === days ? 'linear-gradient(90deg, #25527C, #326B9C)' : '#1E2A36', color: period === days ? '#fff' : 'rgba(255,255,255,0.68)', fontSize: 11, fontWeight: 800 }}>{days} days</button>)}
        </div>
      </div>
    </section>
  );
}

export default function BalanceDashboard({ showEarnings = true, onWithdraw }: { showEarnings?: boolean; onWithdraw?: () => void }) {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 15_000, refetchInterval: 30_000 });
  const { data: earningsData } = useQuery<any>({
    queryKey: ['/api/earnings', 'balance-dashboard'],
    queryFn: async () => (await fetch('/api/earnings?category=all&limit=100', { credentials: 'include' })).json(),
    retry: false, staleTime: 15_000,
  });
  const { data: board } = useQuery<any>({ queryKey: ['/api/leaderboard'], retry: false, staleTime: 60_000 });
  // Reuses the existing cached market-price source (server caches 120s).
  const pricesQuery = useQuery<any>({
    queryKey: ['/api/market/prices'],
    queryFn: async () => {
      const response = await fetch('/api/market/prices', { credentials: 'include' });
      if (!response.ok) throw new Error('unavailable');
      return response.json();
    },
    retry: 1, staleTime: 60_000,
  });
  const balance = Math.max(0, Number(user?.gramBalance ?? user?.earningBalance ?? 0) || 0);
  const withdrawalMinimum = Math.max(0, Number(appSettings?.minimumWithdrawalGRAM ?? 0.1) || 0.1);
  const progress = withdrawalMinimum > 0 ? Math.min(100, (balance / withdrawalMinimum) * 100) : 0;
  const todayRows: any[] = earningsData?.earnings ?? (Array.isArray(earningsData) ? earningsData : []);
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const todayEarned = todayRows.reduce((s: number, e: any) => {
    const t = e.createdAt ? new Date(e.createdAt).getTime() : 0;
    return t >= startOfToday.getTime() ? s + Math.max(0, Number(e.amount || 0)) : s;
  }, 0);
  const totalEarned = Math.max(0, Number(user?.totalEarned ?? 0) || 0);

  const coins: any[] = Array.isArray(pricesQuery.data?.coins) ? pricesQuery.data.coins : [];
  const dogsCoin = coins.find((c: any) => c?.id === 'dogs' || String(c?.symbol || '').toUpperCase() === 'DOGS');
  const rawPrice = dogsCoin && Number(dogsCoin.priceUsd) > 0 ? Number(dogsCoin.priceUsd) : null;
  const priceLabel = rawPrice != null
    ? (formatUsdPrice(rawPrice) ?? 'unavailable')
    : pricesQuery.isLoading ? '…' : 'unavailable';
  const value = marketValueUsd(balance, rawPrice);
  const valueLabel = rawPrice == null
    ? (pricesQuery.isLoading ? '…' : '—')
    : (formatUsdValue(value) ?? '—');
  const openWithdraw = () => (onWithdraw ? onWithdraw() : setWithdrawOpen(true));

  return (
    <>
      <section className="angular-page-card home-card-surface balance-dashboard-card" aria-label="Balance dashboard" style={{ position: 'relative', overflow: 'hidden', marginBottom: 10, padding: '10px 12px 6px', boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
          <span style={{ fontSize: 11, letterSpacing: '0.16em', fontWeight: 850, color: '#9AA8B6' }}>BALANCE</span>
          <span className="angular-cut-control" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 8px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', color: '#FFFFFF', fontSize: 11, fontWeight: 750 }}><BalanceFireIcon size={18} />1 day in a row</span>
        </div>

        <div style={{ fontSize: 'clamp(34px, 10vw, 44px)', lineHeight: 1, fontWeight: 950, letterSpacing: '-0.065em', fontVariantNumeric: 'tabular-nums', marginBottom: 4 }}>
          {formatUserReward(balance)} <span style={{ fontSize: 15, letterSpacing: 0, color: '#9AA8B6' }}>DOGS</span>
        </div>
        <div aria-label="DOGS market valuation" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 11, lineHeight: 1.3, fontWeight: 700, color: '#9AA8B6', marginBottom: 8, fontVariantNumeric: 'tabular-nums' }}>
          <span>DOGS Price <strong style={{ color: '#fff' }}>{priceLabel}</strong></span>
          <span>Total Value <strong style={{ color: '#fff' }}>{valueLabel}</strong></span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 9 }}>
          {todayEarned > 0 && (
            <span className="angular-cut-control" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 9px', background: 'rgba(32,217,135,0.1)', color: '#20D987', fontSize: 11, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#20D987' }} />+{formatUserReward(todayEarned)} DOGS accruing
            </span>
          )}
        </div>
        <div style={{ height: 7, overflow: 'hidden', background: 'rgba(0,0,0,0.2)', marginBottom: 5, borderRadius: 999 }}><div style={{ width: `${progress}%`, height: '100%', background: '#E9B64D', boxShadow: 'none', borderRadius: 999 }} /></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 10, color: '#9AA8B6', fontSize: 11, lineHeight: 1.3, fontWeight: 600 }}>
          <span>You can withdraw from <strong style={{ color: '#fff' }}>{formatUserReward(withdrawalMinimum)} DOGS</strong></span>
          <span style={{ whiteSpace: 'nowrap' }}><strong style={{ color: '#fff' }}>{formatUserReward(Math.max(0, withdrawalMinimum - balance))}</strong> to go</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, paddingTop: 10, marginBottom: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <DashStat label="TODAY" value={`+${formatUserReward(todayEarned)}`} />
          <DashStat label="EARNED" value={formatUserReward(totalEarned)} />
          <DashStat label="RANK" value={board?.me?.rank ? `#${board.me.rank}` : '—'} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button type="button" onClick={() => setLocation('/statistics')} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 42, border: 0, background: '#17212C', color: '#fff', fontSize: 13, fontWeight: 900, boxShadow: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}><StatisticsIcon size={24} /> Payout Proof</button>
          <button type="button" onClick={openWithdraw} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 42, border: 0, background: '#17212C', color: '#fff', fontSize: 13, fontWeight: 900, boxShadow: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>Withdraw</button>
        </div>

      </section>
      {showEarnings && <EarningsPeriodCard />}
      {!onWithdraw && <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balance} />}
    </>
  );
}

function DashStat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 10, letterSpacing: '0.14em', fontWeight: 850, color: '#9AA8B6' }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 900, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>{value}</div>
    </div>
  );
}
