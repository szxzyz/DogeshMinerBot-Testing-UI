import { Snowflake } from 'lucide-react';

function SantaIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M8.5 17.2 12 8.7c.7-1.7 2.4-2.8 4.2-2.8h7.7c1.3 0 2.3 1 2.3 2.3v1.3c0 1.6 1.1 3 2.6 3.6l4.5 1.7c1.3.5 2 1.8 1.6 3.1l-.1.3H8.5Z" fill="#E84B58" />
      <circle cx="29.1" cy="7.6" r="3.5" fill="#FFF" />
      <path d="M7 18.2c0-1.2 1-2.2 2.2-2.2h21.6c1.2 0 2.2 1 2.2 2.2v1.2c0 1.2-1 2.2-2.2 2.2H9.2C8 21.6 7 20.6 7 19.4v-1.2Z" fill="#FFF" />
      <path d="M10.1 23.1c1.8-2.1 4.5-3.4 7.5-3.4h4.8c3 0 5.7 1.3 7.5 3.4l2.2 6.1c.9 2.5-.9 5.1-3.5 5.1H11.4c-2.6 0-4.4-2.6-3.5-5.1l2.2-6.1Z" fill="#FFF" />
      <path d="M13.2 24.3c1.2-1.1 2.6-1.7 4.2-1.7m5.2 0c1.6 0 3 .6 4.2 1.7" stroke="#C9EFFF" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="16.3" cy="27.5" r="1.1" fill="#283B58" />
      <circle cx="23.7" cy="27.5" r="1.1" fill="#283B58" />
      <path d="M18.2 29.7c1.1-.9 2.5-.9 3.6 0-.4 1.1-1.1 1.6-1.8 1.6s-1.4-.5-1.8-1.6Z" fill="#F28C8C" />
      <path d="M9 31.5c1.6 1.2 3.5 1.8 5.5 1.8m11 0c2 0 3.9-.6 5.5-1.8" stroke="#DCEFFA" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export default function AutumnEventCard() {
  return (
    <section aria-label="Santa's Treasure Hunt" style={{ marginBottom: 12 }}>
      <div
        className="angular-page-card"
        style={{
          display: 'flex', alignItems: 'center', gap: 9, width: '100%', minHeight: 68,
          boxSizing: 'border-box', padding: '8px 10px', border: '1px solid rgba(190,235,255,0.72)', borderRadius: 18,
          background: 'linear-gradient(120deg, #dff5ff 0%, #b9e8fb 52%, #eafaff 100%)',
          boxShadow: '0 8px 22px rgba(81,177,221,0.2), inset 0 1px 0 rgba(255,255,255,0.9)',
          color: '#163b57',
        }}
      >
        <span aria-hidden="true" className="angular-cut-control" style={{ width: 42, height: 42, display: 'grid', placeItems: 'center', flexShrink: 0, borderRadius: 15, background: 'linear-gradient(145deg, #69c8f1, #a8e8ff)', boxShadow: '0 4px 10px rgba(60,153,196,0.2)' }}>
          <Snowflake size={24} strokeWidth={2.2} color="#fff" />
        </span>
        <span style={{ flex: 1, minWidth: 0, color: '#163b57', fontSize: 15, lineHeight: 1.15, fontWeight: 950, letterSpacing: '-0.025em' }}>
          Santa's Treasure Hunt
        </span>
        <span aria-hidden="true" style={{ width: 42, height: 42, display: 'grid', placeItems: 'center', flexShrink: 0, borderRadius: 14, background: 'rgba(255,255,255,0.62)' }}>
          <SantaIcon />
        </span>
      </div>
    </section>
  );
}
