import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, ArrowUp, Gift, Plus, Star } from 'lucide-react';
import BalanceBottomSheet from '@/components/BalanceBottomSheet';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import TopUpSheet from '@/components/TopUpSheet';
import { TonIcon } from '@/components/TonIcon';
import { GEMS_PER_TON } from '@/lib/tonPriceService';

const angularShape = 'polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px)';
const walletCardBackground = 'linear-gradient(145deg, #272932 0%, #202129 100%)';

function numericValue(...values: unknown[]): number {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export default function BalanceSection() {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const { data: user } = useQuery<any>({
    queryKey: ['/api/auth/user'],
    retry: 3,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 5000),
    refetchOnMount: true,
    refetchInterval: 30_000,
    staleTime: 10_000,
  });

  // `balance` is stored as an integer GEM amount. Also accept legacy/snake_case
  // keys so an older cached Telegram auth response cannot make this display blank.
  const rawGemBalance = numericValue(user?.balance, user?.balanceGold, user?.balance_gold, user?.gemBalance);
  const gemBalance = Math.max(0, Math.floor(rawGemBalance));
  const gemTonEquivalent = gemBalance / GEMS_PER_TON;
  const tonBalance = numericValue(user?.tonBalance, user?.ton_balance);
  const usdtBalance = numericValue(user?.usdBalance, user?.usd_balance);
  const starsBalance = Math.max(0, Math.floor(numericValue(user?.starBalance, user?.starsBalance, user?.weeklyStars, user?.weekly_stars)));
  const hasUserData = Boolean(user);

  const scrollToGifts = () => {
    document.querySelector<HTMLElement>('[aria-label="Daily Check-in"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const actionTileStyle = (background: string, border: string) => ({
    display: 'flex', flexDirection: 'column' as const, alignItems: 'center', justifyContent: 'center', gap: 9,
    flex: '1 1 0', minWidth: 0, height: 104, padding: '10px 4px', boxSizing: 'border-box' as const,
    border: `1px solid ${border}`, clipPath: angularShape, background, color: '#f4f5f7',
    fontSize: 13, fontWeight: 800, cursor: 'pointer',
  });

  const iconTileStyle = (background: string, color: string) => ({
    display: 'flex', alignItems: 'center', justifyContent: 'center', width: 48, height: 48,
    borderRadius: 14, background, color, flexShrink: 0,
  });

  return (
    <>
      <section aria-label="Coin balance" style={{ marginBottom: 14 }}>
        <div
          style={{
            position: 'relative', overflow: 'hidden', padding: 16, color: '#f7f7f9',
            background: walletCardBackground, border: '1px solid rgba(163, 170, 190, 0.2)',
            clipPath: angularShape, boxShadow: '0 12px 28px rgba(0,0,0,0.22)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <h2 style={{ margin: 0, color: 'rgba(238,240,245,0.72)', fontSize: 14, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'lowercase' }}>
              coin balance
            </h2>
            <button
              type="button"
              onClick={() => setExchangeOpen(true)}
              aria-label="Exchange GEM"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minWidth: 116, height: 42, padding: '0 15px', border: 0, borderRadius: 999, background: '#f7f8fa', color: '#191a20', fontSize: 14, fontWeight: 800, cursor: 'pointer', flexShrink: 0 }}
            >
              <ArrowDownUp size={18} strokeWidth={2.2} aria-hidden="true" />
              Exchange
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, minWidth: 0 }}>
            <img src="/assets/gem-icon.png" alt="GEM" style={{ width: 38, height: 38, objectFit: 'contain', flexShrink: 0 }} />
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#f6f7fb', fontSize: 'clamp(36px, 11vw, 48px)', fontWeight: 900, lineHeight: 1.08, letterSpacing: '-0.055em', fontVariantNumeric: 'tabular-nums' }}>
              {gemBalance.toLocaleString()}
            </span>
          </div>

          <p style={{ margin: '4px 0 14px', color: 'rgba(236,239,246,0.72)', fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
            ≈ {gemTonEquivalent.toFixed(4)} TON
          </p>

          <div aria-hidden="true" style={{ height: 1, background: 'rgba(255,255,255,0.1)', marginBottom: 12 }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, paddingRight: 8 }}>
              <div style={iconTileStyle('rgba(0,152,234,0.16)', '#72c9fa')}><TonIcon size={25} /></div>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, color: '#f2f3f6', fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{tonBalance.toFixed(3)}</p>
                <p style={{ margin: '3px 0 0', color: 'rgba(228,231,238,0.54)', fontSize: 11, letterSpacing: '0.08em' }}>TON</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, padding: '0 8px', borderLeft: '1px solid rgba(255,255,255,0.09)', borderRight: '1px solid rgba(255,255,255,0.09)' }}>
              <div style={iconTileStyle('rgba(43,190,144,0.16)', '#79d9bd')}><img src="/usdt.png" alt="" aria-hidden="true" style={{ width: 25, height: 25, objectFit: 'contain' }} /></div>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, color: '#f2f3f6', fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{usdtBalance.toFixed(3)}</p>
                <p style={{ margin: '3px 0 0', color: 'rgba(228,231,238,0.54)', fontSize: 11, letterSpacing: '0.08em' }}>USDT</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, paddingLeft: 8 }}>
              <div style={iconTileStyle('rgba(241,184,65,0.14)', '#f3bd4d')}><Star size={24} fill="currentColor" strokeWidth={1.2} aria-hidden="true" /></div>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, color: '#f2f3f6', fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{starsBalance.toLocaleString()}</p>
                <p style={{ margin: '3px 0 0', color: 'rgba(228,231,238,0.54)', fontSize: 11, letterSpacing: '0.08em' }}>STARS</p>
              </div>
            </div>
          </div>
          {!hasUserData && <span aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>Loading balance</span>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginTop: 12 }}>
          <TopUpSheet trigger={
            <button type="button" aria-label="Top up TON" style={actionTileStyle('linear-gradient(145deg, #20263b, #191d2d)', 'rgba(111,132,220,0.32)')}>
              <span style={iconTileStyle('rgba(81,104,198,0.25)', '#9aabff')}><Plus size={27} strokeWidth={1.8} aria-hidden="true" /></span>
              Top up
            </button>
          } />
          <button type="button" onClick={() => setWithdrawOpen(true)} disabled={!hasUserData} aria-label="Withdraw GEM" style={{ ...actionTileStyle('linear-gradient(145deg, #202a31, #191f27)', 'rgba(99,157,187,0.28)'), opacity: hasUserData ? 1 : 0.7 }}>
            <span style={iconTileStyle('rgba(66,147,171,0.19)', '#8dd4e2')}><ArrowUp size={27} strokeWidth={1.8} aria-hidden="true" /></span>
            Withdraw
          </button>
          <button type="button" onClick={scrollToGifts} aria-label="Open gifts and daily rewards" style={actionTileStyle('linear-gradient(145deg, #29232f, #201c27)', 'rgba(168,115,179,0.28)')}>
            <span style={iconTileStyle('rgba(170,97,171,0.18)', '#e2a3e4')}><Gift size={25} strokeWidth={1.8} aria-hidden="true" /></span>
            Gifts
          </button>
        </div>
      </section>

      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={gemBalance} />
      {exchangeOpen && <BalanceBottomSheet open={exchangeOpen} onClose={() => setExchangeOpen(false)} />}
    </>
  );
}
