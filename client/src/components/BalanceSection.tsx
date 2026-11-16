import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpFromLine, ChevronRight, Receipt } from 'lucide-react';
import MenuPopup from '@/components/GameMenuPopup';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import { GEMS_PER_TON } from '@/lib/tonPriceService';

const balanceCardBackground = 'var(--giveaway-card-surface)';

function numericValue(...values: unknown[]): number {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export default function BalanceSection() {
  const [transactionsOpen, setTransactionsOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const { data: user } = useQuery<any>({
    queryKey: ['/api/auth/user'],
    retry: 3,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 5000),
    refetchOnMount: true,
    refetchInterval: 30_000,
    staleTime: 10_000,
  });

  const rawGoldBalance = numericValue(user?.balance, user?.balanceGold, user?.balance_gold, user?.gemBalance);
  const goldBalance = Math.max(0, Math.floor(rawGoldBalance));
  const tonEquivalent = goldBalance / GEMS_PER_TON;
  const hasUserData = Boolean(user);

  return (
    <>
      <section aria-label="Coin balance" style={{ marginBottom: 0 }}>
        <div style={{ position: 'relative', width: '100%', boxSizing: 'border-box', overflow: 'hidden', padding: '14px 14px 6px', color: '#f7f7f9', background: balanceCardBackground, borderRadius: 18, boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '0.02em', marginBottom: 8 }}>Coin balance</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 42 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
              <img src="/assets/gem-icon.png" alt="Gold" style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }} />
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, minWidth: 0 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#f6f7fb', fontSize: 25, fontWeight: 900, lineHeight: 1.12, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}>{goldBalance.toLocaleString()}</span>
                <span style={{ color: 'rgba(228,231,238,0.55)', fontSize: 11, fontWeight: 800, flexShrink: 0 }}>Gold</span>
              </div>
            </div>
            <button type="button" onClick={() => setWithdrawOpen(true)} disabled={!hasUserData} aria-label="Withdraw Gold" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, minWidth: 116, height: 42, padding: '0 14px', border: 0, borderRadius: 999, background: '#f7f8fa', color: '#191a20', fontSize: 14, fontWeight: 800, cursor: hasUserData ? 'pointer' : 'not-allowed', flexShrink: 0, opacity: hasUserData ? 1 : 0.65 }}>
              <ArrowUpFromLine size={18} strokeWidth={2.2} aria-hidden="true" />Withdraw
            </button>
          </div>
          <p style={{ margin: '8px 0 0', color: 'rgba(236,239,246,0.72)', fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>≈ {tonEquivalent.toFixed(4)} TON</p>
          <div style={{ height: 1, margin: '12px 0 2px', background: 'rgba(255,255,255,0.08)' }} />
          <button type="button" onClick={() => setTransactionsOpen(true)} aria-label="Open transactions" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', minHeight: 30, padding: '0 2px', border: 0, background: 'transparent', color: '#fff', textAlign: 'left', cursor: 'pointer' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 14, fontWeight: 800 }}><Receipt size={18} color="#facc15" />Transactions</span>
            <ChevronRight size={18} color="rgba(255,255,255,0.48)" />
          </button>
          {!hasUserData && <span aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>Loading balance</span>}
        </div>
      </section>
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={goldBalance} />
      {transactionsOpen && <MenuPopup onClose={() => setTransactionsOpen(false)} initialView="transactions" fullScreen />}
    </>
  );
}
