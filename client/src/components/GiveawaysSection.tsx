import { useLocation } from 'wouter';

const cardStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 11,
  width: '100%',
  minHeight: 78,
  boxSizing: 'border-box' as const,
  padding: '8px 10px',
  border: '1px solid rgba(216,180,254,0.38)',
  borderRadius: 18,
  background: 'linear-gradient(90deg, #3d1580, #6b21a8)',
  boxShadow: '0 6px 18px rgba(107,33,168,0.25)',
  color: '#fff',
  textAlign: 'left' as const,
  cursor: 'pointer',
};

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  return (
    <section aria-label="Giveaways" style={{ marginBottom: 20 }}>
      <h2 style={{ margin: '0 0 3px 4px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>
        Giveaways
      </h2>
      <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>
        Take part in giveaways and get rewards
      </p>
      <button
        type="button"
        onClick={() => setLocation('/leaderboard')}
        aria-label="Open weekly leaderboard giveaway: top 3 users get rewards"
        className="angular-page-card active:scale-[0.99] transition-transform"
        style={cardStyle}
      >
        <span aria-hidden="true" style={{ width: 60, height: 60, flex: '0 0 60px', display: 'grid', placeItems: 'center' }}>
          <img src="/assets/hero-contest-mini.svg" alt="" width={60} height={60} loading="lazy" decoding="async" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
        </span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
          <span style={{ color: '#fff', fontSize: 15, lineHeight: 1.15, fontWeight: 900, letterSpacing: '-0.02em' }}>Weekly Giveaway</span>
          <span style={{ color: 'rgba(230,232,241,0.72)', fontSize: 11, lineHeight: 1.3, fontWeight: 600 }}>Top 3 users on the leaderboard get rewards.</span>
        </span>
        <span aria-hidden="true" style={{ color: 'rgba(255,255,255,0.48)', fontSize: 22, lineHeight: 1 }}>›</span>
      </button>
    </section>
  );
}
