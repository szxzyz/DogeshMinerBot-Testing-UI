import { Leaf } from 'lucide-react';
import { showNotification } from '@/components/AppNotification';

const SURFACE = 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)';

export default function AutumnEventCard() {
  return (
    <button
      type="button"
      className="angular-contest-panel"
      onClick={() => showNotification('Autumn Event is coming soon', 'info')}
      aria-label="Autumn Event — Coming Soon"
      style={{
        position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
        width: '100%', minHeight: 156, boxSizing: 'border-box', overflow: 'hidden', marginBottom: 14,
        padding: '18px 20px', border: '1px solid rgba(255,255,255,0.08)',
        background: SURFACE, color: '#fff', textAlign: 'left', cursor: 'pointer',
      }}
    >
      <span style={{ position: 'relative', zIndex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, marginBottom: 12, padding: '5px 9px', border: '1px solid rgba(238,155,75,0.35)', background: 'rgba(238,155,75,0.08)', color: '#e9a45e', fontSize: 11, lineHeight: 1, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          <span aria-hidden="true" style={{ width: 5, height: 5, background: '#e9a45e' }} />Coming Soon
        </span>
        <span style={{ marginBottom: 8, color: '#fff', fontSize: 22, lineHeight: 1.1, fontWeight: 800, letterSpacing: '-0.035em', whiteSpace: 'nowrap' }}>
          AUTUMN EVENT
        </span>
        <span style={{ maxWidth: 350, color: 'rgba(230,232,241,0.62)', fontSize: 12, lineHeight: 1.5, fontWeight: 500 }}>
          Collect leaves from ads, exchange them for prizes and climb the leaderboard.
        </span>
      </span>

      <span aria-hidden="true" style={{ flex: '0 0 54px', width: 54, height: 54, display: 'grid', placeItems: 'center', border: '1px solid rgba(238,155,75,0.2)', background: 'rgba(238,155,75,0.06)', color: '#d98c4c' }}>
        <Leaf size={30} strokeWidth={1.5} />
      </span>
    </button>
  );
}
