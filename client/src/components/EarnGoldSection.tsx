import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, ArrowRight, Gift, Star } from 'lucide-react';
import { useLocation } from 'wouter';
import { TonIcon } from '@/components/TonIcon';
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
  const [, setLocation] = useLocation();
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
      className="angular-contest-panel"
      aria-label="Earn Gold"
      style={{
        position: 'relative', marginBottom: 14, padding: 20,
        background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)', color: '#fff',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 18 }}>
        <img src="/assets/gems-icon.svg" alt="GEM" style={{ width: 54, height: 54, objectFit: 'contain' }} />
        <ArrowRight size={25} strokeWidth={2.5} color="#f3cd43" aria-hidden="true" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: 'rgba(12,13,20,0.44)' }} aria-label="Available exchange options: TON, USDT, stars and Telegram gifts">
          <span style={{ width: 37, height: 37, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgba(0,152,234,0.2)' }}><TonIcon size={29} /></span>
          <span style={{ width: 37, height: 37, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgba(38,184,136,0.2)', color: '#52d6aa', fontSize: 19, fontWeight: 900 }}>T</span>
          <span style={{ width: 37, height: 37, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgba(245,191,49,0.12)', color: '#ffcd42' }}><Star size={25} fill="currentColor" strokeWidth={1.5} /></span>
          <span style={{ width: 37, height: 37, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'rgba(242,87,83,0.14)', color: '#ff756e' }}><Gift size={25} strokeWidth={2.2} /></span>
        </div>
      </div>

      <h1 style={{ margin: '0 0 10px', color: '#fff', fontSize: 31, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em' }}>
        EARN GOLD
      </h1>
      <p style={{ margin: '0 0 18px', color: 'rgba(245,246,250,0.76)', fontSize: 14, lineHeight: 1.55, fontWeight: 500 }}>
        Complete tasks, play and invite friends — then exchange gold for <b style={{ color: '#f3f3f7', fontWeight: 800 }}>TON, USDT, stars and Telegram gifts</b>
      </p>

      <div className="angular-contest-stats" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 13px 14px 15px', background: 'rgba(11,11,17,0.76)' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ marginBottom: 4, color: 'rgba(230,232,241,0.53)', fontSize: 13, lineHeight: 1.2 }}>You can exchange now</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#f3ca45', fontSize: 26, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            <span aria-hidden="true">≈</span>{tonEquivalent.toFixed(4)} TON
          </div>
        </div>
        <button
          type="button"
          onClick={() => setLocation('/account')}
          aria-label="Exchange. Open Account page"
          className="angular-contest-stats"
          style={{ flexShrink: 0, minWidth: 132, height: 54, padding: '0 13px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 0, background: '#f4d044', color: '#17171a', fontSize: 16, fontWeight: 950, letterSpacing: '-0.02em', cursor: 'pointer' }}
        >
          <ArrowLeftRight size={21} strokeWidth={2.6} aria-hidden="true" />EXCHANGE
        </button>
      </div>
    </section>
  );
}
