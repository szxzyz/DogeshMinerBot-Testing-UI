import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, ChevronRight, Copy, Dices, Flame, Trophy, Wallet as WalletIcon, ListChecks, Users } from "lucide-react";
import Layout from "@/components/Layout";
import { formatUserReward } from "@/lib/rewardFormat";

// Reference Account features (profile header, Level/Streak/Balance stats,
// grouped rows, preference toggles) in the app's Balance Dashboard design
// language (angular-page-card / angular-cut-control, #17212C surfaces).
// Only real data/endpoints are used: stats from /api/auth/user, navigation
// to existing pages, and two locally-persisted preferences. XP, achievements,
// app lock and account deletion have no backend here and are not faked.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)" };
const iconChip: React.CSSProperties = { width: 38, height: 38, borderRadius: 12, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center", flexShrink: 0 };

export default function Account() {
  const [, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem("pref_reduce_motion") === "1");
  const [haptics, setHaptics] = useState(() => localStorage.getItem("pref_haptics") !== "0");
  const [copied, setCopied] = useState(false);

  useEffect(() => { localStorage.setItem("pref_reduce_motion", reduceMotion ? "1" : "0"); }, [reduceMotion]);
  useEffect(() => { localStorage.setItem("pref_haptics", haptics ? "1" : "0"); }, [haptics]);

  const name = user?.firstName || user?.username || "User";
  const telegramUser = typeof window !== "undefined" ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user : null;
  const photo = telegramUser?.photo_url || user?.profileImageUrl || null;
  const copyCode = async () => {
    if (!user?.referralCode) return;
    try { await navigator.clipboard.writeText(String(user.referralCode)); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch {}
  };

  const rows: Array<{ icon: React.ReactNode; title: string; sub: string; onClick: () => void }> = [
    { icon: <Users size={18} />, title: "Referrals", sub: "Invite friends and earn more", onClick: () => setLocation("/affiliates") },
    { icon: <ListChecks size={18} />, title: "Tasks", sub: "Challenges and rewards", onClick: () => setLocation("/mission") },
    { icon: <Trophy size={18} />, title: "Leaderboard", sub: "See where you rank", onClick: () => setLocation("/leaderboard") },
    { icon: <WalletIcon size={18} />, title: "Wallet & payouts", sub: "Balance, activity and withdrawals", onClick: () => setLocation("/wallet") },
    { icon: <Dices size={18} />, title: "Bonus Spin Wheel", sub: "Free daily spins for USD rewards", onClick: () => setLocation("/spin") },
  ];

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <span style={labelStyle}>ACCOUNT</span>
        </header>

        <section className="angular-page-card home-card-surface" aria-label="Profile summary" style={{ ...cardStyle, padding: "14px 12px", textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
            {photo ? (
              <img src={photo} alt="" style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", border: "2px solid rgba(255,255,255,0.18)" }} />
            ) : (
              <span style={{ width: 72, height: 72, borderRadius: "50%", background: "#17212C", border: "2px solid rgba(255,255,255,0.18)", color: "#fff", display: "grid", placeItems: "center", fontSize: 28, fontWeight: 950 }}>
                {(name || "U").trim().charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div style={{ fontSize: 19, fontWeight: 950, letterSpacing: "-0.03em" }}>{name}</div>
          <button type="button" onClick={copyCode} className="angular-cut-control" style={{ marginTop: 10, display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 12px", border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>
            Referral code: {user?.referralCode || "—"} <Copy size={13} color="#9AA8B6" /> {copied ? "Copied" : ""}
          </button>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
            <Stat label="LEVEL" value={String(user?.level ?? 1)} />
            <Stat label="STREAK" value={`${user?.currentStreak ?? 0}d`} icon={<Flame size={14} color="#E9B64D" />} />
            <Stat label="BALANCE" value={`$${formatUserReward(user?.gramBalance ?? 0)}`} />
          </div>
        </section>

        <div style={{ ...labelStyle, margin: "16px 4px 8px" }}>ACCOUNT</div>
        <section className="angular-page-card home-card-surface" aria-label="Account links" style={{ ...cardStyle, padding: "2px 12px" }}>
          {rows.map((r, i) => (
            <button key={r.title} type="button" onClick={r.onClick} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none", color: "#fff", cursor: "pointer", textAlign: "left" }}>
              <span style={iconChip}>{r.icon}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>{r.title}</span>
                <span style={{ fontSize: 11, color: "#9AA8B6" }}>{r.sub}</span>
              </span>
              <ChevronRight size={17} color="#9AA8B6" />
            </button>
          ))}
        </section>

        <div style={{ ...labelStyle, margin: "16px 4px 8px" }}>PREFERENCES</div>
        <section className="angular-page-card home-card-surface" aria-label="Preferences" style={{ ...cardStyle, padding: "2px 12px" }}>
          <ToggleRow title="Reduce motion" sub={reduceMotion ? "Animations reduced on this device" : "Full animations"} on={reduceMotion} onToggle={() => setReduceMotion(v => !v)} />
          <ToggleRow title="Haptics" sub={haptics ? "Vibration feedback on" : "Vibration feedback off"} on={haptics} onToggle={() => setHaptics(v => !v)} last />
        </section>
        <p style={{ textAlign: "center", color: "#9AA8B6", fontSize: 11, fontWeight: 600, marginTop: 14 }}>Earnings currency: USD · TON is for deposits only</p>
      </main>
    </Layout>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 16, fontWeight: 950, display: "flex", alignItems: "center", justifyContent: "center", gap: 4, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{icon}{value}</div>
      <div style={{ fontSize: 10, letterSpacing: "0.14em", color: "#9AA8B6", fontWeight: 850, marginTop: 2 }}>{label}</div>
    </div>
  );
}

function ToggleRow({ title, sub, on, onToggle, last }: { title: string; sub: string; on: boolean; onToggle: () => void; last?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 0", borderTop: last ? "1px solid rgba(255,255,255,0.07)" : undefined }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>{title}</span>
        <span style={{ fontSize: 11, color: "#9AA8B6" }}>{sub}</span>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={title} onClick={onToggle} className="angular-cut-control" style={{ width: 50, height: 29, border: "none", cursor: "pointer", padding: 3, background: on ? "linear-gradient(90deg, #25527C, #326B9C)" : "#1E2A36", display: "flex", justifyContent: on ? "flex-end" : "flex-start", transition: "background .2s", flexShrink: 0 }}>
        <span style={{ width: 23, height: 23, borderRadius: "50%", background: "#fff" }} />
      </button>
    </div>
  );
}
