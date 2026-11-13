import { Leaf, Sparkles } from 'lucide-react';
import { showNotification } from '@/components/AppNotification';

const SURFACE = 'linear-gradient(145deg, #23232d 0%, #1b1b25 65%, #30212b 100%)';

export default function AutumnEventCard() {
  return (
    <button
      type="button"
      onClick={() => showNotification('Autumn Event is coming soon', 'info')}
      aria-label="Autumn Event — Coming Soon"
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

      <span aria-hidden="true" style={{ position: 'absolute', right: 11, bottom: 8, width: 144, height: 128 }}>
        <span style={{ position: 'absolute', left: 13, top: 16, color: '#ef7336', transform: 'rotate(-28deg)', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.25))' }}><Leaf size={70} fill="rgba(239,115,54,0.55)" strokeWidth={1.5} /></span>
        <span style={{ position: 'absolute', right: 15, top: 8, color: '#efbd36', transform: 'rotate(31deg)', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.25))' }}><Leaf size={43} fill="rgba(239,189,54,0.52)" strokeWidth={1.7} /></span>
        <span style={{ position: 'absolute', left: 3, bottom: 12, color: '#dc493e', transform: 'rotate(-66deg)', filter: 'drop-shadow(0 3px 7px rgba(0,0,0,0.25))' }}><Leaf size={38} fill="rgba(220,73,62,0.55)" strokeWidth={1.5} /></span>
        <span style={{ position: 'absolute', right: 19, bottom: 2, width: 48, height: 34, borderRadius: '45% 45% 42% 42%', background: 'linear-gradient(180deg,#f5a13e,#db6426)', boxShadow: '0 7px 14px rgba(0,0,0,0.28)' }} />
        <span style={{ position: 'absolute', right: 42, bottom: 31, width: 8, height: 17, borderRadius: '8px 2px', background: '#6e9d50', transform: 'rotate(20deg)' }} />
        <span style={{ position: 'absolute', right: 2, top: 44, color: '#fff5d6', fontSize: 19 }}>✦</span>
        <span style={{ position: 'absolute', left: 0, top: 5, width: 7, height: 7, borderRadius: '50%', background: '#ee8c54' }} />
      </span>
    </button>
  );
}
