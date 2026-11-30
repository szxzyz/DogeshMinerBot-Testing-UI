import { useLocation } from 'wouter';

const cardStyle = {
  position: 'relative' as const,
  display: 'flex',
  flexDirection: 'column' as const,
  alignItems: 'flex-start' as const,
  width: '100%',
  minHeight: 198,
  minWidth: 0,
  boxSizing: 'border-box' as const,
  overflow: 'hidden',
  padding: '10px 10px 12px',
  border: '1px solid rgba(255,255,255,0.05)',
  borderRadius: 20,
  background: 'var(--giveaway-card-surface)',
  boxShadow: '0 9px 24px rgba(0,0,0,0.23)',
  color: '#fff',
  textAlign: 'left' as const,
  cursor: 'pointer',
};

const titleStyle = {
  position: 'relative' as const,
  zIndex: 1,
  marginBottom: 5,
  color: '#fff',
  fontSize: 16,
  lineHeight: 1.05,
  fontWeight: 950,
  letterSpacing: '-0.025em',
};

const subtitleStyle = {
  position: 'relative' as const,
  zIndex: 1,
  color: 'rgba(230,232,241,0.62)',
  fontSize: 11,
  lineHeight: 1.35,
  fontWeight: 500,
};

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  return (
    <section aria-label="Contests" style={{ marginBottom: 20 }}>
      <h2 style={{ margin: '0 0 9px 4px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>
        Contests
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <button
          type="button"
          onClick={() => setLocation('/leaderboard')}
          aria-label="Open Weekly Contest"
          className="angular-page-card active:scale-[0.99] transition-transform"
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ position: 'relative', zIndex: 1, display: 'block', width: '100%', height: 82, marginBottom: 9, overflow: 'hidden', borderRadius: 13, background: 'rgba(20,39,83,0.72)' }}>
            <img src="/assets/weekly-contest-card.webp" alt="" width={640} height={274} loading="lazy" decoding="async" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
          </span>
          <span style={titleStyle}>WEEKLY CONTEST</span>
          <span style={subtitleStyle}>Watch ads and compete for weekly USD rewards.</span>
        </button>

        <button
          type="button"
          onClick={() => setLocation('/leaderboard?contest=ref')}
          aria-label="Open Referral Contest"
          className="angular-page-card active:scale-[0.99] transition-transform"
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ position: 'relative', zIndex: 1, width: 82, height: 82, marginBottom: 9, display: 'grid', placeItems: 'center' }}>
            <img src="/assets/hero-contest-mini.svg" alt="" width={82} height={82} loading="lazy" decoding="async" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
          </span>
          <span style={titleStyle}>REFERRAL CONTEST</span>
          <span style={subtitleStyle}>Invite active friends and compete for rewards.</span>
        </button>
      </div>
    </section>
  );
}
