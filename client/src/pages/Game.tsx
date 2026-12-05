import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { X } from "lucide-react";

export default function GamePage() {
  const [flappyOpen, setFlappyOpen] = useState(false);
  useEffect(() => {
    if (!flappyOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFlappyOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [flappyOpen]);

  const openGame = () => setFlappyOpen(true);
  const handleBannerKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openGame();
    }
  };

  return <>
    <main className="mx-auto max-w-xl px-3 pb-28 pt-2 text-white">
      <section aria-label="Games" style={{ marginTop: -8 }}>
        <p style={{ margin: "0 0 8px 4px", color: "rgba(255,255,255,0.62)", fontSize: 12, lineHeight: 1.4 }}>Tap to play and boost your best score.</p>
        <article
          className="floppy-santa-banner"
          role="button"
          tabIndex={0}
          aria-label="Play Floppy Santa"
          aria-haspopup="dialog"
          onClick={openGame}
          onKeyDown={handleBannerKeyDown}
        >
          <span className="floppy-santa-banner__glow" aria-hidden="true" />
          <span className="floppy-santa-banner__moon" aria-hidden="true" />
          <span className="floppy-santa-banner__planet" aria-hidden="true" />
          <span className="floppy-santa-banner__comet" aria-hidden="true" />
          <span className="floppy-santa-banner__clouds" aria-hidden="true" />
          <span className="floppy-santa-banner__snowflake floppy-santa-banner__snowflake--one" aria-hidden="true" />
          <span className="floppy-santa-banner__snowflake floppy-santa-banner__snowflake--two" aria-hidden="true" />
          <div className="floppy-santa-banner__copy">
            <div className="floppy-santa-banner__eyebrow"><span aria-hidden="true" /> HOLIDAY ARCADE</div>
            <h2 className="floppy-santa-banner__title"><span className="floppy-santa-banner__floppy">Floppy<svg className="floppy-santa-banner__hat" viewBox="0 0 82 65" aria-hidden="true"><path d="M12 45C12 23 31 9 63 9c-10 12-6 22 8 31l-5 11c-16-8-35-7-52 0Z" fill="#ef334f" stroke="#25134f" strokeWidth="4" strokeLinejoin="round"/><path d="M10 43c17-9 41-10 63-2l-3 12c-20-7-40-6-57 2Z" fill="#fff" stroke="#25134f" strokeWidth="4" strokeLinejoin="round"/><circle cx="11" cy="53" r="8" fill="#fff" stroke="#25134f" strokeWidth="4"/></svg></span><br /><span className="floppy-santa-banner__santa">Santa</span></h2>
            <p className="floppy-santa-banner__subtitle">Help Santa fly through the winter sky.</p>
            <div className="floppy-santa-banner__hint"><span className="floppy-santa-banner__hint-play" aria-hidden="true" /> TAP TO FLY</div>
          </div>
          <div className="floppy-santa-banner__art" aria-hidden="true">
            <img src="/assets/floppy-santa-rocket.png" alt="" />
          </div>
        </article>
      </section>
    </main>
    {flappyOpen && <div role="dialog" aria-modal="true" aria-label="Floppy Santa" className="fixed inset-0 z-[10000] bg-[#060912]">
      <iframe title="Floppy Santa" src="/games/flappy-spaceship.html" allow="fullscreen" className="absolute inset-0 h-full w-full border-0 bg-[#060912]" />
      <button type="button" onClick={() => setFlappyOpen(false)} aria-label="Back to games" title="Back to games" className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+46px)] right-3 z-10 flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-3 text-xs font-bold text-white shadow-lg backdrop-blur-md">
        <X size={16} aria-hidden="true" />
        <span>Back</span>
      </button>
    </div>}
  </>;
}
