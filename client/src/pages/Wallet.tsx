import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, ArrowUpRight, Plus, ReceiptText } from "lucide-react";
import Layout from "@/components/Layout";
import DepositPopup from "@/components/DepositPopup";
import GameWithdrawPopup from "@/components/GameWithdrawPopup";
import { formatUserReward } from "@/lib/rewardFormat";

// Adapted from the reference Wallet screens (balance card, Withdraw/Deposit
// actions, Activity/Rewards/Payouts tabs) using this app's real USD APIs:
// balance from /api/auth/user, rewards from /api/earnings, payouts from
// /api/withdrawals. TON is only for deposits/task fees (DepositPopup).
const GRAD = "linear-gradient(145deg, #7fdcc4 0%, #4cc3ae 55%, #2fa68f 100%)";

export default function Wallet() {
  const [hidden, setHidden] = useState(false);
  const [tab, setTab] = useState<"activity" | "payouts">("activity");
  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: earningsData } = useQuery<any>({ queryKey: ["/api/earnings", "wallet"], queryFn: async () => (await fetch("/api/earnings?category=all&limit=30", { credentials: "include" })).json(), retry: false, staleTime: 30_000 });
  const { data: withdrawalsData } = useQuery<any>({ queryKey: ["/api/withdrawals"], retry: false, staleTime: 30_000 });

  const balance = Math.max(0, Number(user?.gramBalance ?? 0));
  const earnings: any[] = earningsData?.earnings ?? (Array.isArray(earningsData) ? earningsData : []);
  const withdrawals: any[] = withdrawalsData?.withdrawals ?? [];

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-3 pb-28 text-white" style={{ background: "radial-gradient(120% 55% at 50% 0%, #123b31 0%, #05110e 62%)" }}>
        <h1 style={{ margin: "4px 2px 14px", fontSize: 24, fontWeight: 950 }}>Wallet</h1>

        <section style={{ borderRadius: 26, padding: 20, background: GRAD, color: "#06352a", boxShadow: "0 16px 38px rgba(47,166,143,0.35)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <span style={{ fontSize: 13, fontWeight: 800, opacity: 0.75 }}>Total balance</span>
            <button type="button" aria-label={hidden ? "Show balance" : "Hide balance"} onClick={() => setHidden(v => !v)} style={{ width: 36, height: 36, borderRadius: "50%", border: "none", background: "rgba(255,255,255,0.45)", color: "#06352a", display: "grid", placeItems: "center", cursor: "pointer" }}>
              {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          <div style={{ fontSize: 42, fontWeight: 950, lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>
            {hidden ? "$••••" : `$${formatUserReward(balance)}`}
            <span style={{ fontSize: 16, fontWeight: 900, marginLeft: 8 }}>USD</span>
          </div>
          <div style={{ marginTop: 6, fontSize: 12, fontWeight: 800, opacity: 0.75 }}>
            Lifetime earned: {hidden ? "$••••" : `$${formatUserReward(user?.totalEarned ?? 0)}`}
          </div>
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 14 }}>
          <button type="button" onClick={() => setWithdrawOpen(true)} style={{ height: 50, borderRadius: 16, border: "none", background: "#22c55e", color: "#04240f", fontWeight: 900, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, cursor: "pointer" }}>
            <ArrowUpRight size={18} /> Withdraw
          </button>
          <button type="button" onClick={() => setDepositOpen(true)} style={{ height: 50, borderRadius: 16, border: "1px solid rgba(127,220,196,0.55)", background: "rgba(127,220,196,0.12)", color: "#7fdcc4", fontWeight: 900, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, cursor: "pointer" }}>
            <Plus size={18} /> Deposit TON
          </button>
        </div>

        <div role="tablist" aria-label="Wallet history" style={{ display: "flex", gap: 6, marginTop: 18, background: "rgba(255,255,255,0.05)", borderRadius: 16, padding: 5 }}>
          {(["activity", "payouts"] as const).map(t => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} style={{ flex: 1, height: 40, borderRadius: 12, border: "none", cursor: "pointer", fontWeight: 900, fontSize: 13, background: tab === t ? GRAD : "transparent", color: tab === t ? "#06352a" : "rgba(255,255,255,0.65)" }}>
              {t === "activity" ? "Activity" : "Payouts"}
            </button>
          ))}
        </div>

        <section style={{ marginTop: 12, borderRadius: 22, padding: "6px 16px", background: "rgba(255,255,255,0.045)", border: "1px solid rgba(255,255,255,0.09)" }}>
          {tab === "activity" ? (
            earnings.length === 0 ? (
              <EmptyState title="No transactions yet" text="Rewards you earn from ads and tasks will appear here." />
            ) : earnings.map((e: any) => (
              <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
                <span style={{ width: 38, height: 38, borderRadius: 12, background: "rgba(127,220,196,0.14)", color: "#7fdcc4", display: "grid", placeItems: "center", flexShrink: 0 }}><ReceiptText size={18} /></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{String(e.source || "Earning").replace(/_/g, " ")}</span>
                  <span style={{ fontSize: 11, color: "rgba(255,255,255,0.45)" }}>{e.createdAt ? new Date(e.createdAt).toLocaleString() : ""}</span>
                </span>
                <span style={{ color: "#7fdcc4", fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>+${formatUserReward(e.amount ?? 0)}</span>
              </div>
            ))
          ) : withdrawals.length === 0 ? (
            <EmptyState title="No payouts yet" text="Withdrawals you request will appear here once you start." />
          ) : withdrawals.map((w: any) => (
            <div key={w.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
              <span style={{ width: 38, height: 38, borderRadius: 12, background: "rgba(127,220,196,0.14)", color: "#7fdcc4", display: "grid", placeItems: "center", flexShrink: 0 }}><ArrowUpRight size={18} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13, fontWeight: 800 }}>Withdrawal · {String(w.status || "pending")}</span>
                <span style={{ fontSize: 11, color: "rgba(255,255,255,0.45)" }}>{w.createdAt ? new Date(w.createdAt).toLocaleString() : ""}</span>
              </span>
              <span style={{ color: "#fff", fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>${formatUserReward(w.usdValue ?? w.amount ?? 0)}</span>
            </div>
          ))}
        </section>

        <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />
        <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balance} />
      </main>
    </Layout>
  );
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div style={{ padding: "30px 10px", textAlign: "center" }}>
      <span style={{ width: 52, height: 52, margin: "0 auto 12px", borderRadius: 16, background: GRAD, color: "#06352a", display: "grid", placeItems: "center" }}><ReceiptText size={24} /></span>
      <p style={{ margin: 0, fontWeight: 800, fontSize: 14 }}>{title}</p>
      <p style={{ margin: "6px 0 0", color: "rgba(255,255,255,0.5)", fontSize: 12, lineHeight: 1.5 }}>{text}</p>
    </div>
  );
}
