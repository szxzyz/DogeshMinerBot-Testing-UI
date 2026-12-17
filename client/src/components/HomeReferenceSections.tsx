import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ChevronRight, Copy, Dices, Flame, ListChecks, Rocket, Share2, Trophy, Users, Zap, HandCoins, Repeat } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import { formatUserReward } from "@/lib/rewardFormat";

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
  const { data: board } = useQuery<any>({ queryKey: ["/api/leaderboard"], retry: false, staleTime: 60_000 });
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], retry: false, staleTime: 60_000 });
  const { data: earningsData } = useQuery<any>({
    queryKey: ["/api/earnings", "home-s1"],
    queryFn: async () => (await fetch("/api/earnings?category=all&limit=20", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const { data: friendEarnings } = useQuery<any>({
    queryKey: ["/api/earnings", "home-friends"],
    queryFn: async () => (await fetch("/api/earnings?category=friends&limit=100", { credentials: "include" })).json(),
    retry: false, staleTime: 60_000,
  });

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

  const recent: any[] = earningsData?.earnings ?? (Array.isArray(earningsData) ? earningsData : []);
  const friendRows: any[] = friendEarnings?.earnings ?? (Array.isArray(friendEarnings) ? friendEarnings : []);
  const friendEarned = friendRows.reduce((s: number, e: any) => s + Math.max(0, Number(e.amount || 0)), 0);
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const friendToday = friendRows.reduce((s: number, e: any) => {
    const t = e.createdAt ? new Date(e.createdAt).getTime() : 0;
    return t >= startOfToday.getTime() ? s + Math.max(0, Number(e.amount || 0)) : s;
  }, 0);

  const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];
  const todayIdx = new Date().getDay();
  const streakPills = Array.from({ length: 7 }, (_, i) => {
    const dayIdx = (todayIdx - 6 + i + 7) % 7;
    const filled = streak > 0 && i >= 7 - Math.min(7, streak);
    return { label: dayLabels[dayIdx], filled, isToday: i === 6 };
  });

  const copyCode = async () => {
    if (!user?.referralCode) return;
    try { await navigator.clipboard.writeText(String(user.referralCode)); showNotification("Referral code copied", "success"); } catch { showNotification("Could not copy code", "error"); }
  };
  const shareCode = async () => {
    const text = `Join me and earn USD rewards. My code: ${user?.referralCode || ""}`;
    try {
      if ((navigator as any).share) { await (navigator as any).share({ text }); return; }
      throw new Error("no-share");
    } catch {
      copyCode();
    }
  };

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
          <div style={{ fontSize: 22, fontWeight: 950, letterSpacing: "-0.04em", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>${formatUserReward(perAd * hourlyLimit)}<span style={{ fontSize: 12, color: "#9AA8B6" }}> /hr max</span></div>
          <div style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600, marginTop: 8 }}>${formatUserReward(perAd)} per rewarded ad</div>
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
            <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>{Math.max(0, Number(spinStatus.spinsLeft ?? 0))} spin(s) ready · win up to ${formatUserReward(spinStatus.jackpotMax ?? 0)}</span>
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
            <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>Watch ads to bank a fixed USD bonus</span>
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

      {/* Invite & earn */}
      <section className="angular-page-card home-card-surface" aria-label="Invite and earn" style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ ...labelStyle, display: "inline-flex", alignItems: "center", gap: 6 }}><Users size={14} color="#55A8E8" /> INVITE &amp; EARN</span>
          <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 700 }}>Your code</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 20, fontWeight: 950, letterSpacing: "0.06em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user?.referralCode || "—"}</span>
          <button type="button" onClick={copyCode} className="angular-cut-control" style={{ minHeight: 36, padding: "0 12px", border: 0, background: "#17212C", color: "#fff", fontSize: 12, fontWeight: 900, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}><Copy size={14} /> Copy</button>
          <button type="button" onClick={shareCode} className="angular-cut-control" style={{ minHeight: 36, padding: "0 12px", border: 0, background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 12, fontWeight: 900, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}><Share2 size={14} /> Share</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)", textAlign: "left" }}>
          <MiniStat label="INVITES" value={String(user?.friendsInvited ?? 0)} />
          <MiniStat label="EARNED" value={`$${formatUserReward(friendEarned)}`} />
          <MiniStat label="TODAY" value={`$${formatUserReward(friendToday)}`} />
        </div>
      </section>

      {/* Leaderboard preview */}
      {board?.top?.length > 0 && (
        <section className="angular-page-card home-card-surface" aria-label="Leaderboard preview" style={cardStyle}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ ...labelStyle, display: "inline-flex", alignItems: "center", gap: 6 }}><Trophy size={14} color="#E9B64D" /> LEADERBOARD</span>
            <button type="button" onClick={() => setLocation("/leaderboard")} style={{ border: "none", background: "none", color: "#55A8E8", fontSize: 11.5, fontWeight: 850, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 2 }}>See all <ChevronRight size={13} /></button>
          </div>
          <div style={{ marginTop: 8 }}>
            {(board.top as any[]).slice(0, 3).map((u: any, i: number) => (
              <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none" }}>
                <span style={{ width: 20, fontWeight: 950, color: i === 0 ? "#E9B64D" : "#9AA8B6" }}>{i + 1}</span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 750, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{u.name}{u.isMe ? " (You)" : ""}</span>
                <span style={{ fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>${formatUserReward(u.totalEarned)}</span>
              </div>
            ))}
          </div>
          {board.me && (
            <div style={{ marginTop: 8, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 800 }}>
              <span style={{ color: "#E9B64D" }}>#{board.me.rank} YOU</span>
              <span style={{ color: "#9AA8B6", fontWeight: 700 }}>{board.me.toPass != null && board.me.rank > 1 ? `+$${formatUserReward(board.me.toPass)} to pass #${board.me.rank - 1}` : "Top earner"}</span>
            </div>
          )}
        </section>
      )}

      {/* Recent activity preview */}
      <section className="angular-page-card home-card-surface" aria-label="Recent activity" style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={labelStyle}>RECENT ACTIVITY</span>
          <button type="button" onClick={() => setLocation("/wallet")} style={{ border: "none", background: "none", color: "#55A8E8", fontSize: 11.5, fontWeight: 850, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 2 }}>View all <ChevronRight size={13} /></button>
        </div>
        {recent.length === 0 ? (
          <p style={{ margin: "10px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>No transactions yet — rewards you earn will appear here.</p>
        ) : recent.slice(0, 5).map((e: any) => (
          <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{String(e.source || "Earning").replace(/_/g, " ")}</span>
            <span style={{ fontSize: 11, color: "#9AA8B6" }}>{e.createdAt ? new Date(e.createdAt).toLocaleDateString() : ""}</span>
            <span className="card-reward-amount">+${formatUserReward(e.amount ?? 0)}</span>
          </div>
        ))}
      </section>

      {/* Reward loop (settings-derived) */}
      <section className="angular-page-card home-card-surface" aria-label="How rewards work" style={cardStyle}>
        <span style={labelStyle}>HOW REWARDS WORK</span>
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto 1fr", gap: 6, alignItems: "center", marginTop: 12, textAlign: "center" }}>
          <LoopStep icon={<Zap size={18} />} title="Watch ad" sub={`$${formatUserReward(perAd)}`} />
          <ChevronRight size={16} color="#9AA8B6" />
          <LoopStep icon={<HandCoins size={18} />} title="Claim" sub="Instant credit" />
          <ChevronRight size={16} color="#9AA8B6" />
          <LoopStep icon={<Repeat size={18} />} title="Repeat" sub={`Up to ${adsLimit}/day`} />
        </div>
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", justifyContent: "space-between", fontSize: 11.5, fontWeight: 700, color: "#9AA8B6" }}>
          <span>Daily earning potential</span>
          <span style={{ color: "#20D987", fontWeight: 900 }}>up to ${formatUserReward(perAd * adsLimit)}</span>
        </div>
      </section>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 9.5, letterSpacing: "0.12em", fontWeight: 850, color: "#9AA8B6" }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 900, marginTop: 2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</div>
    </div>
  );
}

function LoopStep({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) {
  return (
    <div>
      <span style={{ width: 42, height: 42, margin: "0 auto", borderRadius: 13, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center" }}>{icon}</span>
      <div style={{ fontSize: 12.5, fontWeight: 850, marginTop: 6 }}>{title}</div>
      <div style={{ fontSize: 10.5, color: "#9AA8B6", fontWeight: 700 }}>{sub}</div>
    </div>
  );
}
