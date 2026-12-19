// Game HUD header: profile avatar + level (left), DOGS balance + hashrate
// (center), Leaderboard + Tasks buttons (right). The measured height still
// feeds --header-height so page content clears the HUD. Values come from the
// existing /api/auth/user, /api/mining/state and /api/xp/status endpoints.
import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { useQuery } from "@tanstack/react-query";
import { ListChecks, Trophy } from "lucide-react";
import { useLocation } from "wouter";
import { missionReadyCount } from "@/components/HomeReferenceSections";
import { formatDogs } from "@/lib/currency";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

const Header = forwardRef<HTMLDivElement, GameHeaderProps>((_props, ref) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [profilePhotoFailed, setProfilePhotoFailed] = useState(false);
  const [, setLocation] = useLocation();
  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
    staleTime: 30_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previous: any) => previous,
  });
  const { data: miningState } = useQuery<any>({
    queryKey: ["/api/mining/state"],
    retry: false,
    staleTime: 15_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previous: any) => previous,
  });
  const { data: xpStatus } = useQuery<any>({
    queryKey: ["/api/xp/status"],
    retry: false,
    staleTime: 60_000,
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
  const telegramUser = typeof window !== "undefined"
    ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user
    : null;
  const profilePhotoUrl = user?.displayPhotoUrl || telegramUser?.photo_url || user?.profileImageUrl || null;
  const displayName = user?.displayName || user?.firstName || telegramUser?.first_name || "User";
  const profileInitial = displayName.trim().charAt(0).toUpperCase() || "U";
  const balance = Math.max(0, Number(user?.gramBalance ?? 0) || 0);
  const powerGh = Math.max(0, Number(miningState?.powerGh ?? 0) || 0);
  const level = xpStatus?.enabled ? Math.max(1, Number(xpStatus.level) || 1) : null;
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
      style={{ pointerEvents: "none" }}
    >
      <div style={{ display: "flex", alignItems: "center", padding: "10px 12px 6px", gap: 8, boxSizing: "border-box" }}>
        <div
          role="button"
          tabIndex={0}
          aria-label={`Your profile — open account${level ? ` (Level ${level})` : ""}`}
          title="Account"
          className="game-hud__avatar"
          onClick={() => setLocation("/account")}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setLocation("/account"); } }}
        >
          {profilePhotoUrl && !profilePhotoFailed ? (
            <img src={profilePhotoUrl} alt="" onError={() => setProfilePhotoFailed(true)} style={{ width: "100%", height: "100%", display: "block", objectFit: "cover" }} />
          ) : (
            <span aria-hidden="true">{profileInitial}</span>
          )}
          {level != null && <span className="game-hud__level" aria-hidden="true">LV {level}</span>}
        </div>

        <div className="game-hud__center">
          <div className="game-hud__balance" aria-label={`Balance ${formatDogs(balance)}`}>{formatDogs(balance)}</div>
          <div className="game-hud__stats" aria-label="Mining statistics">
            <span><b>{powerGh.toFixed(2)}</b> GH</span>
            <span aria-hidden="true">·</span>
            <span style={{ color: miningState?.isActive ? "#20D987" : "#9fb0c2" }}>{miningState?.isActive ? "MINING" : "IDLE"}</span>
          </div>
        </div>

        <button type="button" aria-label="Leaderboard" title="Leaderboard" onClick={() => setLocation("/leaderboard")} className="game-hud__btn" style={{ color: "#E9B64D" }}>
          <Trophy size={19} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <span style={{ position: "relative", display: "inline-flex", flexShrink: 0, pointerEvents: "auto" }}>
          <button type="button" aria-label="Tasks" title="Tasks" onClick={() => setLocation("/tasks")} className="game-hud__btn">
            <ListChecks size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
          {tasksReady > 0 && (
            <span aria-hidden="true" style={{ position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, padding: "0 4px", boxSizing: "border-box", borderRadius: 999, background: "#ef4444", border: "1.5px solid #000000", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9.5, fontWeight: 900, lineHeight: 1 }}>
              {tasksReady > 99 ? "99+" : tasksReady}
            </span>
          )}
        </span>
      </div>
    </div>
  );
});

Header.displayName = "Header";
export default Header;
