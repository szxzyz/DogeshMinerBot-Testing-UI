import { useState } from "react";
import { RotateCw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import SpinSheet from "@/components/SpinSheet";
import GameFarmingSection from "@/components/GameFarmingSection";
import PromoCodeInput from "@/components/PromoCodeInput";

type Prize = { type: string; amount: number; label: string; oddsPercent: number };
type SpinStatus = { freeSpinAvailable: boolean; referralSpins: number; activeFriends: number; cooldownHours: number; nextFreeSpinAt: string | null; prizes: Prize[] };

export default function GamePage() {
  const [spinOpen, setSpinOpen] = useState(false);
  const { data: status } = useQuery<SpinStatus>({ queryKey: ["/api/spin/status"], staleTime: 15_000, refetchInterval: 30_000 });

  return <>
    <main className="mx-auto max-w-md px-3 pb-28 pt-3 text-white">
      <header className="mb-5">
        <p className="mt-1 text-sm text-white/55">Play our games and win rewards</p>
      </header>

      <section aria-label="Games" className="mb-4">
        <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: "#1E1E26", border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div aria-hidden="true" className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #4285f4, #5b4be7)", color: "#fff", boxShadow: "0 4px 12px rgba(66,133,244,0.22)" }}>
              <RotateCw size={23} strokeWidth={2.2} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>Lucky Spin</div>
              <div className="card-reward-amount" style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 5, color: "#22c55e" }}>Up to 0.05 USD or TON</div>
            </div>
            <button type="button" onClick={() => setSpinOpen(true)} className="angular-cut-control" style={{ background: "linear-gradient(90deg, #168cff, #2878df)", color: "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>
              Spin
            </button>
          </div>
        </article>
      </section>

      <section aria-label="Promo code" className="mt-4">
        <p className="mb-2 ml-1 text-xs text-white/60">Enter promo codes and get rewards.</p>
        <PromoCodeInput />
      </section>

      <p style={{ margin: "18px 0 0 4px", color: "rgba(255,255,255,0.72)", fontSize: 13, lineHeight: 1.4, fontWeight: 700 }}>Earn additional reward</p>
      <GameFarmingSection />
    </main>
    <SpinSheet open={spinOpen} onClose={() => setSpinOpen(false)} status={status} />
  </>;
}
