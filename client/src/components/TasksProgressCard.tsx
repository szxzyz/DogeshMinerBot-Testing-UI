import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Clock, Dices, LogIn, Play, ListChecks, ChevronRight } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";
import { formatDogs } from "@/lib/currency";

// S3 Tasks header (reference layout): progress + reset countdown + quick rows
// over the existing Mission data. Counts come from /api/missions/status
// (completed vs claimed per mission key); amounts shown only where a real
// admin setting exists (per-ad reward). Rows link/scroll to the real flows —
// spin/news rows are omitted until their slices ship (no dead buttons).
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "10px 12px 12px" };
const KEYS = ["shareStory", "dailyCheckin", "officialChannelCheckin", "checkForUpdates", "shareReferral", "inviteFriend", "checkAnnouncement", "adsgramCheckin", "ads10", "ads30", "ads50", "referralBio"];

function useResetCountdown(): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const d = new Date(now);
  const candidates = [6.5, 18.5].map(h => {
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), Math.floor(h), h % 1 === 0.5 ? 30 : 0));
    return t.getTime();
  });
  const next = candidates.find(t => t > now) ?? candidates[0] + 24 * 3600 * 1000;
  const mins = Math.max(0, Math.floor((next - now) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function TasksProgressCard() {
  const [, setLocation] = useLocation();
  const countdown = useResetCountdown();
  const { data: missions } = useQuery<any>({ queryKey: ["/api/missions/status"], retry: false, staleTime: 30_000 });
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], retry: false, staleTime: 60_000 });

  const states = KEYS.map(k => missions?.[k]).filter(Boolean);
  const total = states.length;
  const done = states.filter((m: any) => m.claimed).length;
  const ready = states.filter((m: any) => m.completed && !m.claimed).length;
  const { data: spinStatus } = useQuery<any>({
    queryKey: ["/api/bonus/spin/status"],
    queryFn: async () => (await fetch("/api/bonus/spin/status", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const perAd = Math.max(0, Number(appSettings?.adsgramRewardPerAd ?? 0));
  const checkinDone = !!missions?.dailyCheckin?.claimed;
  const checkinReady = !!missions?.dailyCheckin?.completed && !missions?.dailyCheckin?.claimed;

  const scrollToQuests = () => {
    document.getElementById("daily-quests")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const rows = [
    {
      icon: <LogIn size={18} />,
      title: "Daily login",
      sub: checkinDone ? "Claimed today" : checkinReady ? "Ready to claim below" : "Claim in Daily quests below",
      amount: null as string | null,
      cta: checkinDone ? "Done" : "Open",
      disabled: checkinDone,
      onClick: scrollToQuests,
    },
    {
      icon: <Play size={18} />,
      title: "Watch rewarded ad",
      sub: "Watch one full ad on the Home page",
      amount: perAd > 0 ? `${formatDogs(perAd)}` : null,
      cta: "Watch ad",
      disabled: false,
      onClick: () => setLocation("/?section=ad-watch"),
    },
    ...(spinStatus?.enabled ? [{
      icon: <Dices size={18} />,
      title: "Spin Wheel Once",
      sub: `${Math.max(0, Number(spinStatus.spinsLeft ?? 0))} spin(s) ready today`,
      amount: null as string | null,
      cta: "Spin",
      disabled: false,
      onClick: () => setLocation("/spin"),
    }] : []),
    {
      icon: <ListChecks size={18} />,
      title: "Daily quests",
      sub: total > 0 ? `${ready} ready to claim` : "Tasks, check-ins and bonuses",
      amount: null,
      cta: "Open",
      disabled: false,
      onClick: scrollToQuests,
    },
  ];

  return (
    <div style={{ marginBottom: 14 }}>
      <section className="angular-page-card home-card-surface" aria-label="Daily progress" style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div>
            <div style={{ fontSize: 19, fontWeight: 950, letterSpacing: "-0.03em" }}>
              {total > 0 ? `${done + ready} of ${total} tasks complete` : "Daily tasks"}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "#9AA8B6", fontWeight: 700, marginTop: 3 }}>
              <Clock size={12} /> Resets in {countdown}
            </div>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            {states.slice(0, 8).map((m: any, i: number) => (
              <span key={i} style={{ width: 16, height: 16, borderRadius: 5, background: m.claimed ? "#20D987" : m.completed ? "#E9B64D" : "rgba(255,255,255,0.1)" }} />
            ))}
          </div>
        </div>
        <div style={{ height: 7, borderRadius: 999, background: "rgba(0,0,0,0.25)", marginTop: 10, overflow: "hidden" }}>
          <div style={{ width: total > 0 ? `${((done + ready) / total) * 100}%` : "0%", height: "100%", background: "#E9B64D", borderRadius: 999 }} />
        </div>
      </section>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
        {rows.map(r => (
          <section key={r.title} className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: "10px 12px", display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 40, height: 40, borderRadius: 13, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center", flexShrink: 0 }}>{r.icon}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 850 }}>{r.title}</span>
              <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>{r.sub}</span>
            </span>
            {r.amount && <span className="card-reward-amount" style={{ whiteSpace: "nowrap" }}>{r.amount}</span>}
            <button type="button" onClick={r.onClick} disabled={r.disabled} className="angular-cut-control" style={{ minHeight: 36, padding: "0 14px", border: 0, background: r.disabled ? "#1E2A36" : "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 12, fontWeight: 900, cursor: r.disabled ? "default" : "pointer", opacity: r.disabled ? 0.7 : 1, flexShrink: 0 }}>
              {r.cta}
            </button>
          </section>
        ))}
      </div>
      <p style={{ margin: "10px 4px 0", fontSize: 11, color: "#9AA8B6", fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
        Spin and news tasks appear here when those features launch. <ChevronRight size={12} />
      </p>
    </div>
  );
}
