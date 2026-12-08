import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, ArrowRight, Gift, Star } from 'lucide-react';
import { TonIcon } from '@/components/TonIcon';
import GoldExchangePopup from '@/components/GoldExchangePopup';
import { GEMS_PER_TON } from '@/lib/tonPriceService';

function readBalance(user: any) {
  const candidates = [user?.balance, user?.balanceGold, user?.balance_gold, user?.gemBalance];
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || candidate === '') continue;
    const parsed = Number(candidate);
    if (Number.isFinite(parsed)) return Math.max(0, Math.floor(parsed));
  }
  return 0;
}

export default function EarnGoldSection() {
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const { data: user } = useQuery<any>({
    queryKey: ['/api/auth/user'],
    retry: false,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });

  const gemBalance = readBalance(user);
  const tonEquivalent = gemBalance / GEMS_PER_TON;

  return (
    <section
      aria-label="Earn Gold"
      style={{
        position: 'relative', overflow: 'hidden', marginBottom: 14, padding: 20,
        borderRadius: 28, background: 'linear-gradient(145deg, #242424 0%, #202020 58%, #1E2430 100%)',
        boxShadow: '0 10px 28px rgba(0,0,0,0.28)', color: '#EFEFEF',
      }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', top: -96, right: -55, width: 235, height: 235, borderRadius: '50%', background: 'radial-gradient(circle, rgba(54, 112, 255,0.17), transparent 70%)' }} />

      <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 9, marginBottom: 18 }}>
        <img src="/assets/gold.svg" alt="Gold" style={{ width: 54, height: 54, objectFit: 'contain', filter: 'drop-shadow(0 7px 8px rgba(0,0,0,0.3))' }} />
        <ArrowRight size={25} strokeWidth={2.5} color="#F9D601" aria-hidden="true" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 20, background: 'rgba(18, 18, 18,0.44)' }} aria-label="Available exchange options: TON, USDT, stars and Telegram gifts">
          <span style={{ width: 37, height: 37, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgba(54, 112, 255,0.2)' }}><TonIcon size={29} /></span>
          <span style={{ width: 37, height: 37, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgba(249, 214, 1,0.2)', color: '#F9D601', fontSize: 19, fontWeight: 900 }}>T</span>
          <span style={{ width: 37, height: 37, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgba(249, 214, 1,0.12)', color: '#FFE45C' }}><Star size={25} fill="currentColor" strokeWidth={1.5} /></span>
          <span style={{ width: 37, height: 37, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgba(54, 112, 255,0.16)', color: '#6B94FF' }}><Gift size={25} strokeWidth={2.2} /></span>
        </div>
      </div>

      <h1 style={{ position: 'relative', zIndex: 1, margin: '0 0 10px', color: '#EFEFEF', fontSize: 31, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em' }}>
        EARN GOLD
      </h1>
      <p style={{ position: 'relative', zIndex: 1, margin: '0 0 18px', color: 'rgba(239, 239, 239,0.76)', fontSize: 14, lineHeight: 1.55, fontWeight: 500 }}>
        Complete tasks, play and invite friends — then exchange gold for <b style={{ color: '#EFEFEF', fontWeight: 800 }}>TON, USDT, stars and Telegram gifts</b>
      </p>

      <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 13px 14px 15px', borderRadius: 22, background: 'rgba(18, 18, 18,0.76)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.025)' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ marginBottom: 4, color: 'rgba(239, 239, 239,0.53)', fontSize: 13, lineHeight: 1.2 }}>You can exchange now</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#F9D601', fontSize: 26, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            <span aria-hidden="true">≈</span>{tonEquivalent.toFixed(4)} TON
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExchangeOpen(true)}
          aria-label="Exchange Gold"
          style={{ flexShrink: 0, minWidth: 132, height: 54, padding: '0 13px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 0, borderRadius: 18, background: '#F9D601', color: '#1A1A1A', fontSize: 16, fontWeight: 950, letterSpacing: '-0.02em', cursor: 'pointer', boxShadow: '0 6px 15px rgba(249, 214, 1,0.16)' }}
        >
          <ArrowLeftRight size={21} strokeWidth={2.6} aria-hidden="true" />EXCHANGE
        </button>
      </div>
      <GoldExchangePopup open={exchangeOpen} onClose={() => setExchangeOpen(false)} />
    </section>
  );
}
