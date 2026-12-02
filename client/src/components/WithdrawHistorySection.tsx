import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Clock3, FileText, Sparkles, Wallet } from 'lucide-react';
import { formatUserReward } from '@/lib/rewardFormat';
import { getTransactionUrl } from '@/lib/transactionUrl';

type HistoryTab = 'all' | 'earnings' | 'payouts';
type HistoryEntry = {
  id: string;
  kind: 'earning' | 'payout';
  amount?: string | number | null;
  usdValue?: string | number | null;
  currency?: string | null;
  payoutCurrency?: string | null;
  withdrawalNumber?: number | null;
  method?: string | null;
  status?: string | null;
  transactionHash?: string | null;
  details?: Record<string, unknown> | null;
  source?: string | null;
  description?: string | null;
  createdAt?: string | Date | null;
};

const tabs: Array<{ id: HistoryTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'payouts', label: 'Payouts' },
];

function getCategory(entry: HistoryEntry): Exclude<HistoryTab, 'all'> {
  if (entry.kind === 'payout') return 'payouts';
  return 'earnings';
}

function getTitle(entry: HistoryEntry) {
  if (entry.kind === 'payout') return 'Withdrawal';
  const source = String(entry.source || '').toLowerCase();
  if (source.includes('mystery_box')) return 'Mystery box reward';
  if (source.includes('spin')) return 'Spin reward';
  if (source.includes('daily')) return 'Daily bonus';
  if (source.includes('referral') || source.includes('friend')) return 'Friend reward';
  if (source.includes('contest') || source.includes('event') || source.includes('giveaway')) return 'Contest / event reward';
  if (source.includes('ad_watch') || source.includes('ad_reward') || source.includes('adsgram')) return 'Ad reward';
  if (source.includes('task') || source.includes('quest') || source.includes('starter')) return 'Task reward';
  return entry.description?.trim() || 'Reward';
}

function formatAmount(value: string | number | null | undefined, currency: string | null | undefined, prefix = '') {
  const amount = Number(value);
  const amountText = formatUserReward(Number.isFinite(amount) ? Math.abs(amount) : 0);
  const unit = String(currency || 'USD').toUpperCase();
  if (unit === 'USD' || unit === 'USDT' || !unit) return `${prefix}$${amountText}`;
  return `${prefix}${amountText} ${unit}`;
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) return { day: '—', month: '' as string, date: 'Date unavailable' };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { day: '—', month: '', date: 'Date unavailable' };
  return {
    day: new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(date),
    month: new Intl.DateTimeFormat(undefined, { month: 'short' }).format(date).toUpperCase(),
    date: new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date),
  };
}

function payoutStatus(statusValue: string | null | undefined) {
  const status = String(statusValue || 'pending').toLowerCase();
  if (['approved', 'completed', 'success', 'paid'].includes(status)) return { label: 'Paid', color: '#4ade80', background: 'rgba(34,197,94,0.14)', Icon: Check };
  if (['rejected', 'failed', 'cancelled', 'canceled'].includes(status)) return { label: status.charAt(0).toUpperCase() + status.slice(1), color: '#fca5a5', background: 'rgba(239,68,68,0.12)', Icon: Clock3 };
  return { label: status === 'under_review' ? 'In review' : status.charAt(0).toUpperCase() + status.slice(1), color: '#fcd34d', background: 'rgba(245,158,11,0.12)', Icon: Clock3 };
}

