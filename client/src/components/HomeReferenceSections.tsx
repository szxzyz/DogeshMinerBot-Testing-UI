import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ChevronRight, Dices, Flame, ListChecks, Rocket } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";
import { formatDogs } from "@/lib/currency";

// S1 Home completion sections (UX_GAP_ANALYSIS §2): today-ads/earning-rate,
// streak, tasks summary, invite & earn, leaderboard preview, recent activity
// and the settings-derived reward loop. All values come from existing APIs
// (/api/auth/user, /api/missions/status, /api/leaderboard, /api/earnings,
// /api/app-settings) and are rendered in Balance Dashboard style.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "10px 12px 12px", marginBottom: 10 };

function missionCounts(data: any): { total: number; done: number; ready: number } {
  if (!data || typeof data !== "object") return { total: 0, done: 0, ready: 0 };
  const keys = ["shareStory", "dailyCheckin", "officialChannelCheckin", "checkForUpdates", "shareReferral", "inviteFriend", "checkAnnouncement", "adsgramCheckin", "ads10", "ads30", "ads50", "referralBio"];
  let done = 0, ready = 0, total = 0;
  for (const k of keys) {
    const m = data[k];
    if (!m) continue;
    total += 1;
    if (m.claimed) done += 1;
    else if (m.completed) ready += 1;
  }
  return { total, done, ready };
}

export function missionReadyCount(data: any): number {
  return missionCounts(data).ready;
}

