import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Zap } from 'lucide-react';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import { useLanguage } from '@/hooks/useLanguage';
import { GEMS_PER_TON } from '@/lib/tonPriceService';

export default function BalanceSection() {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const { t } = useLanguage();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  const balanceLoaded = user?.balance !== undefined && user?.balance !== null;
  const rawBalance = balanceLoaded ? Number(user.balance) : 0;
  const gemBalance = rawBalance < 1 ? Math.round(rawBalance * GEMS_PER_TON) : Math.floor(rawBalance);
  const tonBalance = gemBalance / GEMS_PER_TON;
  const angularShape = 'polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px)';

  const scrollToEarnOptions = () => {
    document.getElementById('earn-options')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <section aria-labelledby="total-balance-title" style={{ marginBottom: 14 }}>
        <div
          style={{
            position: 'relative', minHeight: 192, overflow: 'hidden', padding: '20px 18px 18px',
            boxSizing: 'border-box', background: 'linear-gradient(135deg, #06452f 0%, #003923 58%, #00311f 100%)',
            border: '1px solid rgba(88, 196, 142, 0.42)', clipPath: angularShape,
            boxShadow: 'inset 0 1px 0 rgba(177,255,215,0.08), 0 12px 30px rgba(0,0,0,0.24)',
          }}
        >
          <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'radial-gradient(circle at 82% 52%, rgba(23, 180, 89, 0.2), transparent 34%)' }} />
          <h2 id="total-balance-title" style={{ position: 'relative', zIndex: 1, margin: 0, color: 'rgba(209, 242, 224, 0.68)', fontSize: 12, fontWeight: 800, letterSpacing: '0.28em', textTransform: 'uppercase' }}>
            Total balance
          </h2>
          <div
            aria-hidden="true"
            style={{ position: 'absolute', zIndex: 0, width: 146, height: 146, right: 6, top: 35, filter: 'drop-shadow(0 8px 12px rgba(26, 207, 69, 0.16))' }}
          >
            <svg viewBox="0 0 200 200" width="100%" height="100%" fill="none">
              {[0, 90, 180, 270].map((angle, index) => (
                <g key={angle} transform={`rotate(${angle} 100 100)`}>
                  <path d="M100 105 C83 87 57 65 61 41 C65 17 93 13 100 41 C108 14 137 16 141 40 C146 65 119 88 100 105Z" fill={index % 2 ? '#39d63c' : '#43df3e'} stroke="#198b32" strokeWidth="4" strokeLinejoin="round" />
                  <path d="M100 99 C97 78 93 58 82 39 M100 99 C105 75 112 57 126 39" stroke="rgba(172,255,123,0.48)" strokeWidth="2" strokeLinecap="round" />
                </g>
              ))}
              <path d="M101 103 C97 126 105 149 120 174" stroke="#248e2e" strokeWidth="12" strokeLinecap="round" />
              <path d="M101 103 C97 126 105 149 120 174" stroke="#55d733" strokeWidth="7" strokeLinecap="round" />
              <circle cx="100" cy="101" r="7" fill="#35a8f3" stroke="#7ce0ff" strokeWidth="2" />
            </svg>
          </div>
          <div style={{ position: 'relative', zIndex: 1, marginTop: 12, width: '68%', color: '#91f1c0', fontSize: 'clamp(56px, 18vw, 76px)', lineHeight: 0.98, fontWeight: 900, letterSpacing: '-0.075em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {balanceLoaded ? gemBalance.toLocaleString() : '—'}
          </div>
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 9, marginTop: 22, minWidth: 0 }}>
            <img src="/assets/gems-icon.svg" alt="" aria-hidden="true" style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0 }} />
            <span style={{ color: 'rgba(209, 242, 224, 0.72)', fontSize: 11, fontWeight: 800, letterSpacing: '0.18em', textTransform: 'uppercase', flexShrink: 0 }}>Amount</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0, padding: '7px 12px', border: '1px solid rgba(43, 206, 143, 0.4)', background: 'rgba(0, 115, 76, 0.35)', color: '#65eab7', fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', borderRadius: 999, whiteSpace: 'nowrap' }}>
              <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: '#20ce8f', boxShadow: '0 0 10px rgba(32,206,143,0.65)' }} />
              = {balanceLoaded ? tonBalance.toFixed(4) : '—'} TON
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginTop: 14 }}>
          <button
            type="button"
            onClick={scrollToEarnOptions}
            aria-label="Earn GEM"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, flex: 1, minWidth: 0, height: 58, border: '1px solid rgba(46, 190, 105, 0.6)', clipPath: angularShape, background: 'linear-gradient(135deg, #078343 0%, #08723e 100%)', color: '#effff5', fontSize: 14, fontWeight: 900, letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer' }}
          >
            <Zap size={22} fill="currentColor" strokeWidth={1.8} aria-hidden="true" />
            Earn
          </button>
          <button
            type="button"
            onClick={() => setWithdrawOpen(true)}
            disabled={!balanceLoaded}
            aria-label="Withdraw GEM"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, flex: 1, minWidth: 0, height: 58, border: '1px solid rgba(78, 231, 193, 0.58)', clipPath: angularShape, background: 'linear-gradient(135deg, #43d4aa 0%, #18b995 100%)', color: '#004834', fontSize: 14, fontWeight: 900, letterSpacing: '0.2em', textTransform: 'uppercase', cursor: balanceLoaded ? 'pointer' : 'not-allowed', opacity: balanceLoaded ? 1 : 0.55 }}
          >
            <Download size={21} strokeWidth={2.7} aria-hidden="true" />
            {t('withdraw')}
          </button>
        </div>
      </section>
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={gemBalance} />
    </>
  );
}
