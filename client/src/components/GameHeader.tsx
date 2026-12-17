// Restored from commit 83e864f (the last header version with balance, live
// payouts shortcut, profile photo and reset timer, before the CloverBounty
// rebrand). Only the balance field was adapted from the old usdBalance to the
// current gramBalance/GRAM currency.
import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock, ListChecks, Trophy } from "lucide-react";
import { useLocation } from "wouter";
import { missionReadyCount } from "@/components/HomeReferenceSections";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

const Header = forwardRef<HTMLDivElement, GameHeaderProps>((_props, ref) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [profilePhotoFailed, setProfilePhotoFailed] = useState(false);
  const [location, setLocation] = useLocation();
  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
    staleTime: 30_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previous: any) => previous,
  });
  const { data: missionsStatus } = useQuery<any>({
    queryKey: ["/api/missions/status"],
    retry: false,
    staleTime: 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previous: any) => previous,
  });
  const tasksReady = missionReadyCount(missionsStatus);
  const showHeaderBalance = location.split("?")[0] !== "/";
  const telegramUser = typeof window !== "undefined"
    ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user
    : null;
  const profilePhotoUrl = user?.displayPhotoUrl || telegramUser?.photo_url || user?.profileImageUrl || null;
  const displayName = user?.firstName || telegramUser?.first_name || "User";
  const profileInitial = displayName.trim().charAt(0).toUpperCase() || "U";
  const gramBalance = Number.isFinite(Number(user?.gramBalance)) ? Number(user?.gramBalance) : 0;
  useImperativeHandle(ref, () => innerRef.current!);

  useEffect(() => {
    setProfilePhotoFailed(false);
  }, [profilePhotoUrl]);

  useEffect(() => {
    const element = innerRef.current;
    if (!element) return;
    const update = () => document.documentElement.style.setProperty(
      "--header-height",
      `${Math.ceil(element.getBoundingClientRect().height)}px`,
    );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--header-height");
    };
  }, []);

  return (
    <div
      ref={innerRef}
      className="fixed top-0 left-0 right-0 z-[1200]"
      style={{
        background: "#000000",
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", padding: "7px 12px 9px", gap: 8, minHeight: 48, boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 auto", minWidth: 0 }}>
          <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
            <button type="button" aria-label="Tasks" title="Tasks" onClick={() => setLocation("/tasks")} className="angular-cut-control" style={{ width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: 0, background: "#17212C", color: "#fff", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "pointer" }}>
              <ListChecks size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>
            {tasksReady > 0 && (
              <span aria-hidden="true" style={{ position: "absolute", top: -5, right: -5, minWidth: 18, height: 18, padding: "0 4px", boxSizing: "border-box", borderRadius: 999, background: "#ef4444", border: "1.5px solid #000000", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9.5, fontWeight: 900, lineHeight: 1 }}>
                {tasksReady > 99 ? "99+" : tasksReady}
              </span>
            )}
          </span>
          <button type="button" aria-label="Leaderboard" title="Leaderboard" onClick={() => setLocation("/leaderboard")} className="angular-cut-control" style={{ width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: 0, background: "#17212C", color: "#E9B64D", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "pointer", flexShrink: 0 }}>
            <Trophy size={19} strokeWidth={2.2} aria-hidden="true" />
          </button>
          {showHeaderBalance && (
            <div aria-label={`Balance ${gramBalance.toFixed(4)} GRAM`} className="angular-cut-control" style={{ minWidth: 92, height: 40, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", padding: "0 10px", border: 0, background: "linear-gradient(145deg, #191a22, #101116)", color: "#fff", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", fontSize: 15, fontWeight: 900, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
              {gramBalance.toFixed(4)} GRAM
            </div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
          <div role="button" tabIndex={0} aria-label="Your profile — open account" title="Account" onClick={() => setLocation("/account")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setLocation("/account"); } }} style={{ width: 40, height: 40, flexShrink: 0, overflow: "hidden", display: "grid", placeItems: "center", borderRadius: "50%", border: "1px solid rgba(255,255,255,0.22)", background: "linear-gradient(145deg, #292a34, #17181f)", color: "#fff", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", fontSize: 14, fontWeight: 800, cursor: "pointer" }}>
            {profilePhotoUrl && !profilePhotoFailed ? (
              <img src={profilePhotoUrl} alt="" onError={() => setProfilePhotoFailed(true)} style={{ width: "100%", height: "100%", display: "block", objectFit: "cover" }} />
            ) : (
              <span aria-hidden="true">{profileInitial}</span>
            )}
          </div>
        </div>
      </div>
      <ResetCountdownBanner />
    </div>
  );
});

function ResetCountdownBanner() {
  const [countdown, setCountdown] = useState("");
  const [nextResetLabel, setNextResetLabel] = useState("");

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const y = now.getUTCFullYear();
      const month = now.getUTCMonth();
      const day = now.getUTCDate();
      const resetMorning = new Date(Date.UTC(y, month, day, 6, 30));
      const resetEvening = new Date(Date.UTC(y, month, day, 18, 30));
      let next: Date;
      let label: string;
      if (now < resetMorning) {
        next = resetMorning;
        label = "6:30 AM UTC";
      } else if (now < resetEvening) {
        next = resetEvening;
        label = "6:30 PM UTC";
      } else {
        next = new Date(Date.UTC(y, month, day + 1, 6, 30));
        label = "6:30 AM UTC";
      }
      const seconds = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const remainingSeconds = seconds % 60;
      setNextResetLabel(label);
      setCountdown(`${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(remainingSeconds).padStart(2, "0")}s`);
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div aria-label="Next reset countdown" style={{ background: "linear-gradient(90deg, #0d0d1a 0%, #1a0d3d 35%, #3d1580 65%, #6b21a8 100%)", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "5px 12px" }}>
      <Clock size={11} color="rgba(216,180,254,0.75)" strokeWidth={2.5} aria-hidden="true" />
      <span style={{ fontSize: 10, fontWeight: 700, color: "rgba(216,180,254,0.6)", letterSpacing: "0.1em", textTransform: "uppercase" }}>Reset</span>
      <span style={{ width: 1, height: 10, background: "rgba(255,255,255,0.2)", borderRadius: 1 }} />
      <span style={{ fontSize: 11, fontWeight: 700, color: "rgba(216,180,254,0.85)", letterSpacing: "0.04em", fontFamily: "Roboto Mono, monospace" }}>{nextResetLabel || "––:–– UTC"}</span>
      <span style={{ width: 1, height: 10, background: "rgba(255,255,255,0.2)", borderRadius: 1 }} />
      <span style={{ fontSize: 12, fontWeight: 800, color: "#e9d5ff", fontVariantNumeric: "tabular-nums", letterSpacing: "0.03em", fontFamily: "Roboto Mono, monospace" }}>{countdown || "––h ––m ––s"}</span>
    </div>
  );
}

Header.displayName = "Header";
export default Header;
