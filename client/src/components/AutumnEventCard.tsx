import { Sparkles } from 'lucide-react';
import { showNotification } from '@/components/AppNotification';

const SURFACE = 'var(--giveaway-card-surface)';

export default function AutumnEventCard() {
  return (
    <button
      type="button"
      onClick={() => showNotification('Autumn Event is coming soon', 'info')}
      aria-label="Autumn Event — Coming Soon"
      className="angular-page-card"
      style={{
        position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        width: '100%', minHeight: 172, boxSizing: 'border-box', overflow: 'hidden', marginBottom: 14,
        padding: '18px 18px 18px 20px', border: '1px solid rgba(255,255,255,0.035)', borderRadius: 27,
        background: SURFACE, boxShadow: '0 10px 26px rgba(0,0,0,0.24)', color: '#fff', textAlign: 'left', cursor: 'pointer',
      }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', right: -24, bottom: -65, width: 210, height: 210, borderRadius: '50%', background: 'radial-gradient(circle, rgba(238,104,39,0.2), rgba(238,104,39,0.035) 60%, transparent 72%)' }} />
      <span style={{ position: 'relative', zIndex: 1, minWidth: 0, width: '66%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 11, padding: '6px 12px', borderRadius: 999, background: 'rgba(50,191,133,0.17)', color: '#56d5a1', fontSize: 12, lineHeight: 1, fontWeight: 800 }}>
          <Sparkles size={13} aria-hidden="true" />Coming Soon
        </span>
        <span style={{ marginBottom: 8, color: '#fff', fontSize: 24, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em', whiteSpace: 'nowrap' }}>
          AUTUMN EVENT
        </span>
        <span style={{ color: 'rgba(230,232,241,0.58)', fontSize: 13, lineHeight: 1.45, fontWeight: 500 }}>
          Collect leaves from ads, exchange them for prizes and climb the leaderboard.
        </span>
      </span>

      <img
        src="/assets/hero-event-autumn.svg"
        alt=""
        aria-hidden="true"
        style={{ position: 'absolute', right: 8, bottom: 5, zIndex: 1, width: 132, height: 132, objectFit: 'contain', filter: 'drop-shadow(0 6px 12px rgba(0,0,0,0.25))' }}
      />
    </button>
  );
}
