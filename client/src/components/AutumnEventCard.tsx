function SnowmanIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M16 15.5h16l-1.6-6.1H17.6L16 15.5Z" fill="#748FA2" />
      <path d="M14.5 16h19" stroke="#D8E5ED" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="24" cy="23" r="8.2" fill="#DCE8EF" />
      <circle cx="24" cy="37" r="10.2" fill="#C9D9E3" />
      <path d="m24 23 6.2 1.8-6.2 1.7v-3.5Z" fill="#C78355" />
      <circle cx="21.2" cy="21.5" r=".85" fill="#34495A" />
      <circle cx="26.8" cy="21.5" r=".85" fill="#34495A" />
      <path d="M19.5 29.7c2.8 1.7 6.2 1.7 9 0" stroke="#8DA8B9" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="21" cy="34.5" r="1.05" fill="#6C879A" />
      <circle cx="21" cy="39" r="1.05" fill="#6C879A" />
      <path d="M10.8 32.5 7 30.2m30.2 2.3 3.8-2.3" stroke="#9CB1BF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function AutumnEventCard() {
  return (
    <section aria-label="Santa's Treasure Hunt" style={{ marginBottom: 14 }}>
      <div
        className="angular-page-card"
        style={{
          position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: '100%', minHeight: 172, boxSizing: 'border-box', overflow: 'hidden', marginBottom: 0,
          padding: '18px 20px', border: '1px solid rgba(180,210,228,0.12)', borderRadius: 27,
          background: 'linear-gradient(145deg, rgba(121,174,204,0.13), rgba(67,106,129,0.08) 48%, rgba(255,255,255,0.015)), var(--giveaway-card-surface)',
          boxShadow: '0 10px 26px rgba(0,0,0,0.24)', color: '#e5eef4',
        }}
      >
        <span aria-hidden="true" style={{ position: 'absolute', right: -24, bottom: -65, width: 210, height: 210, borderRadius: '50%', background: 'radial-gradient(circle, rgba(130,184,212,0.12), rgba(130,184,212,0.025) 60%, transparent 72%)' }} />
        <span style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, textAlign: 'center' }}>
          <SnowmanIcon />
          <span style={{ color: '#e5eef4', fontSize: 23, lineHeight: 1.15, fontWeight: 950, letterSpacing: '-0.035em' }}>
            Santa's Treasure Hunt
          </span>
        </span>
      </div>
    </section>
  );
}
