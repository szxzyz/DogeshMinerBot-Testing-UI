// Floating button header (ChatGPT-style): Tasks + Leaderboard buttons at the
// top-left, profile avatar at the top-right. No full-width bar, no balance
// pill, no reset timer — balances live on Home/Wallet cards. The measured
// height still feeds --header-height so page content clears the buttons.
import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { useQuery } from "@tanstack/react-query";
import { ListChecks, Trophy } from "lucide-react";
import { useLocation } from "wouter";
import { missionReadyCount } from "@/components/HomeReferenceSections";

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

  const roundBtn: React.CSSProperties = {
    width: 42, height: 42, display: "grid", placeItems: "center", padding: 0, border: 0,
    borderRadius: "50%", background: "rgba(23,33,44,0.92)", color: "#fff",
    boxShadow: "0 5px 14px rgba(0,0,0,0.35)", cursor: "pointer", flexShrink: 0,
    backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
  };

  return (
    <div
      ref={innerRef}
      className="fixed top-0 left-0 right-0 z-[1200]"
      style={{ pointerEvents: "none" }}
    >
      <div style={{ display: "flex", alignItems: "center", padding: "10px 12px 0", gap: 8, boxSizing: "border-box" }}>
        <span style={{ position: "relative", display: "inline-flex", flexShrink: 0, pointerEvents: "auto" }}>
          <button type="button" aria-label="Tasks" title="Tasks" onClick={() => setLocation("/tasks")} style={roundBtn}>
            <ListChecks size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
          {tasksReady > 0 && (
            <span aria-hidden="true" style={{ position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, padding: "0 4px", boxSizing: "border-box", borderRadius: 999, background: "#ef4444", border: "1.5px solid #000000", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9.5, fontWeight: 900, lineHeight: 1 }}>
              {tasksReady > 99 ? "99+" : tasksReady}
            </span>
          )}
        </span>
        <button type="button" aria-label="Leaderboard" title="Leaderboard" onClick={() => setLocation("/leaderboard")} style={{ ...roundBtn, color: "#E9B64D", pointerEvents: "auto" }}>
          <Trophy size={19} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <span style={{ flex: 1 }} />
        <div
          role="button"
          tabIndex={0}
          aria-label="Your profile — open account"
          title="Account"
          onClick={() => setLocation("/account")}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setLocation("/account"); } }}
          style={{ ...roundBtn, overflow: "hidden", borderRadius: "50%", border: "1px solid rgba(255,255,255,0.22)", background: "linear-gradient(145deg, #292a34, #17181f)", color: "#fff", fontSize: 15, fontWeight: 800, pointerEvents: "auto" }}
        >
          {profilePhotoUrl && !profilePhotoFailed ? (
            <img src={profilePhotoUrl} alt="" onError={() => setProfilePhotoFailed(true)} style={{ width: "100%", height: "100%", display: "block", objectFit: "cover" }} />
          ) : (
            <span aria-hidden="true">{profileInitial}</span>
          )}
        </div>
      </div>
    </div>
  );
});

Header.displayName = "Header";
export default Header;
