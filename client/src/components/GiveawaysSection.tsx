import { useLocation } from 'wouter';
import { TonIcon } from '@/components/TonIcon';

const SURFACE = 'var(--giveaway-card-surface)';

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  const cardStyle = {
    position: 'relative' as const,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'flex-start',
    width: '100%',
    minHeight: 210,
    minWidth: 0,
    boxSizing: 'border-box' as const,
    overflow: 'hidden',
    padding: '16px 14px 8px',
    border: '1px solid rgba(255,255,255,0.035)',
    borderRadius: 24,
    background: SURFACE,
    boxShadow: '0 9px 24px rgba(0,0,0,0.23)',
    color: '#fff',
    textAlign: 'left' as const,
    cursor: 'pointer',
  };

  const titleStyle = {
    position: 'relative' as const,
    zIndex: 1,
    marginBottom: 6,
    color: '#fff',
    fontSize: 24,
    lineHeight: 1,
    fontWeight: 950,
    letterSpacing: '-0.035em',
  };

  const subtitleStyle = {
    position: 'relative' as const,
    zIndex: 1,
    color: 'rgba(230,232,241,0.58)',
    fontSize: 13,
    lineHeight: 1.35,
    fontWeight: 500,
  };

  return (
    <section aria-label="Giveaways" style={{ marginBottom: 14 }}>
      <h2 style={{ margin: '0 0 12px 4px', color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.035em' }}>
        GIVEAWAYS
      </h2>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <button
          type="button"
          onClick={() => setLocation('/leaderboard')}
          aria-label="TON Giveaway. Up to 10 TON every week for 10 winners. Get tickets for tasks."
          className="angular-page-card"
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ position: 'absolute', width: 132, height: 132, right: -34, top: 17, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,152,234,0.22) 0%, rgba(0,152,234,0.05) 55%, transparent 72%)' }} />
          <span aria-hidden="true" style={{ position: 'relative', zIndex: 1, width: 62, height: 62, marginBottom: 8, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'linear-gradient(145deg,#51c7ff,#0785d0 65%,#0665ac)', border: '4px solid #159fe4', boxShadow: '0 8px 18px rgba(0,0,0,0.32), inset 0 0 0 3px rgba(255,255,255,0.12)' }}>
            <TonIcon size={46} />
          </span>
          <span style={titleStyle}>TON GIVEAWAY</span>
          <span style={subtitleStyle}>
            Up to <b style={{ color: '#f3ca59', fontWeight: 800 }}>10 TON</b> for 10 winners. Get tickets for tasks.
          </span>
        </button>

        <button
          type="button"
          onClick={() => setLocation('/leaderboard?contest=ref')}
          aria-label="Open Referral Contest"
          className="angular-page-card"
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ position: 'absolute', width: 128, height: 128, right: -35, top: 18, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,181,54,0.18) 0%, rgba(245,181,54,0.04) 58%, transparent 72%)' }} />
          <span aria-hidden="true" style={{ position: 'relative', zIndex: 1, width: 88, height: 88, marginBottom: 8, display: 'grid', placeItems: 'center' }}>
            <img src="/assets/hero-contest-mini.svg" alt="" width={88} height={88} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
          </span>
          <span style={titleStyle}>INVITE &amp; WIN</span>
          <span style={subtitleStyle}>
            Invite friends and share <b style={{ color: '#f3ca59', fontWeight: 800 }}>up to 10 TON</b> every week.
          </span>
        </button>
      </div>
    </section>
  );
}
