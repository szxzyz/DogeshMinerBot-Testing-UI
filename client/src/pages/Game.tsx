import { useEffect, useState } from "react";
import { Rocket, X } from "lucide-react";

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

  return <>
    <main className="mx-auto max-w-md px-3 pb-28 pt-2 text-white">
      <section aria-label="Games" style={{ marginTop: -8 }}>
        <p style={{ margin: "0 0 8px 4px", color: "rgba(255,255,255,0.62)", fontSize: 12, lineHeight: 1.4 }}>Tap to play and boost your best score.</p>
        <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: "#1E1E26", border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)", marginBottom: 9 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div aria-hidden="true" className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #ff6687, #7457e8)", color: "#fff", boxShadow: "0 4px 12px rgba(143,87,232,0.24)" }}>
              <Rocket size={23} strokeWidth={2.1} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>Flappy Spaceship</div>
              <div style={{ marginTop: 5, color: "rgba(255,255,255,0.58)", fontSize: 11, lineHeight: 1.25 }}>Tap to boost · Beat your best score</div>
            </div>
            <button type="button" onClick={() => setFlappyOpen(true)} aria-label="Play Flappy Spaceship" className="angular-cut-control" style={{ background: "linear-gradient(90deg, #168cff, #2878df)", color: "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>
              Play
            </button>
          </div>
        </article>
      </section>
    </main>
    {flappyOpen && <div role="dialog" aria-modal="true" aria-label="Flappy Spaceship" className="fixed inset-0 z-[10000] bg-[#060912]">
      <iframe title="Flappy Spaceship" src="/games/flappy-spaceship.html" allow="fullscreen" className="absolute inset-0 h-full w-full border-0 bg-[#060912]" />
      <button type="button" onClick={() => setFlappyOpen(false)} aria-label="Back to games" title="Back to games" className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+46px)] right-3 z-10 flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-3 text-xs font-bold text-white shadow-lg backdrop-blur-md">
        <X size={16} aria-hidden="true" />
        <span>Back</span>
      </button>
    </div>}
  </>;
}
