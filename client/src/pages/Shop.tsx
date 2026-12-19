import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, ArrowRight, Fan, Flame, HardHat, Package, Wrench, Zap } from "lucide-react";
import Layout from "@/components/Layout";
import { formatDogs } from "@/lib/currency";
import { formatUsdValue } from "../../../shared/marketValuation";

// Shop: game-style hub for workers, equipment and boosts. Real entry points
// (worker roster, Power Packs, Ad Boosts) link to the existing working pages.
// Equipment and worker upgrades are honest UI placeholders for Phase 2: no
// fake purchases and no fake balances.

const PLACEHOLDER_EQUIPMENT = [
  { name: "Cooling Fan Mk I", desc: "Keeps rigs cool so workers stay on shift.", icon: <Fan size={20} />, cost: "Phase 2" },
  { name: "Power Bus", desc: "Stabilises power to every mining rig.", icon: <Zap size={20} />, cost: "Phase 2" },
  { name: "Exhaust Stack", desc: "Clears smoke from the factory floor.", icon: <Flame size={20} />, cost: "Phase 2" },
  { name: "Rig Frame", desc: "Adds a new rig slot on the factory floor.", icon: <Wrench size={20} />, cost: "Phase 2" },
];

const labelStyle: React.CSSProperties = { fontSize: 10.5, letterSpacing: "0.18em", fontWeight: 850, color: "#f5a524" };

