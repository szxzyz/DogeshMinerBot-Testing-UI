import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import { useLanguage } from '@/hooks/useLanguage';

const BALANCE_CARD_BACKGROUND = 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)';

export default function BalanceSection() {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const { t } = useLanguage();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  const balanceLoaded = user?.balance !== undefined && user?.balance !== null;
  const rawBalance = balanceLoaded ? Number(user.balance) : 0;
  const gemBalance = rawBalance < 1 ? Math.round(rawBalance * 10_000_000) : Math.floor(rawBalance);
  const usdBalance = gemBalance / 100_000;

  return (
    <>
      <section className="rounded-2xl px-3 py-3 mb-3 flex items-center gap-3" aria-label="GEM balance" style={{ background: BALANCE_CARD_BACKGROUND, boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
        <img src="/assets/gems-icon.svg" alt="GEM" className="w-9 h-9 object-contain shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-white/55 text-[11px] font-bold uppercase tracking-wider leading-4">{t('balance')}</p>
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-white text-lg font-black tabular-nums truncate">{balanceLoaded ? gemBalance.toLocaleString() : '—'}</span>
            <span className="text-white/55 text-[11px] font-extrabold">GEM</span>
          </div>
          <p className="text-white/40 text-[10px] font-semibold tabular-nums">~${balanceLoaded ? usdBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : '—'} USD</p>
        </div>
        <button type="button" onClick={() => setWithdrawOpen(true)} disabled={!balanceLoaded} className="h-9 px-4 rounded-xl text-white text-xs font-black uppercase tracking-wide active:scale-95 transition-transform disabled:opacity-50" style={{ background: 'linear-gradient(135deg, #2563eb, #3b82f6)' }}>{t('withdraw')}</button>
      </section>
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={gemBalance} />
    </>
  );
}
