import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock3, CreditCard, ShieldCheck, WalletCards } from 'lucide-react';
import Layout from '@/components/Layout';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import { formatUserReward } from '@/lib/rewardFormat';

type Withdrawal = { id: string | number; usdValue?: number | string; amount?: number | string; method?: string; status?: string; createdAt?: string; transactionHash?: string };
type EarningPoint = { date: string; amount: number };

export default function Wallet() {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: withdrawalsData, isLoading } = useQuery<{ withdrawals?: Withdrawal[] }>({ queryKey: ['/api/withdrawals'], retry: false });
  const { data: earnings = [] } = useQuery<EarningPoint[]>({
    queryKey: ['/api/earnings/chart', '30days'],
    queryFn: async () => { const response = await fetch('/api/earnings/chart?period=30days', { credentials: 'include' }); return response.ok ? response.json() : []; },
    retry: false, staleTime: 60_000,
  });
  const balance = Math.max(0, Number(user?.usdBalance ?? user?.earningBalance ?? 0) || 0);
  const withdrawals = withdrawalsData?.withdrawals ?? [];
  const totalEarned = useMemo(() => earnings.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [earnings]);
  const totalWithdrawn = withdrawals.filter((item) => ['approved', 'completed', 'processed', 'paid'].includes(String(item.status).toLowerCase())).reduce((sum, item) => sum + Number(item.usdValue ?? item.amount ?? 0), 0);
  const pending = withdrawals.filter((item) => ['pending', 'processing'].includes(String(item.status).toLowerCase())).reduce((sum, item) => sum + Number(item.usdValue ?? item.amount ?? 0), 0);
  const transactions = [
    ...withdrawals.map((item) => ({ id: `withdrawal-${item.id}`, kind: 'withdrawal' as const, title: item.method || 'Withdrawal', amount: Number(item.usdValue ?? item.amount ?? 0), date: item.createdAt || '', status: item.status || 'pending' })),
    ...earnings.filter((item) => Number(item.amount) > 0).map((item, index) => ({ id: `earning-${item.date}-${index}`, kind: 'earning' as const, title: 'Reward earned', amount: Number(item.amount), date: item.date, status: '' })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const getStatusClass = (status = '') => ['approved', 'completed', 'processed'].includes(status.toLowerCase()) ? 'complete' : ['pending', 'processing'].includes(status.toLowerCase()) ? 'pending' : status.toLowerCase() === 'rejected' ? 'rejected' : 'pending';

  return <Layout>
    <main className="ad2cash-screen ad2cash-wallet">
      <header className="ad2cash-page-heading"><p className="ad2cash-eyebrow">YOUR MONEY</p><h1>Wallet</h1><p>Manage your balance and payouts.</p></header>
      <section className="ad2cash-wallet-hero"><div className="ad2cash-wallet-label"><span className="ad2cash-wallet-symbol"><WalletCards size={19} /></span><span>Available balance</span></div><div className="ad2cash-wallet-amount">${formatUserReward(balance)}<span>USD</span></div><div className="ad2cash-wallet-hero-foot"><span><ShieldCheck size={14} /> Ready when you are</span><button type="button" className="ad2cash-button ad2cash-button-primary" onClick={() => setWithdrawOpen(true)}><ArrowUpRight size={16} />Withdraw</button></div></section>
      <section className="ad2cash-wallet-stats" aria-label="Wallet statistics"><article><span>Total earned</span><strong>${formatUserReward(totalEarned)}</strong></article><article><span>Total withdrawn</span><strong>${formatUserReward(totalWithdrawn)}</strong></article><article><span>Pending</span><strong>${formatUserReward(pending)}</strong></article></section>
      <section className="ad2cash-section"><div className="ad2cash-section-heading"><h2>Withdrawal methods</h2><span className="ad2cash-section-caption">Choose at payout</span></div><div className="ad2cash-method-list"><article className="ad2cash-method-card"><span className="ad2cash-method-icon usdt">₮</span><span><strong>USDT</strong><small>TON network</small></span><CreditCard size={17} className="ad2cash-method-arrow" /></article><article className="ad2cash-method-card"><span className="ad2cash-method-icon ton">T</span><span><strong>TON</strong><small>TON blockchain</small></span><CreditCard size={17} className="ad2cash-method-arrow" /></article></div></section>
      <section className="ad2cash-section"><div className="ad2cash-section-heading"><h2>Transactions</h2><span className="ad2cash-section-caption">Earnings &amp; withdrawals</span></div><div className="ad2cash-activity-list">{isLoading ? <div className="ad2cash-empty"><Clock3 size={18} /><span>Loading transaction history…</span></div> : transactions.length ? transactions.slice(0, 8).map((item) => <article className="ad2cash-activity-row" key={item.id}><span className={`ad2cash-activity-icon${item.kind === 'withdrawal' ? ' ad2cash-activity-withdraw' : ''}`}>{item.kind === 'withdrawal' ? <ArrowUpRight size={17} /> : <ArrowDownLeft size={17} />}</span><span className="ad2cash-activity-copy"><strong>{item.title}</strong><small>{item.date ? new Date(item.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date unavailable'}</small></span><span className="ad2cash-transaction-right"><strong>{item.kind === 'withdrawal' ? '-' : '+'}${formatUserReward(item.amount)}</strong>{item.kind === 'withdrawal' && <small className={`ad2cash-status ${getStatusClass(item.status)}`}>{getStatusClass(item.status) === 'complete' ? <CheckCircle2 size={11} /> : <Clock3 size={11} />}{item.status}</small>}</span></article>) : <div className="ad2cash-empty"><Clock3 size={18} /><span>No transactions yet. Your activity will show here.</span></div>}</div></section>
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balance} />
    </main>
  </Layout>;
}
