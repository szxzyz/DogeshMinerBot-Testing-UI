import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, Check, Crown, Lock } from "lucide-react";
import Layout from "@/components/Layout";
import { formatDogs } from "@/lib/currency";

// VIP is an additional game section. It is not live yet, so this page is an
// honest placeholder: it shows real profile level and balance and lists
// planned perks without starting any fake transactions.

const PLANNED_PERKS = [
  "VIP badge beside your name on the leaderboard",
  "Extra daily bonus GH on top of the +0.50 GH bonus",
  "Priority worker slots in the mining factory",
  "Exclusive VIP tasks and promo codes",
];

export default function Vip() {
  const [, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: xpStatus } = useQuery<any>({ queryKey: ["/api/xp/status"], retry: false, staleTime: 60_000 });
  const balance = Math.max(0, Number(user?.gramBalance ?? 0) || 0);
  const level = xpStatus?.enabled ? Math.max(1, Number(xpStatus.level) || 1) : 1;

  return (
    <Layout>
      <main className="game-page">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="game-btn game-btn--ghost" style={{ width: 42, minHeight: 42, padding: 0, borderRadius: 14 }}>
            <ArrowLeft size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="game-kicker">VIP</div>
            <h1 className="game-h1" style={{ fontSize: 24 }}>VIP <span>Pass</span></h1>
          </div>
        </header>

        <section className="game-panel game-panel--amber" aria-label="VIP status" style={{ marginBottom: 12, textAlign: "center", padding: "18px 12px" }}>
          <span style={{ width: 58, height: 58, margin: "0 auto", borderRadius: 18, display: "grid", placeItems: "center", background: "rgba(245,165,36,0.15)", color: "#ffd166" }}>
            <Crown size={30} />
          </span>
          <div style={{ marginTop: 10, fontSize: 17, fontWeight: 950 }}>VIP is not live yet</div>
          <p className="game-sub" style={{ marginTop: 5 }}>
            Your account stays on the normal plan. Nothing is charged and no VIP purchase is active.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
            <span className="game-chip game-chip--amber">Level {level}</span>
            <span className="game-chip game-chip--green">{formatDogs(balance)}</span>
            <span className="game-chip game-chip--dim">Standard plan</span>
          </div>
        </section>

        <section className="game-panel" aria-label="Planned VIP perks">
          <div className="game-kicker">PLANNED PERKS</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 10 }}>
            {PLANNED_PERKS.map((perk, index) => (
              <div key={perk} style={{ display: "flex", alignItems: "flex-start", gap: 9 }}>
                <span style={{ width: 22, height: 22, borderRadius: 8, display: "grid", placeItems: "center", background: "rgba(148,163,184,0.12)", color: "#9fb0c2", flexShrink: 0 }}>
                  {index === 0 ? <Lock size={12} /> : <Check size={13} />}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 650, color: "#c7d4e2", lineHeight: 1.4 }}>{perk}</span>
              </div>
            ))}
          </div>
          <p className="game-sub" style={{ marginTop: 10 }}>Perks are plans only. They arrive with the VIP backend in a later phase.</p>
        </section>
      </main>
    </Layout>
  );
}
