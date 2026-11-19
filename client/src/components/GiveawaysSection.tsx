import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { TonIcon } from '@/components/TonIcon';

const SURFACE = 'var(--giveaway-card-surface)';
const CARD_COUNT = 2;
const AUTO_ADVANCE_MS = 6000;

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const suppressCardClick = useRef(false);
  const clickResetTimer = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % CARD_COUNT);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [activeIndex]);

  useEffect(() => () => {
    if (clickResetTimer.current !== null) window.clearTimeout(clickResetTimer.current);
  }, []);

  const cardStyle = {
    position: 'relative' as const,
    display: 'flex',
    flexDirection: 'row' as const,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
    minHeight: 136,
    minWidth: 0,
    boxSizing: 'border-box' as const,
    overflow: 'hidden',
    padding: '16px 18px',
    border: '1px solid rgba(255,255,255,0.035)',
    borderRadius: 22,
    background: SURFACE,
    boxShadow: '0 9px 24px rgba(0,0,0,0.23)',
    color: '#fff',
    textAlign: 'left' as const,
    cursor: 'pointer',
  };

  const titleStyle = {
    position: 'relative' as const,
    zIndex: 1,
    marginBottom: 7,
    color: '#fff',
    fontSize: 20,
    lineHeight: 1.05,
    fontWeight: 950,
    letterSpacing: '-0.035em',
  };

  const subtitleStyle = {
    position: 'relative' as const,
    zIndex: 1,
    color: 'rgba(230,232,241,0.68)',
    fontSize: 13,
    lineHeight: 1.4,
    fontWeight: 500,
  };

  const artStyle = {
    position: 'relative' as const,
    zIndex: 1,
    flex: '0 0 72px',
    width: 72,
    height: 72,
    display: 'grid',
    placeItems: 'center',
  };

  const moveBy = (amount: number) => {
    setActiveIndex((index) => (index + amount + CARD_COUNT) % CARD_COUNT);
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const distance = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(distance) >= 40) {
      suppressCardClick.current = true;
      if (clickResetTimer.current !== null) window.clearTimeout(clickResetTimer.current);
      clickResetTimer.current = window.setTimeout(() => {
        suppressCardClick.current = false;
        clickResetTimer.current = null;
      }, 500);
      moveBy(distance < 0 ? 1 : -1);
    }
  };

  const slideStyle = (index: number) => ({
    flex: '0 0 50%',
    width: '50%',
    minWidth: 0,
    boxSizing: 'border-box' as const,
    padding: '0 2px',
    opacity: index === activeIndex ? 1 : 0.55,
    transition: 'opacity 280ms ease',
  });

  const controlStyle = {
    width: 32,
    height: 30,
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 10,
    background: 'rgba(255,255,255,0.055)',
    color: '#fff',
    fontSize: 17,
    lineHeight: 1,
    cursor: 'pointer',
  };

  return (
    <section aria-label="Giveaways" aria-roledescription="carousel" style={{ marginBottom: 14 }}>
      <h2 style={{ margin: '0 0 12px 4px', color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.035em' }}>
        GIVEAWAYS
      </h2>

      <div
        aria-label="Giveaway cards"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { touchStartX.current = null; }}
        style={{ width: '100%', overflow: 'hidden', touchAction: 'pan-y' }}
      >
        <div style={{
          display: 'flex',
          width: '200%',
          transform: `translateX(-${activeIndex * 50}%)`,
          transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}>
          <div role="group" aria-roledescription="slide" aria-label="1 of 2" aria-hidden={activeIndex !== 0} style={slideStyle(0)}>
            <button
              type="button"
              onClick={() => {
                if (suppressCardClick.current) return;
                setLocation('/leaderboard');
              }}
              aria-label="TON Giveaway. Up to 10 TON every week for 10 winners. Get tickets for tasks."
              tabIndex={activeIndex === 0 ? 0 : -1}
              style={cardStyle}
            >
              <span aria-hidden="true" style={{ position: 'absolute', width: 142, height: 142, right: -48, top: -3, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,152,234,0.22) 0%, rgba(0,152,234,0.05) 55%, transparent 72%)' }} />
              <span style={{ position: 'relative', zIndex: 1, flex: '1 1 auto', minWidth: 0 }}>
                <span style={{ ...titleStyle, display: 'block' }}>TON GIVEAWAY</span>
                <span style={subtitleStyle}>
                  Up to <b style={{ color: '#f3ca59', fontWeight: 800 }}>10 TON</b> for 10 winners. Get tickets for tasks.
                </span>
              </span>
              <span aria-hidden="true" style={{ ...artStyle, borderRadius: '50%', background: 'linear-gradient(145deg,#51c7ff,#0785d0 65%,#0665ac)', border: '4px solid #159fe4', boxShadow: '0 8px 18px rgba(0,0,0,0.32), inset 0 0 0 3px rgba(255,255,255,0.12)' }}>
                <TonIcon size={48} />
              </span>
            </button>
          </div>

          <div role="group" aria-roledescription="slide" aria-label="2 of 2" aria-hidden={activeIndex !== 1} style={slideStyle(1)}>
            <button
              type="button"
              onClick={() => {
                if (suppressCardClick.current) return;
                setLocation('/leaderboard?contest=ref');
              }}
              aria-label="Open Referral Contest"
              tabIndex={activeIndex === 1 ? 0 : -1}
              style={cardStyle}
            >
              <span aria-hidden="true" style={{ position: 'absolute', width: 142, height: 142, right: -48, top: -3, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,181,54,0.18) 0%, rgba(245,181,54,0.04) 58%, transparent 72%)' }} />
              <span style={{ position: 'relative', zIndex: 1, flex: '1 1 auto', minWidth: 0 }}>
                <span style={{ ...titleStyle, display: 'block' }}>INVITE &amp; WIN</span>
                <span style={subtitleStyle}>
                  Invite friends and share <b style={{ color: '#f3ca59', fontWeight: 800 }}>up to 10 TON</b> every week.
                </span>
              </span>
              <span aria-hidden="true" style={artStyle}>
                <img src="/assets/hero-contest-mini.svg" alt="" width={72} height={72} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
              </span>
            </button>
          </div>
        </div>
      </div>

      <div aria-label="Giveaway navigation" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 8 }}>
        <button type="button" aria-label="Previous giveaway" onClick={() => moveBy(-1)} style={controlStyle}>‹</button>
        <span aria-live="polite" aria-atomic="true" style={{ minWidth: 34, color: 'rgba(230,232,241,0.62)', fontSize: 12, textAlign: 'center' }}>
          {activeIndex + 1} of {CARD_COUNT}
        </span>
        <button type="button" aria-label="Next giveaway" onClick={() => moveBy(1)} style={controlStyle}>›</button>
      </div>
    </section>
  );
}
