import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, Bell, ChevronRight, Copy, Dices, Eraser, Flame, Globe, ListChecks, LogOut, Pencil, Trash2, Trophy, Wallet as WalletIcon, Users, Check } from "lucide-react";
import Layout from "@/components/Layout";
import { showNotification } from "@/components/AppNotification";
import { formatUserReward } from "@/lib/rewardFormat";
import { formatDogs } from "@/lib/currency";
import { useLanguage, SUPPORTED_LANGUAGES } from "@/hooks/useLanguage";

// Account page (reference sections, Balance Dashboard style): profile header
// with real edit (display-name/photo overrides via /api/profile/update),
// Level/Streak/Balance stats, XP + achievements (when enabled in admin
// settings), grouped links, preferences and help/sign-out actions.
// Delete-account and app-lock remain unimplemented (no backend/policy yet).
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)" };
const iconChip: React.CSSProperties = { width: 38, height: 38, borderRadius: 12, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center", flexShrink: 0 };

export default function Account() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { language, setLanguage } = useLanguage();
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: xp } = useQuery<any>({
    queryKey: ["/api/xp/status"],
    queryFn: async () => (await fetch("/api/xp/status", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const { data: notif } = useQuery<any>({
    queryKey: ["/api/notifications"],
    queryFn: async () => (await fetch("/api/notifications?limit=1", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const { data: shop } = useQuery<any>({
    queryKey: ["/api/shop/catalogue"],
    queryFn: async () => (await fetch("/api/shop/catalogue", { credentials: "include" })).json(),
    retry: false, staleTime: 60_000,
  });
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem("pref_reduce_motion") === "1");
  const [haptics, setHaptics] = useState(() => localStorage.getItem("pref_haptics") !== "0");
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftPhoto, setDraftPhoto] = useState("");
  const [saving, setSaving] = useState(false);
  const [eraseArmed, setEraseArmed] = useState(false);

  useEffect(() => { localStorage.setItem("pref_reduce_motion", reduceMotion ? "1" : "0"); }, [reduceMotion]);
  useEffect(() => { localStorage.setItem("pref_haptics", haptics ? "1" : "0"); }, [haptics]);

  const name = user?.displayName || user?.firstName || user?.username || "User";
  const telegramUser = typeof window !== "undefined" ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user : null;
  const photo = user?.displayPhotoUrl || telegramUser?.photo_url || user?.profileImageUrl || null;
  const xpEnabled = !!xp?.enabled;
  const unread = Math.max(0, Number(notif?.unreadCount ?? 0));
  const langInfo = SUPPORTED_LANGUAGES.find(l => l.code === language) ?? SUPPORTED_LANGUAGES[0];

  const copyCode = async () => {
    if (!user?.referralCode) return;
    try { await navigator.clipboard.writeText(String(user.referralCode)); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch {}
  };

  const startEdit = () => {
    setDraftName(user?.displayName || "");
    setDraftPhoto(user?.displayPhotoUrl || "");
    setEditing(true);
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/profile/update", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: draftName.trim(), displayPhotoUrl: draftPhoto.trim() }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok || !r.success) throw new Error(r?.message || "Could not save profile");
      showNotification("Profile saved", "success");
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leaderboard"] });
    } catch (e: any) {
      showNotification(e?.message || "Could not save profile", "error");
    } finally {
      setSaving(false);
    }
  };

  const clearCache = () => {
    queryClient.clear();
    try {
      const keep = new Set(["app_language", "pref_reduce_motion", "pref_haptics"]);
      for (const k of Object.keys(localStorage)) if (!keep.has(k)) localStorage.removeItem(k);
      sessionStorage.clear();
    } catch {}
    window.location.reload();
  };

  const eraseLocalData = async () => {
    try { localStorage.clear(); sessionStorage.clear(); } catch {}
    try { await fetch("/api/logout", { credentials: "include" }); } catch {}
    window.location.reload();
  };

  const signOut = async () => {
    try { await fetch("/api/logout", { credentials: "include" }); } catch {}
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith("tg_") || k.startsWith("streak_")) localStorage.removeItem(k);
    } catch {}
    queryClient.clear();
    window.location.reload();
  };

  const cycleLanguage = () => {
    const idx = SUPPORTED_LANGUAGES.findIndex(l => l.code === language);
    const next = SUPPORTED_LANGUAGES[(idx + 1) % SUPPORTED_LANGUAGES.length];
    setLanguage(next.code);
    showNotification(`Language: ${next.label}`, "success");
  };

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const rows: Array<{ icon: React.ReactNode; title: string; sub: string; onClick: () => void; badge?: number }> = [
    { icon: <Users size={18} />, title: "Referrals", sub: "Invite friends and earn more", onClick: () => setLocation("/affiliates") },
    { icon: <ListChecks size={18} />, title: "Tasks", sub: "Challenges and rewards", onClick: () => setLocation("/mission") },
    { icon: <Trophy size={18} />, title: "Leaderboard", sub: "See where you rank", onClick: () => setLocation("/leaderboard") },
    { icon: <WalletIcon size={18} />, title: "Wallet & payouts", sub: "Balance, activity and withdrawals", onClick: () => setLocation("/wallet") },
    { icon: <Dices size={18} />, title: "Bonus Spin Wheel", sub: "Free daily spins for DOGS rewards", onClick: () => setLocation("/spin") },
    { icon: <Bell size={18} />, title: "Notification Center", sub: "Open your alerts", onClick: () => setLocation("/notifications"), badge: unread },
    ...(xpEnabled ? [
      { icon: <Flame size={18} />, title: "Level Progress", sub: "Roadmap and next rewards", onClick: () => scrollTo("xp-section") },
      { icon: <Trophy size={18} />, title: "Achievements", sub: `${(xp.achievements ?? []).filter((a: any) => a.unlocked).length} of ${(xp.achievements ?? []).length} unlocked`, onClick: () => scrollTo("achievements-section") },
    ] : []),
  ];

  const helpRows: Array<{ title: string; sub: string; href: string }> = [
    { title: "About", sub: "What this app is", href: "/help#about" },
    { title: "How earning works", sub: "Rewards, limits and withdrawals", href: "/help#earning" },
    { title: "Support & FAQ", sub: "Quick answers and help", href: "/help#faq" },
    { title: "Terms & Conditions", sub: "Wallet and withdrawal rules", href: "/help#terms" },
    { title: "Privacy Policy", sub: "How we use your data", href: "/help#privacy" },
  ];

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <span style={labelStyle}>ACCOUNT</span>
          <button type="button" aria-label="Edit profile" onClick={() => editing ? setEditing(false) : startEdit()} className="angular-cut-control" style={{ marginLeft: "auto", width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <Pencil size={17} />
          </button>
        </header>

        <section className="angular-page-card home-card-surface" aria-label="Profile summary" style={{ ...cardStyle, padding: "14px 12px", textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 10, position: "relative" }}>
            {photo ? (
              <span style={{ position: "relative", display: "inline-flex" }}>
                <img src={photo} alt="" style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", border: "2px solid rgba(255,255,255,0.18)" }} />
                {xpEnabled && <span style={{ position: "absolute", bottom: -6, left: "50%", transform: "translateX(-50%)", background: "#17212C", border: "1px solid rgba(255,255,255,0.22)", color: "#E9B64D", fontSize: 10, fontWeight: 950, borderRadius: 999, padding: "2px 8px" }}>LV {xp.level}</span>}
              </span>
            ) : (
              <span style={{ position: "relative", width: 72, height: 72, borderRadius: "50%", background: "#17212C", border: "2px solid rgba(255,255,255,0.18)", color: "#fff", display: "grid", placeItems: "center", fontSize: 28, fontWeight: 950 }}>
                {(name || "U").trim().charAt(0).toUpperCase()}
                {xpEnabled && <span style={{ position: "absolute", bottom: -6, left: "50%", transform: "translateX(-50%)", background: "#17212C", border: "1px solid rgba(255,255,255,0.22)", color: "#E9B64D", fontSize: 10, fontWeight: 950, borderRadius: 999, padding: "2px 8px" }}>LV {xp.level}</span>}
              </span>
            )}
          </div>
          <div style={{ fontSize: 19, fontWeight: 950, letterSpacing: "-0.03em", marginTop: xpEnabled ? 8 : 0 }}>{name}</div>
          {!!shop?.hasMembership && (
            <span className="angular-cut-control" style={{ display: "inline-flex", marginTop: 8, fontSize: 10, fontWeight: 950, letterSpacing: "0.1em", color: "#17212C", background: "#E9B64D", padding: "3px 10px" }}>PREMIUM</span>
          )}
          <button type="button" onClick={copyCode} className="angular-cut-control" style={{ marginTop: 10, display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 12px", border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>
            Referral code: {user?.referralCode || "—"} <Copy size={13} color="#9AA8B6" /> {copied ? "Copied" : ""}
          </button>

          {editing && (
            <div style={{ marginTop: 14, textAlign: "left", display: "flex", flexDirection: "column", gap: 8 }}>
              <label style={{ fontSize: 11, fontWeight: 800, color: "#9AA8B6" }}>Display name (empty = your Telegram name)</label>
              <input value={draftName} onChange={e => setDraftName(e.target.value)} placeholder={user?.firstName || "Name"} maxLength={40}
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 12, border: "1px solid #26374A", background: "#0d1620", color: "#fff", fontSize: 13.5, fontWeight: 700 }} />
              <label style={{ fontSize: 11, fontWeight: 800, color: "#9AA8B6" }}>Photo URL (https, empty = Telegram photo)</label>
              <input value={draftPhoto} onChange={e => setDraftPhoto(e.target.value)} placeholder="https://…" inputMode="url"
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 12, border: "1px solid #26374A", background: "#0d1620", color: "#fff", fontSize: 13 }} />
              <button type="button" onClick={() => void saveProfile()} disabled={saving} className="angular-cut-control" style={{ minHeight: 42, border: 0, background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 13, fontWeight: 900, cursor: "pointer", opacity: saving ? 0.6 : 1 }}>
                {saving ? "Saving…" : "Save profile"}
              </button>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
            <Stat label="LEVEL" value={String(xpEnabled ? xp.level : (user?.level ?? 1))} />
            <Stat label="STREAK" value={`${user?.currentStreak ?? 0}d`} icon={<Flame size={14} color="#E9B64D" />} />
            <Stat label="BALANCE" value={`${formatDogs(user?.gramBalance ?? 0)}`} />
          </div>
        </section>

        {xpEnabled && (
          <>
            <div id="xp-section" style={{ ...labelStyle, margin: "16px 4px 8px", scrollMarginTop: 12 }}>LEVEL PROGRESS</div>
            <section className="angular-page-card home-card-surface" aria-label="Level progress" style={{ ...cardStyle, padding: "12px" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <strong style={{ fontSize: 20, fontWeight: 950 }}>{xp.xp} XP</strong>
                <span style={{ fontSize: 11.5, color: "#9AA8B6", fontWeight: 700 }}>
                  {xp.nextLevelAt != null ? `${Math.max(0, xp.nextLevelAt - xp.xp)} XP to Level ${xp.level + 1}` : "Max level reached"}
                </span>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: "rgba(0,0,0,0.25)", marginTop: 10, overflow: "hidden" }}>
                <div style={{ width: xp.xpForNext ? `${Math.min(100, (xp.xpIntoLevel / xp.xpForNext) * 100)}%` : "100%", height: "100%", background: "#E9B64D", borderRadius: 999 }} />
              </div>
              {(xp.levelRewards ?? []).length > 0 && (
                <div style={{ marginTop: 10, fontSize: 11.5, color: "#9AA8B6", fontWeight: 700 }}>
                  {(xp.levelRewards as any[]).filter((r: any) => r.claimed).length} level reward(s) claimed
                </div>
              )}
            </section>

            <div id="achievements-section" style={{ ...labelStyle, margin: "16px 4px 8px", scrollMarginTop: 12 }}>ACHIEVEMENTS</div>
            <section className="angular-page-card home-card-surface" aria-label="Achievements" style={{ ...cardStyle, padding: "2px 12px" }}>
              {(xp.achievements ?? []).map((a: any, i: number) => (
                <div key={a.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 0", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none" }}>
                  <span style={{ ...iconChip, color: a.unlocked ? "#E9B64D" : "#9AA8B6" }}>{a.unlocked ? <Check size={18} /> : <Trophy size={18} />}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 800 }}>{a.label}</span>
                    <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>{Math.min(Number(a.current || 0), Number(a.target))} / {a.target} · +{formatDogs(a.rewardUsd)}</span>
                  </span>
                  <span className="angular-cut-control" style={{ fontSize: 10, fontWeight: 900, padding: "3px 8px", color: a.unlocked ? "#17212C" : "#9AA8B6", background: a.unlocked ? "#E9B64D" : "rgba(255,255,255,0.08)" }}>
                    {a.unlocked ? "UNLOCKED" : "LOCKED"}
                  </span>
                </div>
              ))}
            </section>
          </>
        )}

        <div style={{ ...labelStyle, margin: "16px 4px 8px" }}>ACCOUNT</div>
        <section className="angular-page-card home-card-surface" aria-label="Account links" style={{ ...cardStyle, padding: "2px 12px" }}>
          {rows.map((r, i) => (
            <button key={r.title} type="button" onClick={r.onClick} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none", color: "#fff", cursor: "pointer", textAlign: "left" }}>
              <span style={iconChip}>{r.icon}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>{r.title}</span>
                <span style={{ fontSize: 11, color: "#9AA8B6" }}>{r.sub}</span>
              </span>
              {r.badge != null && r.badge > 0 && (
                <span className="angular-cut-control" style={{ fontSize: 10.5, fontWeight: 950, color: "#fff", background: "#ef4444", padding: "2px 8px" }}>{r.badge > 99 ? "99+" : r.badge}</span>
              )}
              <ChevronRight size={17} color="#9AA8B6" />
            </button>
          ))}
        </section>

        <div style={{ ...labelStyle, margin: "16px 4px 8px" }}>PREFERENCES</div>
        <section className="angular-page-card home-card-surface" aria-label="Preferences" style={{ ...cardStyle, padding: "2px 12px" }}>
          <ToggleRow title="Reduce motion" sub={reduceMotion ? "Animations reduced on this device" : "Full animations"} on={reduceMotion} onToggle={() => setReduceMotion(v => !v)} />
          <ToggleRow title="Haptics" sub={haptics ? "Vibration feedback on" : "Vibration feedback off"} on={haptics} onToggle={() => setHaptics(v => !v)} />
          <button type="button" onClick={cycleLanguage} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", borderTop: "1px solid rgba(255,255,255,0.07)", color: "#fff", cursor: "pointer", textAlign: "left" }}>
            <span style={iconChip}><Globe size={18} /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>Language</span>
              <span style={{ fontSize: 11, color: "#9AA8B6" }}>{langInfo.flag} {langInfo.label} · tap to switch</span>
            </span>
            <ChevronRight size={17} color="#9AA8B6" />
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 0", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
            <span style={iconChip}><WalletIcon size={18} /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>Currency</span>
              <span style={{ fontSize: 11, color: "#9AA8B6" }}>DOGS · Automatic (all earnings)</span>
            </span>
          </div>
          <button type="button" onClick={clearCache} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", borderTop: "1px solid rgba(255,255,255,0.07)", color: "#fff", cursor: "pointer", textAlign: "left" }}>
            <span style={iconChip}><Eraser size={18} /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>Clear cache</span>
              <span style={{ fontSize: 11, color: "#9AA8B6" }}>Free up cached data on this device</span>
            </span>
            <ChevronRight size={17} color="#9AA8B6" />
          </button>
        </section>

        <div style={{ ...labelStyle, margin: "16px 4px 8px" }}>HELP &amp; INFO</div>
        <section className="angular-page-card home-card-surface" aria-label="Help and info" style={{ ...cardStyle, padding: "2px 12px" }}>
          {helpRows.map((r, i) => (
            <button key={r.title} type="button" onClick={() => setLocation(r.href.split("#")[0] + "#" + r.href.split("#")[1])} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none", color: "#fff", cursor: "pointer", textAlign: "left" }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>{r.title}</span>
                <span style={{ fontSize: 11, color: "#9AA8B6" }}>{r.sub}</span>
              </span>
              <ChevronRight size={17} color="#9AA8B6" />
            </button>
          ))}
        </section>

        <section className="angular-page-card home-card-surface" aria-label="Danger zone" style={{ ...cardStyle, padding: "2px 12px" }}>
          <button type="button" onClick={() => { if (eraseArmed) void eraseLocalData(); else { setEraseArmed(true); window.setTimeout(() => setEraseArmed(false), 4000); } }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", color: "#fff", cursor: "pointer", textAlign: "left" }}>
            <span style={{ ...iconChip, color: "#f87171" }}><Trash2 size={18} /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 800 }}>{eraseArmed ? "Tap again to erase local data" : "Erase all data"}</span>
              <span style={{ fontSize: 11, color: "#9AA8B6" }}>Clears this device &amp; signs out (server earnings are kept)</span>
            </span>
          </button>
          <button type="button" onClick={() => void signOut()} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", borderTop: "1px solid rgba(255,255,255,0.07)", cursor: "pointer", textAlign: "left" }}>
            <span style={{ ...iconChip, color: "#f87171" }}><LogOut size={18} /></span>
            <span style={{ flex: 1, fontSize: 13.5, fontWeight: 900, color: "#f87171" }}>Sign Out</span>
          </button>
        </section>
        <p style={{ textAlign: "center", color: "#9AA8B6", fontSize: 11, fontWeight: 600, marginTop: 14 }}>Earnings currency: DOGS · TON is for deposits only</p>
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
