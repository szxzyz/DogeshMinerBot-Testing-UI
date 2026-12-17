import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Eye, EyeOff, Zap, ListChecks, Wallet as WalletIcon, Trophy, ChevronRight, Users, Newspaper } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";

// Reference Home header features (welcome/balance/today/earned/rank hero +
// earn-center card + quick actions), rendered in the app's own Balance
// Dashboard design language (angular-page-card / angular-cut-control,
// #17212C surfaces) and bound to real USD data: balance & lifetime from
// /api/auth/user, today's earnings summed from /api/earnings, rank from
// /api/leaderboard, per-ad reward from /api/app-settings.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { position: "relative", overflow: "hidden", padding: "10px 12px 12px", boxShadow: "0 8px 22px rgba(0,0,0,0.25)" };
const iconChip: React.CSSProperties = { width: 44, height: 44, borderRadius: 14, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center", flexShrink: 0 };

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
    { icon: <Users size={20} />, label: "Invite", onClick: () => setLocation("/affiliates") },
    { icon: <Newspaper size={20} />, label: "News", onClick: () => setLocation("/news") },
  ];

  return (
    <div style={{ marginBottom: 10 }}>
      <section className="angular-page-card home-card-surface balance-dashboard-card" aria-label="Balance summary" style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}>
          <span style={labelStyle}>BALANCE</span>
          {name && (
            <span className="angular-cut-control" style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 8px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "#FFFFFF", fontSize: 11, fontWeight: 750, maxWidth: 190, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              Welcome back, {name}
            </span>
          )}
          <button type="button" aria-label={hidden ? "Show balance" : "Hide balance"} onClick={() => setHidden(v => !v)} style={{ marginLeft: "auto", border: "none", background: "none", color: "#9AA8B6", cursor: "pointer", display: "inline-flex", padding: 2 }}>
            {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        <div style={{ fontSize: "clamp(34px, 10vw, 44px)", lineHeight: 1, fontWeight: 950, letterSpacing: "-0.065em", fontVariantNumeric: "tabular-nums", marginBottom: 10 }}>
          {hidden ? "$••••" : `$${formatUserReward(balance)}`} <span style={{ fontSize: 15, letterSpacing: 0, color: "#9AA8B6" }}>USD</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <HeroStat label="TODAY" value={hidden ? "$••••" : `+$${formatUserReward(todayEarned)}`} />
          <HeroStat label="EARNED" value={hidden ? "$••••" : `$${formatUserReward(user?.totalEarned ?? 0)}`} />
          <HeroStat label="RANK" value={board?.me?.rank ? `#${board.me.rank}` : "—"} />
        </div>
      </section>

      <section className="angular-page-card home-card-surface" aria-label="Earn center" style={{ ...cardStyle, marginTop: 10 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={labelStyle}>EARN CENTER</span>
          <span className="angular-cut-control" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 800, color: "#fff", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", padding: "4px 9px" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: adReward > 0 ? "#20D987" : "#9AA8B6" }} />
            {adReward > 0 ? "Ads ready" : "Ads paused"}
          </span>
        </div>
        <div style={{ marginTop: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#9AA8B6", lineHeight: 1.3 }}>Per rewarded ad · Mine page</div>
            <div style={{ fontSize: 24, fontWeight: 950, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }}>${formatUserReward(adReward)} <span style={{ fontSize: 12, color: "#9AA8B6" }}>USD</span></div>
          </div>
          <button type="button" onClick={() => setLocation("/mine")} className="angular-cut-control" style={{ minHeight: 42, padding: "0 16px", border: 0, background: "#17212C", color: "#fff", fontSize: 13, fontWeight: 900, display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer", flexShrink: 0 }}>
            Open <ChevronRight size={16} />
          </button>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 10 }}>
        {actions.map(a => (
          <button key={a.label} type="button" onClick={a.onClick} className="angular-page-card home-card-surface" style={{ padding: "12px 4px 10px", color: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 750, boxShadow: "0 8px 22px rgba(0,0,0,0.25)" }}>
            <span style={iconChip}>{a.icon}</span>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 10, letterSpacing: "0.14em", fontWeight: 850, color: "#9AA8B6" }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 900, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>{value}</div>
    </div>
  );
}
