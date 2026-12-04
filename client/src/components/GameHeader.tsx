import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { useLocation } from "wouter";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

function getTimeOfDay(date: Date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

function getPageTitle(location: string) {
  const [path, query = ""] = location.split("?");
  if (path === "/affiliates" && new URLSearchParams(query).get("tab") === "ambassador") return "Ambassador";
  const titles: Record<string, string> = {
    "/": "Home",
    "/mission": "Mission",
    "/swagbux": "SWAG BUX",
    "/statistics": "Payouts",
    "/leaderboard": "Leaderboard",
    "/game": "Game",
    "/admin": "Admin Dashboard",
    "/admin/country-controls": "Country Controls",
    "/affiliates": "Friends",
  };
  return titles[path] || "SWAG BUX";
}

const Header = forwardRef<HTMLDivElement, GameHeaderProps>((_props, ref) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [overlayTop, setOverlayTop] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [profilePhotoFailed, setProfilePhotoFailed] = useState(false);
  const [location] = useLocation();
  const pageTitle = getPageTitle(location);
  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
    staleTime: 30_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previous: any) => previous,
  });
  const showHeaderBalance = location.split("?")[0] !== "/";
  const showHeaderGreeting = !showHeaderBalance;
  const telegramUser = typeof window !== "undefined"
    ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user
    : null;
  const profilePhotoUrl = telegramUser?.photo_url || user?.profileImageUrl || null;
  const displayName = user?.firstName || telegramUser?.first_name || "User";
  const profileInitial = displayName.trim().charAt(0).toUpperCase() || "U";
  useImperativeHandle(ref, () => innerRef.current!);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    setProfilePhotoFailed(false);
  }, [profilePhotoUrl]);

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (!tg) return;
    const measure = () => {
      const safeTop = Number(tg.safeAreaInset?.top ?? 0);
      setOverlayTop(safeTop);
      document.documentElement.style.setProperty("--tg-overlay-top", `${safeTop}px`);
    };
    measure();
    tg.onEvent?.("safeAreaChanged", measure);
    tg.onEvent?.("viewportChanged", measure);
    return () => {
      tg.offEvent?.("safeAreaChanged", measure);
      tg.offEvent?.("viewportChanged", measure);
    };
  }, []);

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
  }, [overlayTop]);

  return (
    <div
      ref={innerRef}
      className="fixed top-0 left-0 right-0 z-[1200]"
      style={{
        background: "#000000",
        paddingTop: `${overlayTop + 32}px`,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
      }}
    >
      <div aria-label={`${pageTitle} page`} style={{ position: "absolute", top: `${overlayTop + 3}px`, left: 0, right: 0, display: "flex", justifyContent: "center", pointerEvents: "none", color: "#fff", fontSize: 16, fontWeight: 900, letterSpacing: "0.12em", lineHeight: "22px" }}>{pageTitle}</div>
      <div style={{ display: "flex", alignItems: "center", padding: "7px 12px 9px", gap: 8, minHeight: 48, boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 auto", minWidth: 0 }}>
          {showHeaderGreeting && (
            <div style={{ minWidth: 0, overflow: "hidden", color: "rgba(255,255,255,0.86)", fontSize: 13, lineHeight: 1.2, fontWeight: 750, whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
              Good {getTimeOfDay(now)}, {displayName}!
            </div>
          )}
          {showHeaderBalance && (
            <div aria-label={`Balance $${(Number.isFinite(Number(user?.usdBalance)) ? Number(user?.usdBalance) : 0).toFixed(4)}`} className="angular-cut-control" style={{ minWidth: 92, height: 40, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", padding: "0 10px", border: 0, background: "#1C1C1E", color: "#F1F1F3", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", fontSize: 15, fontWeight: 900, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
              ${Number.isFinite(Number(user?.usdBalance)) ? Number(user?.usdBalance).toFixed(4) : "0.0000"}
            </div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
          <div role="img" aria-label="Your profile photo" style={{ width: 40, height: 40, flexShrink: 0, overflow: "hidden", display: "grid", placeItems: "center", borderRadius: "50%", border: "1px solid rgba(255,255,255,0.22)", background: "linear-gradient(145deg, #292a34, #17181f)", color: "#fff", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", fontSize: 14, fontWeight: 800 }}>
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