export default function WithdrawHistorySection() {
  const [activeTab, setActiveTab] = useState<HistoryTab>('all');
  const { data: history = [], isLoading: loading, isError: failed } = useQuery<HistoryEntry[]>({
    queryKey: ['/api/user/history'],
    queryFn: async () => {
      const response = await fetch('/api/user/history', { credentials: 'include' });
      if (!response.ok) throw new Error('Unable to load history');
      const data = await response.json();
      return Array.isArray(data?.history) ? data.history : [];
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
  });

  const filteredHistory = useMemo(
    () => activeTab === 'all' ? history : history.filter((entry) => getCategory(entry) === activeTab),
    [activeTab, history],
  );

  return (
    <section className="angular-page-card withdraw-history" aria-labelledby="withdraw-history-title" style={{ marginTop: 12, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 18, background: 'var(--history-surface)', boxShadow: '0 8px 22px rgba(0,0,0,0.22)' }}>
      <div style={{ padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <span className="angular-cut-control" aria-hidden="true" style={{ width: 40, height: 40, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#fff', background: 'linear-gradient(145deg, #4285f4, #5b4be7)', boxShadow: '0 4px 12px rgba(66,133,244,0.22)' }}><FileText size={21} strokeWidth={2.1} /></span>
          <div style={{ minWidth: 0 }}>
            <h2 id="withdraw-history-title" style={{ margin: 0, color: '#fff', fontSize: 17, lineHeight: 1.1, fontWeight: 900 }}>My History</h2>
            <p style={{ margin: '3px 0 0', color: 'rgba(255,255,255,0.48)', fontSize: 11, lineHeight: 1.2 }}>Earnings and payouts</p>
          </div>
        </div>
        <div className="withdraw-history-tabs" role="tablist" aria-label="History categories" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 3, padding: 3, background: 'rgba(13,13,26,0.72)', border: '1px solid rgba(216,180,254,0.28)' }}>
          {tabs.map(({ id, label }) => {
            const selected = activeTab === id;
            return <button key={id} type="button" role="tab" aria-selected={selected} onClick={() => setActiveTab(id)} className="angular-cut-control" style={{ minWidth: 0, minHeight: 34, padding: '0 4px', border: selected ? '1px solid rgba(216,180,254,0.38)' : 0, color: selected ? '#fff' : 'rgba(216,180,254,0.8)', background: selected ? 'linear-gradient(90deg, #3d1580, #6b21a8)' : 'transparent', fontSize: 11, lineHeight: 1, fontWeight: 800, whiteSpace: 'nowrap', cursor: 'pointer' }}>{label}</button>;
          })}
        </div>
      </div>

      <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        {loading ? <p style={{ margin: 0, padding: '22px 12px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Loading history…</p>
          : failed ? <p style={{ margin: 0, padding: '22px 12px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>History could not be loaded. Please try again.</p>
            : filteredHistory.length === 0 ? <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '24px 12px', color: 'rgba(255,255,255,0.42)' }}><Sparkles size={19} /><p style={{ margin: 0, fontSize: 12 }}>No {activeTab === 'all' ? '' : `${activeTab} `}history yet</p></div>
              : filteredHistory.map((entry) => {
                const date = formatDate(entry.createdAt);
                const isPayout = entry.kind === 'payout';
                const amount = isPayout
                  ? formatAmount(entry.usdValue ?? entry.amount, entry.usdValue != null ? 'USD' : (entry.payoutCurrency || entry.method || 'USD'), '−')
                  : formatAmount(entry.amount, entry.currency, '+');
                const status = isPayout ? payoutStatus(entry.status) : null;
                const payoutId = isPayout && entry.withdrawalNumber != null ? ` #${entry.withdrawalNumber}` : '';
                const payoutDescription = isPayout ? `${date.date} · ${String(entry.payoutCurrency || entry.method || 'USD').toUpperCase()}` : (entry.description || date.date);
                const transactionUrl = isPayout ? getTransactionUrl(entry.transactionHash) : '';
                return (
                  <article key={entry.id} style={{ minHeight: 62, display: 'flex', alignItems: 'center', gap: 9, padding: '9px 11px', borderBottom: '1px solid rgba(255,255,255,0.07)', boxSizing: 'border-box' }}>
                    {isPayout ? <span className="angular-cut-control" aria-hidden="true" style={{ width: 38, height: 38, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#d1fae5', background: 'linear-gradient(145deg, #149b7b, #08775f)' }}><Wallet size={19} /></span>
                      : <div aria-label={date.date} style={{ width: 40, flexShrink: 0, textAlign: 'center' }}><div style={{ color: '#f4f4f5', fontSize: 18, lineHeight: 1, fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{date.day}</div><div style={{ marginTop: 3, color: 'rgba(226,232,240,0.58)', fontSize: 9, lineHeight: 1, fontWeight: 800, letterSpacing: '0.08em' }}>{date.month}</div></div>}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ overflow: 'hidden', color: '#f5f5f7', fontSize: 13, lineHeight: 1.2, fontWeight: 800, textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getTitle(entry)}{payoutId && <span style={{ color: 'rgba(255,255,255,0.42)', fontWeight: 650 }}>{payoutId}</span>}</div>
                      <div style={{ overflow: 'hidden', marginTop: 4, color: 'rgba(203,207,220,0.58)', fontSize: 10, lineHeight: 1.2, textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{payoutDescription}</div>
                      {transactionUrl && <a href={transactionUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 5, color: '#c4b5fd', fontSize: 10, lineHeight: 1, fontWeight: 800, textDecoration: 'none' }}>View</a>}
                    </div>
                    <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                      <strong style={{ color: isPayout ? '#f3f4f6' : '#4ade80', fontSize: 13, lineHeight: 1.1, fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{amount}</strong>
                      {status && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '3px 6px', borderRadius: 999, color: status.color, background: status.background, fontSize: 9, lineHeight: 1, fontWeight: 800 }}><status.Icon size={10} strokeWidth={2.5} />{status.label}</span>}
                    </div>
                  </article>
                );
              })}
      </div>
    </section>
  );
}
