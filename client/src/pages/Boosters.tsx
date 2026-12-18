import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, Play, Check, Clock } from "lucide-react";
import Layout from "@/components/Layout";
import DepositPopup from "@/components/DepositPopup";
import { showNotification } from "@/components/AppNotification";
import { formatUserReward } from "@/lib/rewardFormat";
import { formatDogs } from "@/lib/currency";

// Boosters page (reference layout, Balance Dashboard style): state card,
// Ad Boosts / Power Packs tabs, boost cards with real progress. Progress is
// counted server-side from verified ad_watch earnings; completing the ads
// required credits the fixed DOGS bonus (PHASE3_PLAN §7.2 — no multipliers).
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "10px 12px 12px", marginBottom: 10 };
const ACTIVE_TAB: React.CSSProperties = { background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff" };

export default function Boosters() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"ads" | "packs">("ads");
  const [depositOpen, setDepositOpen] = useState(false);
  const evaluatedRef = useRef(false);

  const { data, isLoading, refetch } = useQuery<any>({
    queryKey: ["/api/boosters/status"],
    queryFn: async () => (await fetch("/api/boosters/status", { credentials: "include" })).json(),
    retry: false, staleTime: 15_000,
  });

  const evaluate = useCallback(async () => {
    try {
      const res = await fetch("/api/boosters/evaluate", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const r = await res.json().catch(() => ({}));
      if (r?.creditedBonusUsd > 0) {
        showNotification(`Booster complete: +${formatDogs(r.creditedBonusUsd)} credited`, "success");
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      }
    } catch {}
  }, [queryClient]);

  useEffect(() => {
    if (!data?.enabled || evaluatedRef.current) return;
    evaluatedRef.current = true;
    void evaluate().then(() => refetch());
  }, [data?.enabled, evaluate, refetch]);

  useEffect(() => {
    const onFocus = () => { evaluatedRef.current = false; refetch(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refetch]);

  const selectBoost = async (key: string) => {
    try {
      const res = await fetch("/api/boosters/select", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ boostKey: key }) });
      const r = await res.json().catch(() => ({}));
      if (!res.ok || !r.success) throw new Error(r?.message || "Could not select booster");
      showNotification("Booster selected — watch ads to bank it", "success");
      await refetch();
    } catch (e: any) {
      showNotification(e?.message || "Could not select booster", "error");
    }
  };

  const { data: shop } = useQuery<any>({
    queryKey: ["/api/shop/catalogue"],
    queryFn: async () => (await fetch("/api/shop/catalogue", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const buyPack = async (plan: any) => {
    try {
      const res = await fetch("/api/shop/purchase", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planKey: plan.key }) });
      const r = await res.json().catch(() => ({}));
      if (!res.ok || !r.success) throw new Error(r?.message || "Purchase failed");
      showNotification(`${plan.label} activated`, "success");
      queryClient.invalidateQueries({ queryKey: ["/api/shop/catalogue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    } catch (e: any) {
      showNotification(e?.message || "Purchase failed", "error");
    }
  };

  const enabled = !!data?.enabled;
  const boosts: any[] = data?.boosts ?? [];
  const selected = boosts.find((b: any) => b.selected) ?? null;

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <span style={labelStyle}>BOOSTERS</span>
        </header>

        {isLoading ? (
          <p style={{ color: "#9AA8B6", fontSize: 12 }}>Loading boosters…</p>
        ) : !enabled ? (
          <section className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: 20, textAlign: "center" }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 850 }}>Boosters are turned off</p>
            <p style={{ margin: "6px 0 0", color: "#9AA8B6", fontSize: 11.5, lineHeight: 1.5 }}>When enabled, watching rewarded ads banks a fixed DOGS bonus per booster.</p>
          </section>
        ) : (
          <>
            <section className="angular-page-card home-card-surface balance-dashboard-card" aria-label="Booster state" style={{ ...cardStyle, position: "relative", overflow: "hidden" }}>
              <span style={labelStyle}>CURRENT BOOSTER</span>
              {selected ? (
                <>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 6 }}>
                    <strong style={{ fontSize: 24, fontWeight: 950, letterSpacing: "-0.04em" }}>{selected.label}</strong>
                    <span style={{ fontSize: 12, color: "#9AA8B6", fontWeight: 700 }}>+{formatDogs(selected.bonusUsd)} on completion</span>
                  </div>
                  <div style={{ height: 7, borderRadius: 999, background: "rgba(0,0,0,0.25)", marginTop: 10, overflow: "hidden" }}>
                    <div style={{ width: `${Math.min(100, (selected.progress / Math.max(1, selected.adsRequired)) * 100)}%`, height: "100%", background: "#E9B64D", borderRadius: 999 }} />
                  </div>
                  <div style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 700, marginTop: 7 }}>
                    {selected.progress} / {selected.adsRequired} rewarded ads banked · progress held 24h from your last ad
                  </div>
                </>
              ) : (
                <p style={{ margin: "10px 0 2px", color: "#9AA8B6", fontSize: 12.5, fontWeight: 600, lineHeight: 1.5 }}>
                  No booster running — pick one below, then watch rewarded ads on the Home page to bank it.
                </p>
              )}
              <div style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 700, marginTop: 8 }}>
                Booster bonuses today: <strong style={{ color: "#20D987" }}>{formatDogs(data?.todayBonusUsd ?? 0)}</strong>
              </div>
            </section>

            <div className="filter-button-group" role="tablist" aria-label="Boosters sections" style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              <button type="button" role="tab" aria-selected={tab === "ads"} onClick={() => setTab("ads")} className="angular-cut-control" style={{ flex: 1, minHeight: 36, border: 0, cursor: "pointer", fontWeight: 900, fontSize: 12.5, ...(tab === "ads" ? ACTIVE_TAB : { background: "#1E2A36", color: "rgba(255,255,255,0.68)" }) }}>Ad Boosts</button>
              <button type="button" role="tab" aria-selected={tab === "packs"} onClick={() => setTab("packs")} className="angular-cut-control" style={{ flex: 1, minHeight: 36, border: 0, cursor: "pointer", fontWeight: 900, fontSize: 12.5, ...(tab === "packs" ? ACTIVE_TAB : { background: "#1E2A36", color: "rgba(255,255,255,0.68)" }) }}>Power Packs</button>
            </div>

            {tab === "ads" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {boosts.map((b: any) => {
                  const done = b.progress >= b.adsRequired;
                  return (
                    <section key={b.key} className="angular-page-card home-card-surface" aria-label={b.label} style={{ ...cardStyle, marginBottom: 0 }}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <strong style={{ fontSize: 15.5, fontWeight: 900 }}>{b.label}</strong>
                            <span className="angular-cut-control" style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 10, fontWeight: 850, color: "#E9B64D", background: "rgba(233,182,77,0.12)", padding: "2px 8px" }}><Clock size={11} />{b.durationHours}h</span>
                          </span>
                          <span style={{ display: "block", fontSize: 11.5, color: "#9AA8B6", fontWeight: 600, marginTop: 3, lineHeight: 1.45 }}>{b.description}</span>
                          <span style={{ display: "block", fontSize: 11.5, fontWeight: 800, marginTop: 6, color: "#20D987" }}>+{formatDogs(b.bonusUsd)} bonus · {b.progress}/{b.adsRequired} ads</span>
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                        {done ? (
                          <span className="angular-cut-control" style={{ flex: 1, minHeight: 40, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, background: "rgba(32,217,135,0.12)", color: "#20D987", fontSize: 13, fontWeight: 900 }}><Check size={16} /> Bonus banked</span>
                        ) : b.selected ? (
                          <button type="button" onClick={() => setLocation("/?section=ad-watch")} className="angular-cut-control" style={{ flex: 1, minHeight: 40, border: 0, background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 13, fontWeight: 900, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, cursor: "pointer" }}>
                            <Play size={16} /> Watch ads on Home
                          </button>
                        ) : (
                          <button type="button" onClick={() => void selectBoost(b.key)} className="angular-cut-control" style={{ flex: 1, minHeight: 40, border: 0, background: "#17212C", color: "#fff", fontSize: 13, fontWeight: 900, cursor: "pointer" }}>
                            Select booster
                          </button>
                        )}
                      </div>
                    </section>
                  );
                })}
                <section className="angular-page-card home-card-surface" aria-label="How boosters work" style={{ ...cardStyle, marginBottom: 0 }}>
                  <span style={labelStyle}>HOW BOOSTERS WORK</span>
                  <ul style={{ margin: "10px 0 0", paddingLeft: 18, color: "#9AA8B6", fontSize: 12, fontWeight: 600, lineHeight: 1.7 }}>
                    <li>Pick one booster at a time — switching keeps its banked progress.</li>
                    <li>Progress counts only verified rewarded ads watched on the Home page.</li>
                    <li>Partial progress is held for 24 hours from your last ad.</li>
                    <li>Completing the ads pays the fixed DOGS bonus shown on the card.</li>
                  </ul>
                </section>
              </div>
            ) : shop?.enabled ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(shop.plans ?? []).filter((p: any) => p.kind === "pack").map((plan: any) => {
                  const owned = (shop.activePlans ?? []).some((a: any) => a.planKey === plan.key);
                  return (
                    <section key={plan.key} className="angular-page-card home-card-surface" aria-label={plan.label} style={{ ...cardStyle, marginBottom: 0 }}>
                      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                        <span>
                          <span style={{ fontSize: 15, fontWeight: 900 }}>{plan.label}</span>
                          <span style={{ display: "block", fontSize: 11.5, color: "#9AA8B6", fontWeight: 700, marginTop: 2 }}>
                            {plan.durationDays} days{plan.purchaseBonusPct > 0 ? ` · +${plan.purchaseBonusPct}% bonus rate` : ""}
                          </span>
                        </span>
                        <span style={{ textAlign: "right" }}>
                          <span className="card-reward-amount" style={{ display: "block" }}>+{formatDogs(plan.effectiveRate)}/day</span>
                          <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 700 }}>{plan.priceTon} TON</span>
                        </span>
                      </div>
                      {owned ? (
                        <span className="angular-cut-control" style={{ marginTop: 10, width: "100%", minHeight: 40, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "rgba(32,217,135,0.12)", color: "#20D987", fontSize: 13, fontWeight: 900 }}>Active</span>
                      ) : (
                        <button type="button" onClick={() => void buyPack(plan)} className="angular-cut-control" style={{ marginTop: 10, width: "100%", minHeight: 40, border: 0, background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 13, fontWeight: 900, cursor: "pointer" }}>
                          Get boost · {plan.priceTon} TON
                        </button>
                      )}
                    </section>
                  );
                })}
                <section className="angular-page-card home-card-surface" aria-label="How power packs work" style={{ ...cardStyle, marginBottom: 0 }}>
                  <span style={labelStyle}>HOW POWER PACKS WORK</span>
                  <ul style={{ margin: "10px 0 0", paddingLeft: 18, color: "#9AA8B6", fontSize: 12, fontWeight: 600, lineHeight: 1.7 }}>
                    <li>Packs are bought with TON and accrue DOGS rewards daily — claim them on the Shop page.</li>
                    <li>Re-buying a pack extends its days.</li>
                    <li>Daily payouts are capped per user by the admin; purchases are not refundable.</li>
                  </ul>
                </section>
              </div>
            ) : (
              <section className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: 20, textAlign: "center" }}>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 850 }}>Power Packs are not available yet</p>
                <p style={{ margin: "6px 0 14px", color: "#9AA8B6", fontSize: 11.5, lineHeight: 1.5 }}>The Shop is currently turned off by the admin. Ad Boosts above are fully available.</p>
                <button type="button" onClick={() => setDepositOpen(true)} className="angular-cut-control" style={{ minHeight: 42, padding: "0 22px", border: 0, background: "#17212C", color: "#fff", fontSize: 13, fontWeight: 900, cursor: "pointer" }}>
                  Deposit TON
                </button>
              </section>
            )}
            <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />
          </>
        )}
      </main>
    </Layout>
  );
}
