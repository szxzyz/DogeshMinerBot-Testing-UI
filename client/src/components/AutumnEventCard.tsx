import { Snowflake } from 'lucide-react';

function SnowmanIcon() {
  return (
    <svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M16 15.5h16l-1.6-6.1H17.6L16 15.5Z" fill="#738EA3" />
      <path d="M14.5 16h19" stroke="#C6D7E3" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="24" cy="23" r="8.2" fill="#C5D6E2" />
      <circle cx="24" cy="37" r="10.2" fill="#AFC4D3" />
      <path d="m24 23 6.2 1.8-6.2 1.7v-3.5Z" fill="#C78355" />
      <circle cx="21.2" cy="21.5" r=".85" fill="#34495A" />
      <circle cx="26.8" cy="21.5" r=".85" fill="#34495A" />
      <path d="M19.5 29.7c2.8 1.7 6.2 1.7 9 0" stroke="#7595AA" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="21" cy="34.5" r="1.05" fill="#6C879A" />
      <circle cx="21" cy="39" r="1.05" fill="#6C879A" />
      <path d="M10.8 32.5 7 30.2m30.2 2.3 3.8-2.3" stroke="#859FB1" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function AutumnEventCard() {
  return (
    <section aria-label="Santa's Treasure Hunt" style={{ marginBottom: 12 }}>
      <div
        className="angular-page-card"
        style={{
          position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
          width: '100%', minHeight: 76, boxSizing: 'border-box', overflow: 'hidden', padding: '10px 14px',
          border: '1px solid rgba(142,177,201,0.22)', borderRadius: 18,
          background: 'linear-gradient(135deg, #263746 0%, #304758 50%, #263845 100%)',
          boxShadow: '0 7px 18px rgba(4,12,20,0.3), inset 0 1px 0 rgba(220,237,248,0.07)',
          color: '#e2edf4',
        }}
      >
        <Snowflake aria-hidden="true" size={17} strokeWidth={1.8} color="#9db7c9" style={{ flexShrink: 0, opacity: 0.76 }} />
        <SnowmanIcon />
        <span style={{ color: '#e4eef5', fontSize: 18, lineHeight: 1.15, fontWeight: 900, letterSpacing: '-0.025em', textAlign: 'center' }}>
          Santa's Treasure Hunt
        </span>
        <Snowflake aria-hidden="true" size={17} strokeWidth={1.8} color="#9db7c9" style={{ flexShrink: 0, opacity: 0.76 }} />
      </div>
    </section>
  );
}
