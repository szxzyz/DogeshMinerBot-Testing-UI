import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, ArrowUpRight, Plus, ReceiptText, WalletCards, History, Zap, Activity } from "lucide-react";
import { LiveMarketCard } from "@/components/MarketSections";
import Layout from "@/components/Layout";
import DepositPopup from "@/components/DepositPopup";
import GameWithdrawPopup from "@/components/GameWithdrawPopup";
import { formatUserReward } from "@/lib/rewardFormat";

// Reference Wallet features (balance card, withdraw/deposit actions,
// Activity/Payouts tabs) in the app's Balance Dashboard design language
// (angular-page-card / angular-cut-control, #17212C surfaces, blue gradient
// active tab like EarningsPeriodCard), using real USD APIs: balance from
// /api/auth/user, rewards from /api/earnings, payouts from /api/withdrawals.
// TON is only for deposits/task fees (DepositPopup).
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)" };
const iconChip: React.CSSProperties = { width: 38, height: 38, borderRadius: 12, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center", flexShrink: 0 };
const activeTab: React.CSSProperties = { background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff" };

export default function Wallet() {
  const [hidden, setHidden] = useState(false);
  const [tab, setTab] = useState<"activity" | "payouts">("activity");
  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: earningsData } = useQuery<any>({ queryKey: ["/api/earnings", "wallet"], queryFn: async () => (await fetch("/api/earnings?category=all&limit=30", { credentials: "include" })).json(), retry: false, staleTime: 30_000 });
  const { data: withdrawalsData } = useQuery<any>({ queryKey: ["/api/withdrawals"], retry: false, staleTime: 30_000 });
  const { data: chart } = useQuery<Array<{ date: string; amount: number }>>({
    queryKey: ["/api/earnings/chart", "wallet-week"],
    queryFn: async () => {
      const r = await fetch("/api/earnings/chart?period=week", { credentials: "include" });
      return r.ok ? r.json() : [];
    },
    retry: false, staleTime: 30_000,
  });

  const balance = Math.max(0, Number(user?.gramBalance ?? 0));
  const earnings: any[] = earningsData?.earnings ?? (Array.isArray(earningsData) ? earningsData : []);
  const withdrawals: any[] = withdrawalsData?.withdrawals ?? [];
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const todayEarned = earnings.reduce((s: number, e: any) => {
    const t = e.createdAt ? new Date(e.createdAt).getTime() : 0;
    return t >= startOfToday.getTime() ? s + Math.max(0, Number(e.amount || 0)) : s;
  }, 0);
  const weekTotal = (chart ?? []).reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const weekMax = Math.max(1, ...(chart ?? []).map(d => Number(d.amount) || 0));
  const savedAddress = String(user?.payoutWalletAddress || user?.usdtWalletAddress || "");
  const goHistory = () => {
    setTab("activity");
    document.getElementById("wallet-history")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <div style={{ marginBottom: 10 }}>
          <span style={labelStyle}>WALLET</span>
        </div>

        <section className="angular-page-card home-card-surface balance-dashboard-card" aria-label="Wallet balance" style={{ ...cardStyle, position: "relative", overflow: "hidden", padding: "10px 12px 12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}>
            <span style={labelStyle}>BALANCE</span>
            <button type="button" aria-label={hidden ? "Show balance" : "Hide balance"} onClick={() => setHidden(v => !v)} className="angular-cut-control" style={{ marginLeft: "auto", width: 32, height: 32, border: 0, background: "rgba(255,255,255,0.08)", color: "#9AA8B6", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
              {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <div style={{ fontSize: "clamp(34px, 10vw, 44px)", lineHeight: 1, fontWeight: 950, letterSpacing: "-0.065em", fontVariantNumeric: "tabular-nums", marginBottom: 6 }}>
            {hidden ? "$••••" : `$${formatUserReward(balance)}`} <span style={{ fontSize: 15, letterSpacing: 0, color: "#9AA8B6" }}>USD</span>
          </div>
          <div style={{ color: "#9AA8B6", fontSize: 11, lineHeight: 1.3, fontWeight: 600 }}>
            Lifetime earned <strong style={{ color: "#fff" }}>{hidden ? "$••••" : `$${formatUserReward(user?.totalEarned ?? 0)}`}</strong>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
            <button type="button" onClick={() => setWithdrawOpen(true)} className="angular-cut-control" style={{ minHeight: 42, border: 0, background: "#17212C", color: "#fff", fontSize: 13, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, cursor: "pointer" }}>
              <ArrowUpRight size={17} /> Withdraw
            </button>
            <button type="button" onClick={() => setDepositOpen(true)} className="angular-cut-control" style={{ minHeight: 42, border: 0, background: "#17212C", color: "#fff", fontSize: 13, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, cursor: "pointer" }}>
              <Plus size={17} /> Deposit TON
            </button>
          </div>
        </section>

        {/* Reference action tiles: Withdraw / Address / History (+ Deposit) */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8, marginTop: 10 }}>
          <WalletTile icon={<ArrowUpRight size={19} />} label="Withdraw" sub="Payout" onClick={() => setWithdrawOpen(true)} />
          <WalletTile icon={<WalletCards size={19} />} label="Address" sub={savedAddress ? `${savedAddress.slice(0, 6)}…${savedAddress.slice(-4)}` : "Not saved"} onClick={() => setWithdrawOpen(true)} />
          <WalletTile icon={<Activity size={19} />} label="Market" sub="KAS/USD" onClick={() => document.getElementById("wallet-market")?.scrollIntoView({ behavior: "smooth", block: "start" })} />
          <WalletTile icon={<History size={19} />} label="History" sub="Activity" onClick={goHistory} />
          <WalletTile icon={<Plus size={19} />} label="Deposit" sub="TON" onClick={() => setDepositOpen(true)} />
        </div>

        {/* Today's earnings row (real, from /api/earnings) */}
        <section className="angular-page-card home-card-surface" aria-label="Today earnings" style={{ ...cardStyle, marginTop: 10, display: "flex", alignItems: "center", gap: 10 }}>
          <span style={iconChip}><Zap size={18} /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13, fontWeight: 850 }}>Today's earnings</span>
            <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>{Math.max(0, Number(user?.adsWatchedToday ?? 0))} rewarded ads today</span>
          </span>
          <span className="card-reward-amount">+${formatUserReward(todayEarned)}</span>
        </section>

        <div className="filter-button-group" role="tablist" aria-label="Wallet history" style={{ display: "flex", gap: 6, marginTop: 10 }}>
          {(["activity", "payouts"] as const).map(t => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className="angular-cut-control" style={{ flex: 1, minHeight: 34, border: 0, cursor: "pointer", fontWeight: 800, fontSize: 12, ...(tab === t ? activeTab : { background: "#1E2A36", color: "rgba(255,255,255,0.68)" }) }}>
              {t === "activity" ? "Activity" : "Payouts"}
            </button>
          ))}
        </div>

        <section id="wallet-history" className="angular-page-card home-card-surface" aria-label={tab === "activity" ? "Earning activity" : "Payout history"} style={{ ...cardStyle, marginTop: 10, padding: "2px 12px", scrollMarginTop: 12 }}>
          {tab === "activity" ? (
            earnings.length === 0 ? (
              <EmptyState title="No transactions yet" text="Rewards you earn from ads and tasks will appear here." />
            ) : earnings.map((e: any) => (
              <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 0", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
                <span style={iconChip}><ReceiptText size={18} /></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13, fontWeight: 750, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{String(e.source || "Earning").replace(/_/g, " ")}</span>
                  <span style={{ fontSize: 11, color: "#9AA8B6" }}>{e.createdAt ? new Date(e.createdAt).toLocaleString() : ""}</span>
                </span>
                <span className="card-reward-amount">+${formatUserReward(e.amount ?? 0)}</span>
              </div>
            ))
          ) : withdrawals.length === 0 ? (
            <EmptyState title="No payouts yet" text="Withdrawals you request will appear here once you start." />
          ) : withdrawals.map((w: any) => (
            <div key={w.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 0", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
              <span style={iconChip}><ArrowUpRight size={18} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13, fontWeight: 750 }}>Withdrawal · {String(w.status || "pending")}</span>
                <span style={{ fontSize: 11, color: "#9AA8B6" }}>{w.createdAt ? new Date(w.createdAt).toLocaleString() : ""}</span>
              </span>
              <span style={{ fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>${formatUserReward(w.usdValue ?? w.amount ?? 0)}</span>
            </div>
          ))}
        </section>

        {/* Earned this week (real chart data) */}
        <section className="angular-page-card home-card-surface" aria-label="Earned this week" style={{ ...cardStyle, marginTop: 10 }}>
          <span style={labelStyle}>EARNED THIS WEEK</span>
          <div style={{ fontSize: 22, fontWeight: 950, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>+${formatUserReward(weekTotal)} <span style={{ fontSize: 12, color: "#9AA8B6" }}>USD</span></div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 58, marginTop: 12 }}>
            {(chart ?? []).map((d: any, i: number) => (
              <span key={i} style={{ flex: 1, height: Math.max(6, (Number(d.amount) / weekMax) * 46), borderRadius: 7, background: i === (chart?.length ?? 0) - 1 ? "#E9B64D" : "#326B9C" }} />
            ))}
            {(chart ?? []).length === 0 && <span style={{ fontSize: 11.5, color: "#9AA8B6", fontWeight: 600 }}>No earnings in the last 7 days yet.</span>}
          </div>
        </section>

        <div id="wallet-market" style={{ marginTop: 10, scrollMarginTop: 12 }}>
          <LiveMarketCard />
        </div>

        <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />
        <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balance} />
      </main>
    </Layout>
  );
}

function WalletTile({ icon, label, sub, onClick }: { icon: React.ReactNode; label: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="angular-page-card home-card-surface" style={{ padding: "12px 4px 10px", color: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, boxShadow: "0 8px 22px rgba(0,0,0,0.25)" }}>
      <span style={{ width: 40, height: 40, borderRadius: 13, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center" }}>{icon}</span>
      <span style={{ fontSize: 12, fontWeight: 850 }}>{label}</span>
      <span style={{ fontSize: 9.5, color: "#9AA8B6", fontWeight: 700, maxWidth: "100%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</span>
    </button>
  );
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div style={{ padding: "24px 8px", textAlign: "center" }}>
      <span style={{ width: 46, height: 46, margin: "0 auto 10px", borderRadius: 14, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center" }}><ReceiptText size={21} /></span>
      <p style={{ margin: 0, fontWeight: 850, fontSize: 13.5 }}>{title}</p>
      <p style={{ margin: "5px 0 0", color: "#9AA8B6", fontSize: 11, lineHeight: 1.4 }}>{text}</p>
    </div>
  );
}
