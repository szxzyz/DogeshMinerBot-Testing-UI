import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Bell, Check, CircleDollarSign, Clock3, Gamepad2, Gift, ListChecks, Play, ShieldCheck, Sparkles, UsersRound, WalletCards } from 'lucide-react';
import Layout from '@/components/Layout';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import { formatUserReward } from '@/lib/rewardFormat';

type EarningPoint = { date: string; amount: number };

export default function Home() {
  const [, setLocation] = useLocation();
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: earnings = [] } = useQuery<EarningPoint[]>({
    queryKey: ['/api/earnings/chart', 'week'],
    queryFn: async () => {
      const response = await fetch('/api/earnings/chart?period=week', { credentials: 'include' });
      return response.ok ? response.json() : [];
    }, retry: false, staleTime: 60_000,
  });
  const balance = Math.max(0, Number(user?.usdBalance ?? user?.earningBalance ?? 0) || 0);
  const weekEarned = useMemo(() => earnings.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [earnings]);
  const todayEarned = useMemo(() => earnings.filter((item) => new Date(item.date).toDateString() === new Date().toDateString()).reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [earnings]);
  const todayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase();
  const name = user?.firstName || user?.username || 'there';
  const transactions = [...earnings].filter((item) => Number(item.amount) > 0).slice(-3).reverse();
  const go = (path: string) => setLocation(path);

  return <Layout>
    <main className="ad2cash-screen ad2cash-home">
      <header className="ad2cash-topbar">
        <div className="ad2cash-brand"><span className="ad2cash-brand-mark"><CircleDollarSign size={19} /></span><span>Ad2Cash</span></div>
        <button className="ad2cash-icon-button" aria-label="Notifications" type="button"><Bell size={18} /><i /></button>
      </header>
      <section className="ad2cash-welcome"><div><p className="ad2cash-eyebrow">{todayLabel}</p><h1>Good to see you, {name}</h1><p>Your rewards, all in one place.</p></div><div className="ad2cash-avatar" aria-label="Profile">{String(name).slice(0, 1).toUpperCase()}</div></section>

      <section className="ad2cash-balance-card" aria-label="Total balance">
        <div className="ad2cash-balance-head"><div><span className="ad2cash-eyebrow">TOTAL BALANCE</span><div className="ad2cash-balance-amount">${formatUserReward(balance)}<span>USD</span></div></div><span className="ad2cash-balance-icon"><WalletCards size={22} /></span></div>
        <div className="ad2cash-balance-stats"><div><span>Today's earnings</span><strong>${formatUserReward(todayEarned)}</strong></div><div><span>Earned this week</span><strong>${formatUserReward(weekEarned)}</strong></div></div>
        <div className="ad2cash-actions"><button className="ad2cash-button ad2cash-button-primary" type="button" onClick={() => go('/mission')}><Sparkles size={16} />Earn now</button><button className="ad2cash-button ad2cash-button-secondary" type="button" onClick={() => setWithdrawOpen(true)}><ArrowUpRight size={16} />Withdraw</button></div>
        <div className="ad2cash-card-orbit" aria-hidden="true"><svg viewBox="0 0 170 116"><circle cx="119" cy="50" r="43"/><circle cx="119" cy="50" r="30"/><path d="M13 98c26-29 53-42 79-37s45-8 65-40"/><circle className="ad2cash-orbit-dot" cx="157" cy="21" r="4"/></svg></div>
      </section>

      <section className="ad2cash-section"><div className="ad2cash-section-heading"><h2>Explore</h2><button type="button" onClick={() => go('/mission')}>See all <ArrowRight size={14} /></button></div>
        <div className="ad2cash-quick-grid">
          <button className="ad2cash-quick-card" type="button" onClick={() => go('/mission')}><span className="ad2cash-quick-icon blue"><Play size={18} /></span><strong>Watch ads</strong><small>Short videos, real rewards</small></button>
          <button className="ad2cash-quick-card" type="button" onClick={() => go('/mission')}><span className="ad2cash-quick-icon violet"><ListChecks size={18} /></span><strong>Complete tasks</strong><small>Explore new opportunities</small></button>
          <button className="ad2cash-quick-card" type="button" onClick={() => go('/mission?section=daily-quests')}><span className="ad2cash-quick-icon amber"><Gift size={18} /></span><strong>Daily bonus</strong><small>Check in and collect</small></button>
          <button className="ad2cash-quick-card" type="button" onClick={() => go('/game')}><span className="ad2cash-quick-icon cyan"><Gamepad2 size={18} /></span><strong>Play games</strong><small>Fun with a reward</small></button>
        </div>
      </section>

      <section className="ad2cash-section ad2cash-activity-section"><div className="ad2cash-section-heading"><h2>Recent activity</h2><button type="button" onClick={() => go('/wallet')}>View wallet <ArrowRight size={14} /></button></div>
        <div className="ad2cash-activity-list">{transactions.length ? transactions.map((item, index) => <article className="ad2cash-activity-row" key={`${item.date}-${index}`}><span className="ad2cash-activity-icon"><ArrowDownLeft size={17} /></span><span className="ad2cash-activity-copy"><strong>Reward earned</strong><small>{new Date(item.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span><strong className="ad2cash-activity-amount">+${formatUserReward(Number(item.amount))}</strong><Check size={15} className="ad2cash-activity-check" /></article>) : <div className="ad2cash-empty"><Clock3 size={18} /><span>Your earning activity will appear here.</span></div>}</div>
      </section>
      <div className="ad2cash-trust-note"><ShieldCheck size={15} /><span>Secure Telegram Mini App</span><span className="ad2cash-dot-separator">·</span><span>Balance updates automatically</span></div>
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balance} />
    </main>
  </Layout>;
}
