import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import { useLanguage } from '@/hooks/useLanguage';
import { GEMS_PER_TON } from '@/lib/tonPriceService';

const BALANCE_CARD_BACKGROUND = 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)';

export default function BalanceSection() {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const { t } = useLanguage();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  const balanceLoaded = user?.balance !== undefined && user?.balance !== null;
  const rawBalance = balanceLoaded ? Number(user.balance) : 0;
  const gemBalance = rawBalance < 1 ? Math.round(rawBalance * GEMS_PER_TON) : Math.floor(rawBalance);
  const tonBalance = gemBalance / GEMS_PER_TON;

  return (
    <>
      <section aria-labelledby="total-balance-title" style={{ marginBottom: 14 }}>
        <h2 id="total-balance-title" style={{ margin: '0 0 8px 4px', color: '#fff', fontSize: 15, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
          Total balance
        </h2>
        <div className="rounded-2xl px-3 py-3" style={{ background: BALANCE_CARD_BACKGROUND, boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
          <div className="flex items-center gap-3">
            <img src="/assets/gems-icon.svg" alt="GEM" className="w-7 h-7 object-contain shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="m-0 text-white/55 text-[11px] font-bold uppercase tracking-wider leading-4">Amount</p>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-white text-base font-black tabular-nums truncate">{balanceLoaded ? gemBalance.toLocaleString() : '—'}</span>
                <span className="text-white/55 text-[10px] font-extrabold">GEM</span>
              </div>
            </div>
            <button type="button" onClick={() => document.getElementById('earn-options')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="h-9 px-3 rounded-xl text-white text-xs font-black uppercase tracking-wide active:scale-95 transition-transform" style={{ background: 'linear-gradient(135deg, #16a34a, #22c55e)' }}>
              Earn
            </button>
            <button type="button" onClick={() => setWithdrawOpen(true)} disabled={!balanceLoaded} className="h-9 px-3 rounded-xl text-white text-xs font-black uppercase tracking-wide active:scale-95 transition-transform disabled:opacity-50" style={{ background: 'linear-gradient(135deg, #2563eb, #3b82f6)' }}>
              {t('withdraw')}
            </button>
          </div>
          <div aria-hidden="true" style={{ height: 1, margin: '12px 0 10px', background: 'rgba(255,255,255,0.1)' }} />
          <p className="m-0 text-white/70 text-sm font-bold tabular-nums">
            = {balanceLoaded ? tonBalance.toFixed(4) : '—'} TON
          </p>
        </div>
      </section>
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={gemBalance} />
    </>
  );
}
