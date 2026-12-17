import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, ChevronRight, Copy, Flame, Trophy, Wallet as WalletIcon, ListChecks, Users } from "lucide-react";
import Layout from "@/components/Layout";
import { formatUserReward } from "@/lib/rewardFormat";

// Adapted from the reference Account screens (banner/name/ID chip,
// Level/Streak/Balance stats, grouped rows). Only real data/endpoints are
// used: profile stats from /api/auth/user, navigation to existing pages, and
// two locally-persisted preferences. XP, achievements, app lock and account
// deletion have no backend here and are intentionally not faked.
const GRAD = "linear-gradient(145deg, #7fdcc4 0%, #4cc3ae 55%, #2fa68f 100%)";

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
  ];

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-3 pb-28 text-white" style={{ background: "radial-gradient(120% 55% at 50% 0%, #123b31 0%, #05110e 62%)" }}>
        <header style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} style={{ width: 38, height: 38, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.06)", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer" }}>
            <ArrowLeft size={18} />
          </button>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 950 }}>Account</h1>
        </header>

        <section style={{ textAlign: "center", padding: "8px 0 4px" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
            {photo ? (
              <img src={photo} alt="" style={{ width: 84, height: 84, borderRadius: 26, objectFit: "cover", border: "3px solid rgba(127,220,196,0.6)" }} />
            ) : (
              <span style={{ width: 84, height: 84, borderRadius: 26, background: GRAD, color: "#06352a", display: "grid", placeItems: "center", fontSize: 32, fontWeight: 950 }}>
                {(name || "U").trim().charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div style={{ fontSize: 21, fontWeight: 950 }}>{name}</div>
          <button type="button" onClick={copyCode} style={{ marginTop: 10, display: "inline-flex", alignItems: "center", gap: 8, padding: "7px 14px", borderRadius: 999, border: "1px solid rgba(127,220,196,0.5)", background: "rgba(127,220,196,0.1)", color: "#7fdcc4", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>
            Referral code: {user?.referralCode || "—"} <Copy size={13} /> {copied ? "Copied" : ""}
          </button>
        </section>

        <section style={{ marginTop: 16, borderRadius: 22, padding: 18, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.09)", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", textAlign: "center" }}>
          <Stat label="Level" value={String(user?.level ?? 1)} />
          <Stat label="Streak" value={`${user?.currentStreak ?? 0}d`} icon={<Flame size={14} color="#fb923c" />} />
          <Stat label="Balance" value={`$${formatUserReward(user?.gramBalance ?? 0)}`} />
        </section>

        <SectionTitle>Account</SectionTitle>
        <section style={{ borderRadius: 22, background: "rgba(255,255,255,0.045)", border: "1px solid rgba(255,255,255,0.09)", padding: "2px 16px" }}>
          {rows.map((r, i) => (
            <button key={r.title} type="button" onClick={r.onClick} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 0", background: "none", border: "none", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none", color: "#fff", cursor: "pointer", textAlign: "left" }}>
              <span style={{ width: 38, height: 38, borderRadius: 12, background: GRAD, color: "#06352a", display: "grid", placeItems: "center", flexShrink: 0 }}>{r.icon}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 800 }}>{r.title}</span>
                <span style={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }}>{r.sub}</span>
              </span>
              <ChevronRight size={17} color="rgba(255,255,255,0.4)" />
            </button>
          ))}
        </section>

        <SectionTitle>Preferences</SectionTitle>
        <section style={{ borderRadius: 22, background: "rgba(255,255,255,0.045)", border: "1px solid rgba(255,255,255,0.09)", padding: "2px 16px" }}>
          <ToggleRow title="Reduce motion" sub={reduceMotion ? "Animations reduced on this device" : "Full animations"} on={reduceMotion} onToggle={() => setReduceMotion(v => !v)} />
          <ToggleRow title="Haptics" sub={haptics ? "Vibration feedback on" : "Vibration feedback off"} on={haptics} onToggle={() => setHaptics(v => !v)} last />
        </section>
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.35)", fontSize: 11, marginTop: 16 }}>Earnings currency: USD · TON is for deposits only</p>
      </main>
    </Layout>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 19, fontWeight: 950, display: "flex", alignItems: "center", justifyContent: "center", gap: 4, fontVariantNumeric: "tabular-nums" }}>{icon}{value}</div>
      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", fontWeight: 700, marginTop: 2 }}>{label}</div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div style={{ color: "#7fdcc4", fontSize: 11, fontWeight: 900, letterSpacing: "0.16em", margin: "20px 4px 10px" }}>{String(children).toUpperCase()}</div>;
}

function ToggleRow({ title, sub, on, onToggle, last }: { title: string; sub: string; on: boolean; onToggle: () => void; last?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 0", borderTop: last ? "1px solid rgba(255,255,255,0.07)" : undefined }}>
      <span style={{ flex: 1 }}>
        <span style={{ display: "block", fontSize: 14, fontWeight: 800 }}>{title}</span>
        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }}>{sub}</span>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={title} onClick={onToggle} style={{ width: 52, height: 30, borderRadius: 999, border: "none", cursor: "pointer", padding: 3, background: on ? "#ec4899" : "rgba(255,255,255,0.14)", display: "flex", justifyContent: on ? "flex-end" : "flex-start", transition: "background .2s" }}>
        <span style={{ width: 24, height: 24, borderRadius: "50%", background: on ? "#f9a8d4" : "rgba(255,255,255,0.7)" }} />
      </button>
    </div>
  );
}
