import { useEffect, useState } from "react";
import { Rocket, RotateCw, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import SpinSheet from "@/components/SpinSheet";
import PromoCodeInput from "@/components/PromoCodeInput";

type Prize = { type: string; amount: number; label: string; oddsPercent: number };
type SpinStatus = { freeSpinAvailable: boolean; referralSpins: number; activeFriends: number; cooldownHours: number; nextFreeSpinAt: string | null; prizes: Prize[] };

function formatSpinCountdown(nextFreeSpinAt: string, now: number) {
  const seconds = Math.max(0, Math.floor((new Date(nextFreeSpinAt).getTime() - now) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function GamePage() {
  const [spinOpen, setSpinOpen] = useState(false);
  const [flappyOpen, setFlappyOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { data: status } = useQuery<SpinStatus>({ queryKey: ["/api/spin/status"], staleTime: 15_000, refetchInterval: 30_000 });
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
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

  const freeSpinCountdown = status?.nextFreeSpinAt ? formatSpinCountdown(status.nextFreeSpinAt, now) : null;

  return <>
    <main className="mx-auto max-w-md px-3 pb-28 pt-2 text-white">
      <section aria-label="Promo code" className="mb-4">
        <p className="mb-2 ml-1 text-xs text-white/60">Enter promo codes and get rewards.</p>
        <PromoCodeInput />
      </section>

      <section aria-label="Games" style={{ marginTop: -8 }}>
        <p style={{ margin: "0 0 8px 4px", color: "rgba(255,255,255,0.62)", fontSize: 12, lineHeight: 1.4 }}>Tap to play, boost your best score, or try Lucky Spin.</p>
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

        <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: "#1E1E26", border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div aria-hidden="true" className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #4285f4, #5b4be7)", color: "#fff", boxShadow: "0 4px 12px rgba(66,133,244,0.22)" }}>
              <RotateCw size={23} strokeWidth={2.2} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>Lucky Spin</div>
              <div className="card-reward-amount" aria-label={freeSpinCountdown ? `Next free spin in ${freeSpinCountdown}` : "Spin reward"} style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 5, color: "#22c55e", fontVariantNumeric: "tabular-nums" }}>{freeSpinCountdown ?? "Up to 0.05 USD or TON"}</div>
            </div>
            <button type="button" onClick={() => setSpinOpen(true)} className="angular-cut-control" style={{ background: "linear-gradient(90deg, #168cff, #2878df)", color: "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>
              Spin
            </button>
          </div>
        </article>
      </section>
    </main>
    <SpinSheet open={spinOpen} onClose={() => setSpinOpen(false)} status={status} />
    {flappyOpen && <div role="dialog" aria-modal="true" aria-label="Flappy Spaceship" className="fixed inset-0 z-[10000] bg-[#060912]">
      <iframe title="Flappy Spaceship" src="/games/flappy-spaceship.html" allow="fullscreen" className="absolute inset-0 h-full w-full border-0 bg-[#060912]" />
      <button type="button" onClick={() => setFlappyOpen(false)} aria-label="Back to games" title="Back to games" className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+46px)] right-3 z-10 flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-3 text-xs font-bold text-white shadow-lg backdrop-blur-md">
        <X size={16} aria-hidden="true" />
        <span>Back</span>
      </button>
    </div>}
  </>;
}
