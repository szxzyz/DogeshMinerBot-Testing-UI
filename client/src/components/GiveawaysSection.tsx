import { useLocation } from 'wouter';
import { Gift } from 'lucide-react';

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  return (
    <section aria-labelledby="giveaways-title" style={{ marginBottom: 14 }}>
      <h2 id="giveaways-title" style={{ margin: '0 0 3px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>
        Giveaways
      </h2>
      <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>
        Take part in giveaways and get rewards
      </p>
      <button
        type="button"
        onClick={() => setLocation('/leaderboard')}
        aria-label="Open Weekly Giveaway contest"
        className="angular-page-card active:scale-[0.99] transition-transform"
        style={{
          display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 68,
          boxSizing: 'border-box', padding: '8px 10px', border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 18, background: '#1E1E26', boxShadow: '0 8px 22px rgba(0,0,0,0.25)',
          color: '#fff', textAlign: 'left', cursor: 'pointer',
        }}
      >
        <span aria-hidden="true" className="angular-cut-control" style={{ width: 42, height: 42, display: 'grid', placeItems: 'center', flexShrink: 0, borderRadius: 15, background: 'linear-gradient(145deg, #7b61d1, #50419a)', boxShadow: '0 4px 10px rgba(0,0,0,0.2)' }}>
          <Gift size={23} strokeWidth={2.2} color="#fff" />
        </span>
        <span style={{ flex: 1, minWidth: 0, color: '#fff', fontSize: 15, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.025em' }}>
          Weekly Giveaway
        </span>
        <span aria-hidden="true" style={{ color: 'rgba(255,255,255,0.58)', fontSize: 22, lineHeight: 1 }}>›</span>
      </button>
    </section>
  );
}
