import { useLocation } from 'wouter';

const cardStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 11,
  width: '100%',
  minHeight: 78,
  boxSizing: 'border-box' as const,
  padding: '8px 10px',
  border: 0,
  borderRadius: 18,
  background: 'var(--giveaway-card-surface)',
  boxShadow: '0 8px 22px rgba(0,0,0,0.23)',
  color: '#fff',
  textAlign: 'left' as const,
  cursor: 'pointer',
};

function TrophyIcon() {
  return (
    <span aria-hidden="true" style={{ width: 60, height: 60, flex: '0 0 60px', display: 'grid', placeItems: 'center' }}>
      <img src="/assets/hero-contest-mini.svg" alt="" width={60} height={60} loading="lazy" decoding="async" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
    </span>
  );
}

function CardCopy({ title, caption }: { title: string; caption: string }) {
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
      <span style={{ color: '#fff', fontSize: 15, lineHeight: 1.15, fontWeight: 900, letterSpacing: '-0.02em' }}>{title}</span>
      <span style={{ color: 'rgba(230,232,241,0.62)', fontSize: 11, lineHeight: 1.3, fontWeight: 500 }}>{caption}</span>
    </span>
  );
}

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  return (
    <section aria-label="Giveaways" style={{ marginBottom: 20 }}>
      <h2 style={{ margin: '0 0 9px 4px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>
        Giveaways
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button
          type="button"
          onClick={() => setLocation('/leaderboard')}
          aria-label="Open Weekly Giveaway"
          className="angular-page-card active:scale-[0.99] transition-transform"
          style={cardStyle}
        >
          <TrophyIcon />
          <CardCopy title="Weekly Giveaway" caption="Watch ads and compete for weekly rewards." />
          <span aria-hidden="true" style={{ color: 'rgba(255,255,255,0.48)', fontSize: 22, lineHeight: 1 }}>›</span>
        </button>

        <button
          type="button"
          onClick={() => setLocation('/leaderboard?contest=ref')}
          aria-label="Open Referral Contest"
          className="angular-page-card active:scale-[0.99] transition-transform"
          style={cardStyle}
        >
          <TrophyIcon />
          <CardCopy title="Referral Contest" caption="Invite active friends and compete for rewards." />
          <span aria-hidden="true" style={{ color: 'rgba(255,255,255,0.48)', fontSize: 22, lineHeight: 1 }}>›</span>
        </button>
      </div>
    </section>
  );
}