export default function HomeReferenceSections() {
  const [, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: missions } = useQuery<any>({ queryKey: ["/api/missions/status"], retry: false, staleTime: 30_000 });
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], retry: false, staleTime: 60_000 });

  const { data: spinStatus } = useQuery<any>({
    queryKey: ["/api/bonus/spin/status"],
    queryFn: async () => (await fetch("/api/bonus/spin/status", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const { data: boostersStatus } = useQuery<any>({
    queryKey: ["/api/boosters/status"],
    queryFn: async () => (await fetch("/api/boosters/status", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const { data: xpStatus } = useQuery<any>({
    queryKey: ["/api/xp/status"],
    queryFn: async () => (await fetch("/api/xp/status", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const counts = missionCounts(missions);
  const streak = Math.max(0, Number(user?.currentStreak ?? 0));
  const adsToday = Math.max(0, Number(user?.adsWatchedToday ?? 0));
  const adsLimit = Math.max(1, Number(appSettings?.adsgramAdLimit ?? appSettings?.dailyAdLimit ?? 40));
  const hourlyLimit = Math.max(0, Number(appSettings?.hourlyAdLimit ?? 0));
  const perAd = Math.max(0, Number(appSettings?.adsgramRewardPerAd ?? 0));
  const afloat = Math.min(100, adsLimit > 0 ? (adsToday / adsLimit) * 100 : 0);

  const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];
  const todayIdx = new Date().getDay();
  const streakPills = Array.from({ length: 7 }, (_, i) => {
    const dayIdx = (todayIdx - 6 + i + 7) % 7;
    const filled = streak > 0 && i >= 7 - Math.min(7, streak);
    return { label: dayLabels[dayIdx], filled, isToday: i === 6 };
  });

  return (
    <div>
      {/* Today ads + earning rate (settings-derived) */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
        <section className="angular-page-card home-card-surface" aria-label="Today ads" style={{ ...cardStyle, marginBottom: 0 }}>
          <span style={labelStyle}>TODAY</span>
          <div style={{ fontSize: 22, fontWeight: 950, letterSpacing: "-0.04em", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{adsToday}<span style={{ fontSize: 12, color: "#9AA8B6" }}> / {adsLimit} ads</span></div>
          <div style={{ height: 7, borderRadius: 999, background: "rgba(0,0,0,0.25)", marginTop: 8, overflow: "hidden" }}>
            <div style={{ width: `${afloat}%`, height: "100%", background: "#E9B64D", borderRadius: 999 }} />
          </div>
        </section>
        <section className="angular-page-card home-card-surface" aria-label="Earning rate" style={{ ...cardStyle, marginBottom: 0 }}>
          <span style={labelStyle}>EARNING RATE</span>
          <div style={{ fontSize: 22, fontWeight: 950, letterSpacing: "-0.04em", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{formatDogs(perAd * hourlyLimit)}<span style={{ fontSize: 12, color: "#9AA8B6" }}> /hr max</span></div>
          <div style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600, marginTop: 8 }}>{formatDogs(perAd)} per rewarded ad</div>
        </section>
      </div>

      {/* Streak + tasks summary */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
        <section className="angular-page-card home-card-surface" aria-label="Streak" style={{ ...cardStyle, marginBottom: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={labelStyle}>STREAK</span>
            {streak > 0 && <span className="angular-cut-control" style={{ fontSize: 10, fontWeight: 850, color: "#20D987", background: "rgba(32,217,135,0.1)", padding: "3px 8px" }}>Alive</span>}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}>
            <Flame size={18} color="#E9B64D" />
            <strong style={{ fontSize: 24, fontWeight: 950, letterSpacing: "-0.04em" }}>{streak}</strong>
            <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 700 }}>day{streak === 1 ? "" : "s"}</span>
          </div>
          <div style={{ display: "flex", gap: 4, marginTop: 9 }}>
            {streakPills.map((p, i) => (
              <span key={i} style={{ flex: 1, textAlign: "center" }}>
                <span style={{ display: "block", height: 22, borderRadius: 7, background: p.filled ? (p.isToday ? "#E9B64D" : "#326B9C") : "rgba(255,255,255,0.09)" }} />
                <span style={{ fontSize: 9, color: p.filled ? "#fff" : "#9AA8B6", fontWeight: 800 }}>{p.label}</span>
              </span>
            ))}
          </div>
        </section>

        <button type="button" onClick={() => setLocation("/tasks")} className="angular-page-card home-card-surface" aria-label="Open tasks" style={{ ...cardStyle, marginBottom: 0, textAlign: "left", color: "#fff", cursor: "pointer", display: "block", width: "100%" }}>
          <span style={{ ...labelStyle, display: "flex", alignItems: "center", gap: 6 }}><ListChecks size={14} color="#55A8E8" /> TASKS</span>
          <div style={{ fontSize: 22, fontWeight: 950, letterSpacing: "-0.04em", marginTop: 4 }}>
            {counts.total > 0 ? `${counts.total - counts.done - counts.ready} left` : "—"}
          </div>
          <div style={{ fontSize: 11, color: counts.ready > 0 ? "#20D987" : "#9AA8B6", fontWeight: 700, marginTop: 8 }}>
            {counts.total === 0 ? "Syncing tasks…" : counts.ready > 0 ? `${counts.ready} ready to claim` : "Come back after reset"}
          </div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 11, fontWeight: 850, color: "#55A8E8", marginTop: 6 }}>Open <ChevronRight size={13} /></span>
        </button>
      </div>

      {/* Bonus spins (only when the wheel is enabled in admin settings) */}
      {spinStatus?.enabled && (
        <button type="button" onClick={() => setLocation("/spin")} className="angular-page-card home-card-surface" aria-label="Open bonus wheel" style={{ ...cardStyle, width: "100%", textAlign: "left", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 42, height: 42, borderRadius: 13, background: "#1E2A36", color: "#E9B64D", display: "grid", placeItems: "center", flexShrink: 0 }}><Dices size={20} /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13.5, fontWeight: 850 }}>Bonus Wheel</span>
            <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>{Math.max(0, Number(spinStatus.spinsLeft ?? 0))} spin(s) ready · win up to {formatDogs(spinStatus.jackpotMax ?? 0)}</span>
          </span>
          <ChevronRight size={17} color="#9AA8B6" />
        </button>
      )}

      {/* Boosters entry (only when enabled in admin settings) */}
      {boostersStatus?.enabled && (
        <button type="button" onClick={() => setLocation("/boosters")} className="angular-page-card home-card-surface" aria-label="Open boosters" style={{ ...cardStyle, width: "100%", textAlign: "left", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 42, height: 42, borderRadius: 13, background: "#1E2A36", color: "#E9B64D", display: "grid", placeItems: "center", flexShrink: 0 }}><Rocket size={20} /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13.5, fontWeight: 850 }}>Boosters</span>
            <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>Watch ads to bank a fixed DOGS bonus</span>
          </span>
          <ChevronRight size={17} color="#9AA8B6" />
        </button>
      )}

      {/* Level / XP preview (when enabled) */}
      {xpStatus?.enabled && (
        <button type="button" onClick={() => setLocation("/account")} className="angular-page-card home-card-surface" aria-label="Open level progress" style={{ ...cardStyle, width: "100%", textAlign: "left", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 52, height: 52, borderRadius: "50%", background: "#1E2A36", border: "2px solid #E9B64D", color: "#E9B64D", display: "grid", placeItems: "center", fontSize: 20, fontWeight: 950, flexShrink: 0 }}>{xpStatus.level}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13, fontWeight: 850 }}>{xpStatus.xp} XP{xpStatus.nextLevelAt != null ? ` · ${Math.max(0, xpStatus.nextLevelAt - xpStatus.xp)} to Level ${xpStatus.level + 1}` : " · Max level"}</span>
            <span style={{ display: "block", height: 6, borderRadius: 999, background: "rgba(0,0,0,0.25)", marginTop: 7, overflow: "hidden" }}>
              <span style={{ display: "block", height: "100%", width: xpStatus.xpForNext ? `${Math.min(100, (xpStatus.xpIntoLevel / xpStatus.xpForNext) * 100)}%` : "100%", background: "#E9B64D", borderRadius: 999 }} />
            </span>
          </span>
          <ChevronRight size={17} color="#9AA8B6" />
        </button>
      )}

    </div>
  );
}
