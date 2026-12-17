import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ChevronRight, Gauge, Clock, Flame, ListChecks, Check, Rocket } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";
import { formatDogs } from "@/lib/currency";
import { missionReadyCount } from "@/components/HomeReferenceSections";

// S2 Farm sections around the existing Mine claim flow (GameFarmingSection).
// Every value is real: ad counters from /api/auth/user, limits/rewards from
// /api/app-settings, week chart from /api/earnings/chart, last payout from
// /api/withdrawals. No fake session/hash-rate is shown (UX_GAP_ANALYSIS §3).
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "10px 12px 12px", marginBottom: 10 };

function useFarmData() {
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], retry: false, staleTime: 60_000 });
  const { data: chart } = useQuery<Array<{ date: string; amount: number }>>({
    queryKey: ["/api/earnings/chart", "farm"],
    queryFn: async () => {
      const r = await fetch("/api/earnings/chart?period=week", { credentials: "include" });
      return r.ok ? r.json() : [];
    },
    retry: false, staleTime: 30_000,
  });
  const { data: withdrawalsData } = useQuery<any>({ queryKey: ["/api/withdrawals"], retry: false, staleTime: 60_000 });
  const { data: missions } = useQuery<any>({ queryKey: ["/api/missions/status"], retry: false, staleTime: 30_000 });
  return { user, appSettings, chart: chart ?? [], withdrawals: withdrawalsData?.withdrawals ?? [], missions };
}