export default function Shop() {
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<"workers" | "equipment" | "boosts">("workers");
  const { data: shop, isLoading: shopLoading } = useQuery<any>({
    queryKey: ["/api/shop/catalogue"],
    queryFn: async () => (await fetch("/api/shop/catalogue", { credentials: "include" })).json(),
    retry: false,
    staleTime: 30_000,
  });
  const { data: boosters } = useQuery<any>({
    queryKey: ["/api/boosters/status"],
    queryFn: async () => (await fetch("/api/boosters/status", { credentials: "include" })).json(),
    retry: false,
    staleTime: 30_000,
  });
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: mining } = useQuery<any>({ queryKey: ["/api/mining/state"], retry: false, staleTime: 15_000 });

  const plans: any[] = Array.isArray(shop?.plans) ? shop.plans.filter((p: any) => p.kind === "pack") : [];
  const activePlans: any[] = Array.isArray(shop?.activePlans) ? shop.activePlans : [];
  const boosts: any[] = Array.isArray(boosters?.boosts) ? boosters.boosts : [];
  const selectedBoost = boosts.find((b: any) => b.selected) ?? null;
  const balance = Math.max(0, Number(user?.gramBalance ?? 0) || 0);
  const power = Math.max(0, Number(mining?.powerGh ?? 0) || 0);

  return (
    <Layout>
      <main className="game-page">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="game-btn game-btn--ghost" style={{ width: 42, minHeight: 42, padding: 0, borderRadius: 14 }}>
            <ArrowLeft size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={labelStyle}>SHOP</div>
            <div style={{ fontSize: 13, fontWeight: 850, color: "#eef4fa", marginTop: 1 }}>{formatDogs(balance)} · {power.toFixed(2)} GH</div>
          </div>
        </header>

        <div className="game-panel game-panel--amber" style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <span style={{ width: 48, height: 48, borderRadius: 14, display: "grid", placeItems: "center", background: "rgba(245,165,36,0.14)", color: "#ffd166", flexShrink: 0 }}>
            <Package size={24} />
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="game-kicker">MINING SHOP</div>
            <div style={{ fontSize: 13, fontWeight: 750, color: "#c7d4e2", marginTop: 3, lineHeight: 1.4 }}>
              Recruit workers, check equipment and pick mining boosts. Purchases stay on the existing DOGS and TON flows.
            </div>
          </div>
        </div>

        <div className="game-tabs" role="tablist" aria-label="Shop sections" style={{ marginBottom: 12 }}>
          <button type="button" role="tab" aria-selected={tab === "workers"} onClick={() => setTab("workers")} className="game-tab">Workers</button>
          <button type="button" role="tab" aria-selected={tab === "equipment"} onClick={() => setTab("equipment")} className="game-tab">Equipment</button>
          <button type="button" role="tab" aria-selected={tab === "boosts"} onClick={() => setTab("boosts")} className="game-tab">Boosts</button>
        </div>

        {tab === "workers" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button type="button" onClick={() => setLocation("/recruit")} className="game-panel game-panel--cyan" style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left", color: "#eef4fa", cursor: "pointer", width: "100%" }}>
              <span style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "rgba(56,214,255,0.12)", color: "#7fe3ff", flexShrink: 0 }}><HardHat size={22} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 900 }}>Worker roster</span>
                <span style={{ display: "block", fontSize: 11.5, fontWeight: 650, color: "#8ea0b3", marginTop: 2 }}>View crew, hashrate and production</span>
              </span>
              <ArrowRight size={17} color="#7fe3ff" />
            </button>
            <button type="button" onClick={() => setLocation("/affiliates")} className="game-panel" style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left", color: "#eef4fa", cursor: "pointer", width: "100%" }}>
              <span style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "rgba(32,217,135,0.12)", color: "#20d987", flexShrink: 0 }}><HardHat size={22} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 900 }}>Recruit a friend</span>
                <span style={{ display: "block", fontSize: 11.5, fontWeight: 650, color: "#8ea0b3", marginTop: 2 }}>Each active friend adds +1 GH to your mining power</span>
              </span>
              <span className="game-chip game-chip--green">Open</span>
            </button>
            <div className="game-panel" style={{ textAlign: "center", padding: "16px 12px" }}>
              <p style={{ margin: 0, fontSize: 13.5, fontWeight: 900 }}>Direct worker hiring opens in Phase 2</p>
              <p className="game-sub" style={{ marginTop: 4 }}>Worker upgrades and new recruits will use real backend balances once the worker system ships.</p>
            </div>
          </div>
        )}

        {tab === "equipment" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {activePlans.length > 0 && (
              <div className="game-panel game-panel--cyan">
                <div className="game-kicker" style={{ color: "#7fe3ff" }}>YOUR ACTIVE RIGS</div>
                {activePlans.map((plan: any) => (
                  <div key={plan.planKey} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 8 }}>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 13.5, fontWeight: 900 }}>{plan.label}</span>
                      <span style={{ display: "block", fontSize: 11, color: "#8ea0b3", fontWeight: 650 }}>{plan.remainingDays != null ? `${plan.remainingDays} days left` : "Active"}</span>
                    </span>
                    <span className="card-reward-amount">+{formatDogs(plan.effectiveRate)}/day</span>
                  </div>
                ))}
              </div>
            )}
            {PLACEHOLDER_EQUIPMENT.map((item) => (
              <section key={item.name} className="game-worker" aria-label={item.name}>
                <span className="game-worker__avatar" style={{ color: "#ffd166" }}>{item.icon}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="game-worker__name" style={{ display: "block" }}>{item.name}</span>
                  <span className="game-worker__role" style={{ display: "block" }}>{item.desc}</span>
                </span>
                <button type="button" className="game-worker__action" disabled aria-label={`${item.name} — ${item.cost}`}>{item.cost}</button>
              </section>
            ))}
            {shopLoading && <p className="game-sub" style={{ textAlign: "center" }}>Loading shop…</p>}
            {!shopLoading && !shop?.enabled && (
              <p className="game-sub" style={{ textAlign: "center" }}>Power Packs are turned off by the admin right now.</p>
            )}
          </div>
        )}

        {tab === "boosts" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="game-panel game-panel--cyan">
              <div className="game-kicker" style={{ color: "#7fe3ff" }}>AD BOOSTS</div>
              {boosters?.enabled ? (
                <>
                  <div style={{ marginTop: 6, fontSize: 15, fontWeight: 950 }}>
                    {selectedBoost ? `${selectedBoost.label} · ${selectedBoost.progress}/${selectedBoost.adsRequired} ads` : "No booster selected"}
                  </div>
                  <div className="game-sub">{selectedBoost ? `+${formatDogs(selectedBoost.bonusUsd)} on completion` : "Pick a booster and watch rewarded ads to bank a fixed DOGS bonus."}</div>
                  <button type="button" onClick={() => setLocation("/boosters")} className="game-btn" style={{ width: "100%", marginTop: 10 }}>Open Boosters</button>
                </>
              ) : (
                <>
                  <div style={{ marginTop: 6, fontSize: 13.5, fontWeight: 850 }}>Boosters are turned off</div>
                  <div className="game-sub">The admin can enable Ad Boosts at any time.</div>
                </>
              )}
            </div>

            <div className="game-panel game-panel--amber">
              <div className="game-kicker">POWER PACKS</div>
              {shop?.enabled && plans.length > 0 ? (
                <>
                  {plans.map((plan: any) => {
                    const owned = activePlans.some((a: any) => a.planKey === plan.key);
                    return (
                      <div key={plan.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 9 }}>
                        <span style={{ minWidth: 0 }}>
                          <span style={{ display: "block", fontSize: 13.5, fontWeight: 900 }}>{plan.label}</span>
                          <span style={{ display: "block", fontSize: 11, color: "#8ea0b3", fontWeight: 650 }}>
                            {plan.durationDays} days · {plan.priceTon} TON{owned ? " · Active" : ""}
                          </span>
                        </span>
                        <span style={{ textAlign: "right" }}>
                          <span className="card-reward-amount" style={{ display: "block" }}>+{formatDogs(plan.effectiveRate)}/day</span>
                          {Number(plan.priceTon) > 0 && <span style={{ fontSize: 10, color: "#8ea0b3", fontWeight: 700 }}>{formatUsdValue(Number(plan.priceTon)) ?? ""}</span>}
                        </span>
                      </div>
                    );
                  })}
                  <button type="button" onClick={() => setLocation("/boosters")} className="game-btn game-btn--ghost" style={{ width: "100%", marginTop: 12 }}>Manage packs in Boosters</button>
                </>
              ) : (
                <>
                  <div style={{ marginTop: 6, fontSize: 13.5, fontWeight: 850 }}>Power Packs are not available</div>
                  <div className="game-sub">The Shop is turned off right now. Ad Boosts still work.</div>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </Layout>
  );
}
