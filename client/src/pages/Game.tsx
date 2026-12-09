import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import SpinSheet from "@/components/SpinSheet";
import PromoCodeInput from "@/components/PromoCodeInput";

type ActiveGame = "floppy" | "doodle" | null;

function getDailyResetCountdown() {
  const now = new Date();
  const minuteOfDay = now.getUTCHours() * 60 + now.getUTCMinutes();
  const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (minuteOfDay < 6 * 60 + 30) nextReset.setUTCHours(6, 30, 0, 0);
  else if (minuteOfDay < 18 * 60 + 30) nextReset.setUTCHours(18, 30, 0, 0);
  else {
    nextReset.setUTCDate(nextReset.getUTCDate() + 1);
    nextReset.setUTCHours(6, 30, 0, 0);
  }
  const secondsLeft = Math.max(0, Math.ceil((nextReset.getTime() - now.getTime()) / 1000));
  const hours = Math.floor(secondsLeft / 3600);
  const minutes = Math.floor((secondsLeft % 3600) / 60);
  const seconds = secondsLeft % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function GamePage() {
  const [activeGame, setActiveGame] = useState<ActiveGame>(null);
  const [resetCountdown, setResetCountdown] = useState(getDailyResetCountdown);
  const [spinOpen, setSpinOpen] = useState(false);
  const { data: spinStatus } = useQuery<any>({ queryKey: ["/api/spin/status"], staleTime: 15_000, refetchInterval: 30_000 });
  const spinsRemaining = Math.max(0, Number(spinStatus?.referralSpins || 0)) + (spinStatus?.freeSpinAvailable ? 1 : 0);
  useEffect(() => {
    if (!activeGame) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveGame(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [activeGame]);

  useEffect(() => {
    const timer = window.setInterval(() => setResetCountdown(getDailyResetCountdown()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const openFloppy = () => setActiveGame("floppy");
  const openDoodle = () => setActiveGame("doodle");
  const handleBannerKeyDown = (event: ReactKeyboardEvent<HTMLElement>, open: () => void) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  };
  const gameTitle = activeGame === "doodle" ? "Doodle Jump" : "Floppy Santa";
  const gameSrc = activeGame === "doodle" ? "/games/doodle-jump.html" : "/games/flappy-spaceship.html";

  return <>
    <main className="game-page xmethod-page mx-auto max-w-xl px-3 pb-28 pt-2 text-white">
      <header style={{ margin: "2px 4px 18px" }}>
        <h1 style={{ margin: 0, color: "#EFEFEF", fontSize: "clamp(27px, 7vw, 34px)", lineHeight: 1.02, fontWeight: 950, letterSpacing: "-0.05em" }}>
          The better you play<br />
          <span style={{ background: "linear-gradient(90deg,#F9D601,#FFE45C)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>The more you earn</span>
        </h1>
        <p style={{ display: "flex", alignItems: "center", gap: 7, margin: "8px 0 0", color: "rgba(239, 239, 239,0.68)", fontSize: 12, lineHeight: 1.4 }}>
          <span>Paid runs reset in</span>
          <time aria-label={`Paid game runs reset in ${resetCountdown} UTC`} style={{ color: "#DCE6FF", fontSize: 12, fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: "0.03em", fontFamily: "Roboto Mono, monospace" }}>{resetCountdown} UTC</time>
        </p>
      </header>
      <section aria-label="Promo code" style={{ marginBottom: 14 }}>
        <PromoCodeInput />
      </section>
      <button type="button" onClick={() => setSpinOpen(true)} aria-label="Open Spin" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", minHeight: 64, marginBottom: 18, padding: "12px 16px", border: "1px solid rgba(249, 214, 1,.32)", borderRadius: 18, background: "radial-gradient(ellipse at 90% 10%, rgba(249, 214, 1,.10), transparent 52%), #1E1E1E", color: "#EFEFEF", textAlign: "left", cursor: "pointer" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 11 }}><svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true" style={{ animation: "spin 2.8s linear infinite" }}><path d="M22.9 5.6C17.5 2.3 9.4 4.1 6.1 9.7c-3.6 6.1-1 13.9 5.3 16.5 6.8 2.8 14.2-1.6 14.2-8.5 0-4.5-3.6-8-7.8-7.5-3.2.4-5.3 3.4-4.5 6.2.6 2.1 3.1 3.2 5 2.2" stroke="#F9D601" strokeWidth="2.8" strokeLinecap="round"/><path d="m22.5 4.1 1 3.3-3.4.6" stroke="#FFE45C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg><span><strong style={{ display: "block", fontSize: 15, fontWeight: 900 }}>Spin</strong><span style={{ color: "rgba(255,255,255,.66)", fontSize: 11 }}>{spinsRemaining} spin{spinsRemaining === 1 ? "" : "s"} left</span></span></span>
        <span style={{ color: "#F9D601", fontSize: 20, fontWeight: 900 }} aria-hidden="true">›</span>
      </button>
      <section className="game-featured-section" aria-label="Holiday arcade" style={{ marginTop: -4 }}>
        <p style={{ margin: "0 0 8px 4px", color: "rgba(255,255,255,0.54)", fontSize: 10, fontWeight: 900, letterSpacing: "0.16em" }}>HOLIDAY FLIGHT</p>
        <article
          className="floppy-santa-banner"
          role="button"
          tabIndex={0}
          aria-label="Play Floppy Santa"
          aria-haspopup="dialog"
          onClick={openFloppy}
          onKeyDown={(event) => handleBannerKeyDown(event, openFloppy)}
        >
          <div className="floppy-santa-banner__copy">
            <div className="floppy-santa-banner__eyebrow"><span aria-hidden="true" /> HOLIDAY ARCADE</div>
            <h2 className="floppy-santa-banner__title"><span className="floppy-santa-banner__floppy">Floppy<svg className="floppy-santa-banner__hat" viewBox="0 0 82 65" aria-hidden="true"><path d="M12 45C12 23 31 9 63 9c-10 12-6 22 8 31l-5 11c-16-8-35-7-52 0Z" fill="#3670FF" stroke="#1E3A6E" strokeWidth="4" strokeLinejoin="round"/><path d="M10 43c17-9 41-10 63-2l-3 12c-20-7-40-6-57 2Z" fill="#EFEFEF" stroke="#1E3A6E" strokeWidth="4" strokeLinejoin="round"/><circle cx="11" cy="53" r="8" fill="#EFEFEF" stroke="#1E3A6E" strokeWidth="4"/></svg></span><br /><span className="floppy-santa-banner__santa">Santa</span></h2>
            <p className="floppy-santa-banner__subtitle">Help Santa fly through the winter sky.</p>
            <div className="floppy-santa-banner__hint"><span className="floppy-santa-banner__hint-play" aria-hidden="true" /> TAP TO FLY</div>
          </div>
          <div className="floppy-santa-banner__art" aria-hidden="true">
            <img src="/assets/floppy-santa-rocket.png" alt="" />
          </div>
        </article>
      </section>

      <section className="game-doodle-section" aria-label="Doodle Jump endless platform game" style={{ marginTop: 20 }}>
        <p style={{ margin: "0 0 8px 4px", color: "rgba(255,255,255,0.54)", fontSize: 10, fontWeight: 900, letterSpacing: "0.16em" }}>ENDLESS JUMP · NEW GAME</p>
        <article
          role="button"
          tabIndex={0}
          aria-label="Play Doodle Jump"
          aria-haspopup="dialog"
          onClick={openDoodle}
          onKeyDown={(event) => handleBannerKeyDown(event, openDoodle)}
          className="game-doodle-card"
          style={{
            position: "relative", isolation: "isolate", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
            width: "100%", minHeight: 176, boxSizing: "border-box", overflow: "hidden", padding: "17px 17px 17px 20px",
            border: "1px solid rgba(249, 214, 1,0.48)", borderRadius: 24,
            background: "radial-gradient(ellipse at 87% 18%, rgba(107, 148, 255,.18), transparent 38%), linear-gradient(140deg, #212632 0%, #20232E 56%, #24242A 100%)",
            boxShadow: "0 12px 30px rgba(15, 15, 15,.32), inset 0 1px 0 rgba(255,255,255,.1)", color: "#EFEFEF", cursor: "pointer",
            WebkitTapHighlightColor: "transparent", touchAction: "manipulation", transition: "transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease",
          }}
        >
          <div style={{ position: "relative", zIndex: 2, minWidth: 0, flex: "1 1 61%" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 9px", border: "1px solid rgba(249, 214, 1,.38)", borderRadius: 999, background: "rgba(20, 20, 20,.56)", color: "#FFE45C", fontSize: 8, fontWeight: 900, letterSpacing: ".13em" }}><span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", background: "#F9D601", boxShadow: "0 0 8px #F9D601" }} /> TAP TO PLAY</span>
            <h2 style={{ margin: "10px 0 4px", color: "#EFEFEF", fontSize: "clamp(30px,8vw,39px)", fontWeight: 950, fontStyle: "italic", letterSpacing: "-.055em", lineHeight: .92 }}>Doodle<br /><span style={{ color: "#F9D601" }}>Jump!</span></h2>
            <p style={{ maxWidth: 205, margin: 0, color: "rgba(239, 239, 239,.76)", fontSize: 11, fontWeight: 550, lineHeight: 1.4 }}>Bounce higher, dodge the drops, and chase your best score.</p>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 11, color: "#9DB8FF", fontSize: 9, fontWeight: 900, letterSpacing: ".12em" }}>CLIMB THE SKY <ArrowUpRight size={14} aria-hidden="true" /></div>
          </div>
          <div aria-hidden="true" style={{ position: "relative", zIndex: 1, display: "grid", placeItems: "center", width: 124, height: 140, flex: "0 0 36%", marginRight: -7, borderRadius: 28, background: "radial-gradient(circle, rgba(249, 214, 1,.16), transparent 67%)" }}>
            <div style={{ position: "absolute", right: 5, top: 24, width: 78, height: 14, borderRadius: 8, background: "linear-gradient(180deg,#FFE45C,#F9D601)", boxShadow: "0 4px 12px #0003" }} />
            <div style={{ position: "absolute", left: 4, bottom: 25, width: 89, height: 13, borderRadius: 8, background: "linear-gradient(180deg,#9DB8FF,#2F65D8)", transform: "rotate(-7deg)", boxShadow: "0 4px 12px #0003" }} />
            <div style={{ position: "relative", width: 63, height: 70, marginTop: -8, border: "2px solid rgba(255,255,255,.5)", borderRadius: "48% 48% 44% 44%", background: "linear-gradient(150deg,#6B94FF,#6B94FF 82%)", boxShadow: "0 11px 24px #0004", transform: "rotate(-7deg)" }}>
              <span style={{ position: "absolute", left: 15, top: 22, width: 6, height: 9, borderRadius: "50%", background: "#222A3A", boxShadow: "17px 0 #222A3A" }} />
              <span style={{ position: "absolute", left: 23, top: 39, width: 13, height: 7, borderBottom: "2px solid #222A3A", borderRadius: "0 0 50% 50%" }} />
              <span style={{ position: "absolute", left: 29, top: -12, width: 2, height: 16, borderRadius: 2, background: "#9DB8FF", transform: "rotate(14deg)" }} />
              <span style={{ position: "absolute", left: 32, top: -16, width: 7, height: 7, borderRadius: "50%", background: "#FFE45C", boxShadow: "0 0 10px #FFE45C" }} />
            </div>
            <span style={{ position: "absolute", left: 12, top: 15, color: "#FFE45C", fontSize: 16 }}>✦</span>
            <span style={{ position: "absolute", right: 8, bottom: 12, color: "#6B94FF", fontSize: 13 }}>✦</span>
          </div>
        </article>
      </section>
    </main>
    <SpinSheet open={spinOpen} onClose={() => setSpinOpen(false)} status={spinStatus} />
    {activeGame && <div role="dialog" aria-modal="true" aria-label={gameTitle} className="game-modal fixed inset-0 z-[10000] bg-[#1D1D1D]">
      <iframe title={gameTitle} src={gameSrc} allow="fullscreen" className="absolute inset-0 h-full w-full border-0 bg-[#1D1D1D]" />
      <button type="button" onClick={() => setActiveGame(null)} aria-label="Back to games" title="Back to games" className="game-back-button absolute bottom-[calc(env(safe-area-inset-bottom,0px)+46px)] right-3 z-10 flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-[#242424]/80 px-3 text-xs font-bold text-white shadow-lg backdrop-blur-md">
        <X size={16} aria-hidden="true" />
        <span>Back</span>
      </button>
    </div>}
  </>;
}
