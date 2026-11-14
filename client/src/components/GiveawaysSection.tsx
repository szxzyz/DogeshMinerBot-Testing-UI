import { ArrowUpRight, Sparkles, Trophy, Users } from 'lucide-react';
import { useLocation } from 'wouter';
import { TonIcon } from '@/components/TonIcon';

const SURFACE = 'var(--giveaway-card-surface)';

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  const openTasks = () => {
    document.getElementById('daily-task')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cardStyle = {
    position: 'relative' as const,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
    minHeight: 172,
    boxSizing: 'border-box' as const,
    overflow: 'hidden',
    padding: '18px 18px 18px 20px',
    border: '1px solid rgba(255,255,255,0.035)',
    borderRadius: 27,
    background: SURFACE,
    boxShadow: '0 10px 26px rgba(0,0,0,0.24)',
    color: '#fff',
    textAlign: 'left' as const,
    cursor: 'pointer',
  };

  const titleStyle = {
    marginBottom: 8,
    color: '#fff',
    fontSize: 24,
    lineHeight: 1,
    fontWeight: 950,
    letterSpacing: '-0.035em',
  };

  const subtitleStyle = {
    color: 'rgba(230,232,241,0.58)',
    fontSize: 13,
    lineHeight: 1.45,
    fontWeight: 500,
  };

  return (
    <section aria-label="Giveaways" style={{ marginBottom: 14 }}>
      <h2 style={{ margin: '0 0 12px 4px', color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.035em' }}>
        GIVEAWAYS
      </h2>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <button
          type="button"
          onClick={openTasks}
          aria-label="TON Giveaway. Up to 10 TON every week for 10 winners. Get tickets for tasks."
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ position: 'absolute', right: -24, bottom: -48, width: 190, height: 190, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,152,234,0.22), rgba(0,152,234,0.045) 60%, transparent 72%)' }} />
          <span style={{ position: 'relative', zIndex: 1, minWidth: 0, width: '66%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8, padding: '6px 12px', borderRadius: 999, background: 'rgba(43,111,185,0.2)', color: '#61bdf2', fontSize: 12, lineHeight: 1, fontWeight: 800, whiteSpace: 'nowrap' }}>
              <Sparkles size={13} aria-hidden="true" />Every week
            </span>
            <span style={{ ...titleStyle, whiteSpace: 'nowrap' }}>TON GIVEAWAY</span>
            <span style={subtitleStyle}>
              Up to <b style={{ color: '#f3ca59', fontWeight: 800 }}>10 TON</b> for 10 winners. Get tickets for tasks.
            </span>
          </span>
          <span aria-hidden="true" style={{ position: 'absolute', right: 11, bottom: 8, width: 144, height: 128 }}>
            <span style={{ position: 'absolute', right: 23, top: 20, width: 86, height: 86, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'linear-gradient(145deg,#51c7ff,#0785d0 65%,#0665ac)', border: '4px solid #159fe4', boxShadow: '0 8px 18px rgba(0,0,0,0.32), inset 0 0 0 3px rgba(255,255,255,0.12)' }}>
              <TonIcon size={58} />
            </span>
            <span style={{ position: 'absolute', right: 9, top: 10, color: '#e6f8ff', fontSize: 19 }}>✦</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => setLocation('/leaderboard?contest=ref')}
          aria-label="Open Referral Contest"
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ position: 'absolute', right: -28, bottom: -48, width: 190, height: 190, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,181,54,0.19), rgba(245,181,54,0.04) 60%, transparent 72%)' }} />
          <span style={{ position: 'relative', zIndex: 1, minWidth: 0, width: '66%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8, padding: '6px 12px', borderRadius: 999, background: 'rgba(245,181,54,0.12)', color: '#f4c860', fontSize: 12, lineHeight: 1, fontWeight: 800, whiteSpace: 'nowrap' }}>
              <Users size={13} aria-hidden="true" />REFERRAL CONTEST
            </span>
            <span style={{ ...titleStyle, whiteSpace: 'nowrap' }}>INVITE &amp; WIN</span>
            <span style={subtitleStyle}>
              Invite friends and share <b style={{ color: '#f3ca59', fontWeight: 800 }}>up to 10 TON</b> every week.
            </span>
          </span>
          <span aria-hidden="true" style={{ position: 'absolute', right: 11, bottom: 8, width: 144, height: 128 }}>
            <span style={{ position: 'absolute', right: 21, top: 16, width: 92, height: 92, borderRadius: 24, display: 'grid', placeItems: 'center', background: 'radial-gradient(circle at 50% 35%, rgba(249,190,62,0.24), rgba(249,190,62,0.04) 72%)', color: '#f2b93e', filter: 'drop-shadow(0 5px 14px rgba(238,165,35,0.22))' }}>
              <Trophy size={72} strokeWidth={1.8} fill="rgba(250,187,55,0.16)" />
            </span>
            <span style={{ position: 'absolute', right: 5, top: 11, display: 'grid', placeItems: 'center', width: 24, height: 24, borderRadius: '50%', background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.6)' }}>
              <ArrowUpRight size={13} />
            </span>
          </span>
        </button>
      </div>
    </section>
  );
}