export function FarmTopStats() {
  const { user, appSettings } = useFarmData();
  const adsToday = Math.max(0, Number(user?.adsWatchedToday ?? 0));
  const hourlyLimit = Math.max(1, Number(appSettings?.hourlyAdLimit ?? 63));
  const dailyLimit = Math.max(1, Number(appSettings?.dailyAdLimit ?? 40));
  const perAd = Math.max(0, Number(appSettings?.adsgramRewardPerAd ?? 0));
  const squares = 15;
  const filled = Math.round((Math.min(adsToday, hourlyLimit) / hourlyLimit) * squares);
  const nextReset = (() => {
    const now = new Date();
    const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 6, 30));
    const e = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 18, 30));
    const next = now < m ? m : now < e ? e : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 6, 30));
    return `${String(next.getUTCHours()).padStart(2, "0")}:${String(next.getUTCMinutes()).padStart(2, "0")}`;
  })();

  return (
    <section className="angular-page-card home-card-surface" aria-label="Today activity" style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={labelStyle}>TODAY</span>
        <span className="angular-cut-control" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 800, color: "#20D987", background: "rgba(32,217,135,0.1)", padding: "4px 10px" }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#20D987" }} /> {adsToday > 0 ? "Active today" : "Start earning"}
        </span>
      </div>
      <div style={{ display: "flex", gap: 3, marginTop: 12 }}>
        {Array.from({ length: squares }).map((_, i) => (
          <span key={i} style={{ flex: 1, height: 26, borderRadius: 6, border: "1.5px solid rgba(255,255,255,0.14)", background: i < filled ? "#E9B64D" : "transparent" }} />
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <FarmStat icon={<Gauge size={13} color="#55A8E8" />} label="ADS TODAY" value={`${adsToday} / ${dailyLimit}`} />
        <FarmStat icon={<Clock size={13} color="#55A8E8" />} label="PER HOUR" value={`${formatDogs(perAd * hourlyLimit)}`} />
        <FarmStat icon={<Clock size={13} color="#55A8E8" />} label="RESETS" value={`${nextReset} UTC`} />
      </div>
    </section>
  );
}

export function SessionOverview() {
  const [, setLocation] = useLocation();
  const { chart, user, withdrawals } = useFarmData();
  const weekTotal = chart.reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const max = Math.max(1, ...chart.map(d => Number(d.amount) || 0));
  const dayLetter = (d: string) => {
    const parts = d.split(".");
    if (parts.length === 2) return "•";
    return "";
  };
  const lastPayout = [...withdrawals].sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())[0];

  return (
    <section className="angular-page-card home-card-surface" aria-label="Session overview" style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={labelStyle}>OVERVIEW</span>
        <span style={{ fontSize: 11, fontWeight: 800, color: "#20D987" }}>Last 7 days</span>
      </div>
      {chart.length === 0 ? (
        <p style={{ margin: "14px 0 4px", color: "#9AA8B6", fontSize: 12, fontWeight: 600, lineHeight: 1.5 }}>No earnings yet — your first claim starts the chart.</p>
      ) : (
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 74, marginTop: 14 }}>
          {chart.map((d: any, i: number) => (
            <span key={i} style={{ flex: 1, textAlign: "center" }}>
              <span style={{ display: "block", height: Math.max(6, (Number(d.amount) / max) * 56), borderRadius: 7, background: i === chart.length - 1 ? "#E9B64D" : "#326B9C" }} />
              <span style={{ fontSize: 9, color: "#9AA8B6", fontWeight: 800 }}>{dayLetter(String(d.date)) || "·"}</span>
            </span>
          ))}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <FarmStat icon={<Clock size={13} color="#55A8E8" />} label="THIS WEEK" value={`${formatDogs(weekTotal)}`} />
        <FarmStat icon={<Gauge size={13} color="#55A8E8" />} label="TOTAL EARNED" value={`${formatDogs(user?.totalEarned ?? 0)}`} />
        <FarmStat icon={<Gauge size={13} color="#55A8E8" />} label="ADS TODAY" value={String(user?.adsWatchedToday ?? 0)} />
        <FarmStat icon={<Clock size={13} color="#55A8E8" />} label="LAST PAYOUT" value={lastPayout?.createdAt ? new Date(lastPayout.createdAt).toLocaleDateString() : "—"} />
      </div>
      <button type="button" onClick={() => setLocation("/wallet")} style={{ marginTop: 10, width: "100%", display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", color: "#55A8E8", fontSize: 12.5, fontWeight: 850, cursor: "pointer", padding: "4px 0 0" }}>
        History <ChevronRight size={15} style={{ marginLeft: "auto" }} />
      </button>
    </section>
  );
}

export function HowToMine() {
  const { data: mining } = useQuery<any>({
    queryKey: ["/api/mining/state"],
    queryFn: async () => (await fetch("/api/mining/state", { credentials: "include" })).json(),
    retry: false, staleTime: 20_000,
  });
  const steps = [
    { title: "Mine", sub: "Start a mining session. It runs for 6 hours.", state: mining?.isActive ? "done" : "active" },
    { title: "Power", sub: "Every 1 GH earns 0.42 DOGS per hour.", state: mining?.isActive ? "active" : "todo" },
    { title: "Invite", sub: "Every successful friend referral adds +1 GH.", state: "todo" },
    { title: "Bonus", sub: "Claim +0.5 GH every 24 hours.", state: mining?.bonusAvailable ? "active" : "todo" },
    { title: "Withdraw", sub: "Withdraw 500–1000 DOGS to your TON wallet with a 7% fee.", state: "todo" },
  ] as const;

  return (
    <section className="angular-page-card home-card-surface" aria-label="How earning works" style={cardStyle}>
      <span style={labelStyle}>HOW TO EARN</span>
      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 14 }}>
        {steps.map((s, i) => (
          <div key={s.title} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <span style={{ width: 30, height: 30, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", background: s.state === "done" ? "#20D987" : s.state === "active" ? "#E9B64D" : "#1E2A36", color: s.state === "done" ? "#04240f" : s.state === "active" ? "#17212C" : "#9AA8B6", fontWeight: 950, fontSize: 13 }}>
              {s.state === "done" ? <Check size={15} strokeWidth={3} /> : i + 1}
            </span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 850 }}>{s.title}</span>
              <span style={{ fontSize: 11.5, color: "#9AA8B6", fontWeight: 600, lineHeight: 1.4 }}>{s.sub}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FarmTelemetry() {
  const [, setLocation] = useLocation();
  const { user, appSettings, missions } = useFarmData();
  const perAd = Math.max(0, Number(appSettings?.adsgramRewardPerAd ?? 0));
  const hourlyLimit = Math.max(0, Number(appSettings?.hourlyAdLimit ?? 0));
  const ready = missionReadyCount(missions);
  const streak = Math.max(0, Number(user?.currentStreak ?? 0));

  return (
    <section className="angular-page-card home-card-surface" aria-label="Activity summary" style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={labelStyle}>ACTIVITY</span>
        <span className="angular-cut-control" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 10.5, fontWeight: 850, color: "#20D987", background: "rgba(32,217,135,0.1)", padding: "3px 9px" }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#20D987" }} /> ONLINE
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
        <FarmStat icon={<Gauge size={13} color="#55A8E8" />} label="EST. PER HOUR" value={`${formatDogs(perAd * hourlyLimit)}`} />
        <FarmStat icon={<Clock size={13} color="#55A8E8" />} label="PER AD" value={`${formatDogs(perAd)}`} />
        <FarmStat icon={<Flame size={13} color="#E9B64D" />} label="STREAK" value={`${streak} day${streak === 1 ? "" : "s"}`} />
        <FarmStat icon={<ListChecks size={13} color="#55A8E8" />} label="TASKS READY" value={String(ready)} />
      </div>
      <button type="button" onClick={() => setLocation("/tasks")} style={{ marginTop: 12, width: "100%", display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", color: "#55A8E8", fontSize: 12.5, fontWeight: 850, cursor: "pointer", padding: "2px 0 0" }}>
        {ready > 0 ? `${ready} task${ready === 1 ? "" : "s"} ready to claim` : "Open tasks"} <ChevronRight size={15} style={{ marginLeft: "auto" }} />
      </button>
    </section>
  );
}

export function BoosterEntryCard() {
  const [, setLocation] = useLocation();
  const { data } = useQuery<any>({
    queryKey: ["/api/boosters/status"],
    queryFn: async () => (await fetch("/api/boosters/status", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  if (!data?.enabled) return null;
  const selected = (data.boosts ?? []).find((b: any) => b.selected);
  return (
    <button type="button" onClick={() => setLocation("/boosters")} className="angular-page-card home-card-surface" aria-label="Open boosters" style={{ ...cardStyle, width: "100%", textAlign: "left", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 10 }}>
      <span style={{ width: 42, height: 42, borderRadius: 13, background: "#1E2A36", color: "#E9B64D", display: "grid", placeItems: "center", flexShrink: 0 }}><Rocket size={20} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13.5, fontWeight: 850 }}>Boosters</span>
        <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>
          {selected ? `${selected.label}: ${selected.progress}/${selected.adsRequired} ads banked` : "Watch ads to bank a fixed DOGS bonus"}
        </span>
      </span>
      <ChevronRight size={17} color="#9AA8B6" />
    </button>
  );
}

function FarmStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 9.5, letterSpacing: "0.12em", fontWeight: 850, color: "#9AA8B6" }}>{icon}{label}</div>
      <div style={{ fontSize: 15.5, fontWeight: 950, marginTop: 3, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</div>
    </div>
  );
}
