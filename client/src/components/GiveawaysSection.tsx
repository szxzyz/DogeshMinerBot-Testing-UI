import { ArrowUpRight, Sparkles, Trophy, Users } from 'lucide-react';
import { useLocation } from 'wouter';
import { TonIcon } from '@/components/TonIcon';

const SURFACE = 'linear-gradient(145deg, #1c1d27 0%, #171821 100%)';

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  const openTasks = () => {
    document.getElementById('daily-task')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cardStyle = {
    position: 'relative' as const,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'flex-start',
    width: '100%',
    height: 224,
    minWidth: 0,
    boxSizing: 'border-box' as const,
    overflow: 'hidden',
    padding: '16px 14px',
    border: '1px solid rgba(255,255,255,0.035)',
    borderRadius: 24,
    background: SURFACE,
    boxShadow: '0 9px 24px rgba(0,0,0,0.23)',
    color: '#fff',
    textAlign: 'left' as const,
    cursor: 'pointer',
  };

  return (
    <section aria-label="Giveaways" style={{ marginBottom: 14 }}>
      <h2 style={{ margin: '0 0 12px 4px', color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.035em' }}>
        GIVEAWAYS
      </h2>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <button
          type="button"
          onClick={openTasks}
          aria-label="TON Giveaway. Up to 10 TON every week for 10 winners. Get tickets for tasks."
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ position: 'absolute', width: 132, height: 132, right: -34, top: 17, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,152,234,0.22) 0%, rgba(0,152,234,0.05) 55%, transparent 72%)' }} />
          <span aria-hidden="true" style={{ position: 'relative', zIndex: 1, width: 70, height: 70, marginBottom: 8, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'linear-gradient(145deg,#51c7ff,#0785d0 65%,#0665ac)', border: '4px solid #159fe4', boxShadow: '0 8px 18px rgba(0,0,0,0.32), inset 0 0 0 3px rgba(255,255,255,0.12)' }}>
            <TonIcon size={52} />
          </span>
          <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 4, marginBottom: 5, padding: '4px 9px', borderRadius: 999, background: 'rgba(43,111,185,0.2)', color: '#61bdf2', fontSize: 10, lineHeight: 1, fontWeight: 800, whiteSpace: 'nowrap' }}>
            <Sparkles size={11} aria-hidden="true" />Every week
          </span>
          <span style={{ position: 'relative', zIndex: 1, color: '#fff', fontSize: 17, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em', marginBottom: 6 }}>
            TON GIVEAWAY
          </span>
          <span style={{ position: 'relative', zIndex: 1, color: 'rgba(230,232,241,0.56)', fontSize: 11, lineHeight: 1.35, fontWeight: 500 }}>
            Up to <b style={{ color: '#f3ca59', fontWeight: 800 }}>10 TON</b> for 10 winners. Get tickets for tasks.
          </span>
        </button>

        <button
          type="button"
          onClick={() => setLocation('/leaderboard?contest=ref')}
          aria-label="Open Referral Contest"
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ position: 'absolute', width: 128, height: 128, right: -35, top: 18, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,181,54,0.18) 0%, rgba(245,181,54,0.04) 58%, transparent 72%)' }} />
          <span aria-hidden="true" style={{ position: 'relative', zIndex: 1, width: 70, height: 70, marginBottom: 8, borderRadius: 22, display: 'grid', placeItems: 'center', background: 'radial-gradient(circle at 50% 35%, rgba(249,190,62,0.24), rgba(249,190,62,0.04) 72%)', color: '#f2b93e', filter: 'drop-shadow(0 5px 14px rgba(238,165,35,0.22))' }}>
            <Trophy size={64} strokeWidth={1.8} fill="rgba(250,187,55,0.16)" />
          </span>
          <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 4, marginBottom: 5, color: '#f4c860', fontSize: 10, lineHeight: 1, fontWeight: 800 }}>
            <Users size={12} aria-hidden="true" />REFERRAL CONTEST
          </span>
          <span style={{ position: 'relative', zIndex: 1, color: '#fff', fontSize: 17, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em', marginBottom: 6 }}>
            INVITE & WIN
          </span>
          <span style={{ position: 'relative', zIndex: 1, color: 'rgba(230,232,241,0.56)', fontSize: 11, lineHeight: 1.35, fontWeight: 500 }}>
            Invite friends and share <b style={{ color: '#f3ca59', fontWeight: 800 }}>up to 10 TON</b> every week.
          </span>
          <span aria-hidden="true" style={{ position: 'absolute', right: 10, top: 10, display: 'grid', placeItems: 'center', width: 24, height: 24, borderRadius: '50%', background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.48)' }}><ArrowUpRight size={13} /></span>
        </button>
      </div>
    </section>
  );
}
