import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, ChevronDown, Cpu, Infinity as InfinityIcon, Plus } from "lucide-react";
import Layout from "@/components/Layout";
import DepositPopup from "@/components/DepositPopup";
import { showNotification } from "@/components/AppNotification";
import { formatUserReward } from "@/lib/rewardFormat";

// Shop (reference Rigs/Membership): TON purchases, capped USD daily accrual.
// All prices/rates come from the server catalogue (admin-configured); claims
// are computed and capped server-side. No refunds — stated before purchase.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "10px 12px 12px", marginBottom: 10 };
const ACTIVE_TAB: React.CSSProperties = { background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff" };

export default function Shop() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"miners" | "membership">("miners");
  const [depositOpen, setDepositOpen] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [openInfo, setOpenInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, isLoading, refetch } = useQuery<any>({
    queryKey: ["/api/shop/catalogue"],
    queryFn: async () => (await fetch("/api/shop/catalogue", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });

  const enabled = !!data?.enabled;
  const plans: any[] = data?.plans ?? [];
  const activePlans: any[] = data?.activePlans ?? [];
  const miners = plans.filter(p => p.kind !== "membership");
  const memberships = plans.filter(p => p.kind === "membership");
  const forever = miners.find(p => p.kind === "forever") ?? null;
  const visible = tab === "miners" ? miners.filter(p => p.key !== forever?.key) : memberships;
  const totalAccrued = activePlans.reduce((s: number, p: any) => s + Number(p.accruedUsd || 0), 0);
  const totalDailyRate = activePlans.reduce((s: number, p: any) => s + Number(p.effectiveRate || 0), 0);

  const purchase = async (plan: any) => {
    if (busy) return;
    if (confirmKey !== plan.key) { setConfirmKey(plan.key); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/shop/purchase", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planKey: plan.key }) });
      const r = await res.json().catch(() => ({}));
      if (!res.ok || !r.success) throw new Error(r?.message || "Purchase failed");
      showNotification(`${plan.label} activated`, "success");
      setConfirmKey(null);
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    } catch (e: any) {
      showNotification(e?.message || "Purchase failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const claim = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/shop/claim", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const r = await res.json().catch(() => ({}));
      if (!res.ok || !r.success) throw new Error(r?.message || "Claim failed");
      showNotification(r.creditedUsd > 0 ? `+$${formatUserReward(r.creditedUsd)} plan rewards claimed` : "No plan rewards accrued yet", r.creditedUsd > 0 ? "success" : "info");
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/earnings"] });
    } catch (e: any) {
      showNotification(e?.message || "Claim failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const planCard = (plan: any) => {
    const isActive = activePlans.some((a: any) => a.planKey === plan.key) && plan.durationDays == null;
    const confirming = confirmKey === plan.key;
    return (
      <section key={plan.key} className="angular-page-card home-card-surface" aria-label={plan.label} style={cardStyle}>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <span style={{ width: 44, height: 44, borderRadius: 13, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center", flexShrink: 0 }}>
            {plan.kind === "forever" ? <InfinityIcon size={20} /> : plan.kind === "membership" ? <Cpu size={20} /> : <Cpu size={20} />}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 15, fontWeight: 900 }}>{plan.label}</span>
            <span style={{ display: "block", fontSize: 11.5, color: "#9AA8B6", fontWeight: 700, marginTop: 2 }}>
              {[plan.thsLabel, plan.durationDays == null ? "Forever" : `${plan.durationDays} Days`, plan.purchaseBonusPct > 0 ? `+${plan.purchaseBonusPct}% bonus rate` : null].filter(Boolean).join(" · ")}
            </span>
            {(plan.perks ?? []).map((perk: string) => (
              <span key={perk} style={{ display: "block", fontSize: 11, color: "#55A8E8", fontWeight: 700, marginTop: 3 }}>• {perk}</span>
            ))}
          </span>
          <button type="button" aria-label={`About ${plan.label}`} onClick={() => setOpenInfo(openInfo === plan.key ? null : plan.key)} className="angular-cut-control" style={{ width: 34, height: 34, border: 0, background: "#17212C", color: "#9AA8B6", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ChevronDown size={16} style={{ transform: openInfo === plan.key ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
          </button>
        </div>
        {openInfo === plan.key && (
          <p style={{ margin: "10px 0 0", fontSize: 11.5, color: "#9AA8B6", fontWeight: 600, lineHeight: 1.55 }}>
            Price: {plan.priceTon} TON (locked at purchase, no refunds). Accrues ${formatUserReward(plan.effectiveRate)} USD/day
            {plan.purchaseBonusPct > 0 ? ` incl. +${plan.purchaseBonusPct}% bonus rate` : ""}, claimable from this page.
            Daily claims are capped per-user (${formatUserReward(data?.perUserDailyCapUsd ?? 0.02)}) and globally by the admin.
          </p>
        )}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12 }}>
          <span>
            <span style={{ display: "block", fontSize: 9.5, letterSpacing: "0.12em", fontWeight: 850, color: "#9AA8B6" }}>EXTRA PER DAY</span>
            <span className="card-reward-amount" style={{ fontSize: 15 }}>+${formatUserReward(plan.effectiveRate)}</span>
          </span>
          <span style={{ fontSize: 17, fontWeight: 950, fontVariantNumeric: "tabular-nums" }}>{plan.priceTon} TON</span>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {isActive ? (
            <span className="angular-cut-control" style={{ flex: 1, minHeight: 42, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "rgba(32,217,135,0.12)", color: "#20D987", fontSize: 13, fontWeight: 900 }}>Active — forever</span>
          ) : confirming ? (
            <>
              <button type="button" onClick={() => setConfirmKey(null)} className="angular-cut-control" style={{ flex: 1, minHeight: 42, border: 0, background: "#1E2A36", color: "#fff", fontSize: 12.5, fontWeight: 900, cursor: "pointer" }}>Cancel</button>
              <button type="button" disabled={busy} onClick={() => void purchase(plan)} className="angular-cut-control" style={{ flex: 2, minHeight: 42, border: 0, background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 13, fontWeight: 900, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>
                Confirm · {plan.priceTon} TON (no refunds)
              </button>
            </>
          ) : (
            <button type="button" onClick={() => void purchase(plan)} className="angular-cut-control" style={{ flex: 1, minHeight: 42, border: 0, background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 13, fontWeight: 900, cursor: "pointer" }}>
              Activate plan
            </button>
          )}
        </div>
      </section>
    );
  };

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <span style={labelStyle}>SHOP</span>
          <button type="button" onClick={() => setDepositOpen(true)} className="angular-cut-control" style={{ marginLeft: "auto", minHeight: 36, padding: "0 14px", border: 0, background: "#17212C", color: "#fff", fontSize: 12, fontWeight: 900, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
            <Plus size={15} /> {formatUserReward(data?.tonBalance ?? 0)} TON
          </button>
        </header>

        {isLoading ? (
          <p style={{ color: "#9AA8B6", fontSize: 12 }}>Loading shop…</p>
        ) : !enabled ? (
          <section className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: 20, textAlign: "center" }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 850 }}>Shop is turned off</p>
            <p style={{ margin: "6px 0 14px", color: "#9AA8B6", fontSize: 11.5, lineHeight: 1.5 }}>Rigs and plans will appear here when the admin enables the shop.</p>
            <button type="button" onClick={() => setDepositOpen(true)} className="angular-cut-control" style={{ minHeight: 42, padding: "0 20px", border: 0, background: "#17212C", color: "#fff", fontSize: 13, fontWeight: 900, cursor: "pointer" }}>Deposit TON</button>
          </section>
        ) : (
          <>
            <section className="angular-page-card home-card-surface balance-dashboard-card" aria-label="Active plans" style={cardStyle}>
              <span style={labelStyle}>YOUR PLANS</span>
              {activePlans.length === 0 ? (
                <p style={{ margin: "8px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600, lineHeight: 1.5 }}>No active plan yet — activate a rig or pack below to start accruing USD rewards.</p>
              ) : (
                <>
                  <div style={{ fontSize: 21, fontWeight: 950, letterSpacing: "-0.03em", marginTop: 6 }}>
                    ${formatUserReward(totalDailyRate)}<span style={{ fontSize: 12, color: "#9AA8B6" }}> /day across {activePlans.length} plan(s)</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#9AA8B6", fontWeight: 700, marginTop: 4 }}>
                    Accrued ${formatUserReward(totalAccrued)} · claimed today ${formatUserReward(data?.claimedTodayUsd ?? 0)} / ${formatUserReward(data?.perUserDailyCapUsd ?? 0.02)} cap
                  </div>
                  <button type="button" onClick={() => void claim()} disabled={busy || totalAccrued <= 0} className="angular-cut-control" style={{ marginTop: 12, width: "100%", minHeight: 44, border: 0, background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 13.5, fontWeight: 950, cursor: busy || totalAccrued <= 0 ? "default" : "pointer", opacity: busy || totalAccrued <= 0 ? 0.55 : 1 }}>
                    {busy ? "Claiming…" : `Claim $${formatUserReward(totalAccrued)}`}
                  </button>
                </>
              )}
            </section>

            <div className="filter-button-group" role="tablist" aria-label="Shop sections" style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              <button type="button" role="tab" aria-selected={tab === "miners"} onClick={() => setTab("miners")} className="angular-cut-control" style={{ flex: 1, minHeight: 36, border: 0, cursor: "pointer", fontWeight: 900, fontSize: 12.5, ...(tab === "miners" ? ACTIVE_TAB : { background: "#1E2A36", color: "rgba(255,255,255,0.68)" }) }}>Miners</button>
              <button type="button" role="tab" aria-selected={tab === "membership"} onClick={() => setTab("membership")} className="angular-cut-control" style={{ flex: 1, minHeight: 36, border: 0, cursor: "pointer", fontWeight: 900, fontSize: 12.5, ...(tab === "membership" ? ACTIVE_TAB : { background: "#1E2A36", color: "rgba(255,255,255,0.68)" }) }}>Membership</button>
            </div>

            {tab === "miners" && forever && (
              <section className="angular-page-card home-card-surface" aria-label="Forever plan" style={{ ...cardStyle, border: "1px solid rgba(233,182,77,0.45)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <InfinityIcon size={16} color="#E9B64D" />
                  <span style={{ ...labelStyle, color: "#E9B64D" }}>FOREVER</span>
                  <span style={{ flex: 1 }} />
                  <span style={{ fontSize: 16, fontWeight: 950 }}>+${formatUserReward(forever.effectiveRate)}<span style={{ fontSize: 11, color: "#9AA8B6" }}> USD/day</span></span>
                </div>
                <div style={{ fontSize: 19, fontWeight: 950, marginTop: 8 }}>{forever.label}</div>
                <div style={{ fontSize: 11.5, color: "#9AA8B6", fontWeight: 700, marginTop: 3 }}>
                  {[forever.thsLabel, "Forever · Never expires", forever.purchaseBonusPct > 0 ? `+${forever.purchaseBonusPct}% bonus rate` : null].filter(Boolean).join(" · ")}
                </div>
                <button type="button" disabled={busy} onClick={() => void purchase(forever)} className="angular-cut-control" style={{ marginTop: 12, width: "100%", minHeight: 44, border: 0, background: "#E9B64D", color: "#17212C", fontSize: 13.5, fontWeight: 950, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>
                  {activePlans.some((a: any) => a.planKey === forever.key && a.endsAt == null) ? "Forever plan active" : confirmKey === forever.key ? `Confirm · ${forever.priceTon} TON (no refunds)` : `Activate Forever Plan · ${forever.priceTon} TON`}
                </button>
                <p style={{ margin: "9px 0 0", fontSize: 10.5, color: "#9AA8B6", fontWeight: 600 }}>One-time purchase. Daily claims remain capped per user.</p>
              </section>
            )}

            {visible.length === 0 ? (
              <section className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: 18, textAlign: "center" }}>
                <p style={{ margin: 0, color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>No plans in this section yet.</p>
              </section>
            ) : visible.map(planCard)}

            {activePlans.length > 0 && (
              <>
                <div style={{ ...labelStyle, margin: "6px 4px 8px" }}>ACTIVE BOOSTS</div>
                <section className="angular-page-card home-card-surface" aria-label="Active plans list" style={{ ...cardStyle, padding: "2px 12px" }}>
                  {activePlans.map((p: any, i: number) => (
                    <div key={p.planKey + i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 0", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none" }}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 13, fontWeight: 800 }}>{p.label}</span>
                        <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>{p.endsAt ? `${Math.max(0, Math.round(p.remainingDays ?? 0))} days left` : "Forever · never expires"}</span>
                      </span>
                      <span style={{ textAlign: "right" }}>
                        <span style={{ display: "block", fontSize: 13, fontWeight: 900, color: "#20D987" }}>${formatUserReward(p.effectiveRate)}/day</span>
                        <span style={{ fontSize: 10.5, color: "#9AA8B6", fontWeight: 700 }}>accrued ${formatUserReward(p.accruedUsd)}</span>
                      </span>
                    </div>
                  ))}
                </section>
              </>
            )}
          </>
        )}
        <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />
      </main>
    </Layout>
  );
}
