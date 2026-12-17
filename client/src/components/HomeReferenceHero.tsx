import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Eye, EyeOff, Zap, ListChecks, Wallet as WalletIcon, Trophy, ChevronRight } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";

// Reference Home header (welcome/balance/today/earned/rank hero + cloud-miner
// card + quick actions), bound to this app's real USD data:
// balance & lifetime from /api/auth/user, today's earnings summed from
// /api/earnings, rank from /api/leaderboard, per-ad reward from
// /api/app-settings. No fabricated session/hash-rate values are shown.
const GRAD = "linear-gradient(150deg, #8fe3cb 0%, #57c9b2 55%, #35ad97 100%)";

export default function HomeReferenceHero() {
  const [, setLocation] = useLocation();
  const [hidden, setHidden] = useState(false);
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: earningsData } = useQuery<any>({
    queryKey: ["/api/earnings", "hero"],
    queryFn: async () => (await fetch("/api/earnings?category=all&limit=100", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const { data: board } = useQuery<any>({ queryKey: ["/api/leaderboard"], retry: false, staleTime: 60_000 });
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], retry: false, staleTime: 60_000 });

  const balance = Math.max(0, Number(user?.gramBalance ?? 0));
  const rows: any[] = earningsData?.earnings ?? (Array.isArray(earningsData) ? earningsData : []);
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const todayEarned = rows.reduce((sum: number, e: any) => {
    const t = e.createdAt ? new Date(e.createdAt).getTime() : 0;
    return t >= startOfToday.getTime() ? sum + Math.max(0, Number(e.amount || 0)) : sum;
  }, 0);
  const adReward = Math.max(0, Number(appSettings?.adsgramRewardPerAd ?? 0));
  const name = user?.firstName || user?.username || "";

  const actions = [
    { icon: <Zap size={20} />, label: "Mine", onClick: () => setLocation("/mine") },
    { icon: <ListChecks size={20} />, label: "Tasks", onClick: () => setLocation("/mission") },
    { icon: <WalletIcon size={20} />, label: "Wallet", onClick: () => setLocation("/wallet") },
    { icon: <Trophy size={20} />, label: "Ranks", onClick: () => setLocation("/leaderboard") },
  ];

  return (
    <div style={{ marginBottom: 14 }}>
      <section style={{ borderRadius: 28, padding: 18, background: GRAD, color: "#06352a", boxShadow: "0 16px 38px rgba(47,166,143,0.35)" }}>
        {name && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(255,255,255,0.35)", borderRadius: 999, padding: "6px 13px", fontSize: 12.5, fontWeight: 900 }}>
            <span aria-hidden="true">👋</span> Welcome back, {name}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14, fontSize: 13.5, fontWeight: 800, opacity: 0.8 }}>
          Total balance
          <button type="button" aria-label={hidden ? "Show balance" : "Hide balance"} onClick={() => setHidden(v => !v)} style={{ border: "none", background: "none", color: "#06352a", cursor: "pointer", display: "inline-flex", padding: 0 }}>
            {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        <div style={{ fontSize: 44, fontWeight: 950, lineHeight: 1.08, fontVariantNumeric: "tabular-nums" }}>
          {hidden ? "$••••" : `$${formatUserReward(balance)}`}
          <span style={{ fontSize: 16, fontWeight: 900, marginLeft: 8 }}>USD</span>
        </div>
        <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid rgba(6,53,42,0.18)", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          <HeroStat label="Today" value={hidden ? "$••••" : `+$${formatUserReward(todayEarned)}`} />
          <HeroStat label="Earned" value={hidden ? "$••••" : `$${formatUserReward(user?.totalEarned ?? 0)}`} />
          <HeroStat label="Rank" value={board?.me?.rank ? `#${board.me.rank}` : "—"} />
        </div>
      </section>

      <section style={{ marginTop: 12, borderRadius: 26, padding: 18, background: "linear-gradient(150deg, rgba(127,220,196,0.16), rgba(255,255,255,0.04))", border: "1px solid rgba(127,220,196,0.35)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 950, letterSpacing: "0.1em", color: "#7fdcc4" }}>
            <span style={{ width: 30, height: 30, borderRadius: 10, background: "#22c55e", color: "#04240f", display: "grid", placeItems: "center" }}><Zap size={16} /></span>
            EARN CENTER
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 800, color: "#7fdcc4", border: "1px solid rgba(127,220,196,0.45)", borderRadius: 999, padding: "4px 11px" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: adReward > 0 ? "#34d399" : "#9ca3af" }} />
            {adReward > 0 ? "Ads ready" : "Ads paused"}
          </span>
        </div>
        <div style={{ marginTop: 12, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: "rgba(255,255,255,0.55)" }}>Per rewarded ad</div>
            <div style={{ fontSize: 30, fontWeight: 950, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>${formatUserReward(adReward)} <span style={{ fontSize: 13 }}>USD</span></div>
          </div>
          <button type="button" onClick={() => setLocation("/mine")} style={{ height: 42, padding: "0 18px", borderRadius: 999, border: "none", background: "#fff", color: "#06352a", fontWeight: 950, fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
            Open <ChevronRight size={16} />
          </button>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginTop: 12 }}>
        {actions.map(a => (
          <button key={a.label} type="button" onClick={a.onClick} style={{ borderRadius: 20, padding: "14px 4px 11px", border: "1px solid rgba(255,255,255,0.09)", background: "rgba(255,255,255,0.05)", color: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 800 }}>
            <span style={{ width: 44, height: 44, borderRadius: 14, background: GRAD, color: "#06352a", display: "grid", placeItems: "center" }}>{a.icon}</span>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 800, opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 950, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}
