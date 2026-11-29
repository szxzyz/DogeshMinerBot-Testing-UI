import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, CircleHelp, Clock, MessageCircle } from "lucide-react";
import { useLocation } from "wouter";
import { useSupportLink } from "@/hooks/useSupportLink";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

const Header = forwardRef<HTMLDivElement, GameHeaderProps>((_props, ref) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [overlayTop, setOverlayTop] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [location, setLocation] = useLocation();
  const supportLink = useSupportLink();
  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
    staleTime: 30_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previous: any) => previous,
  });
  useImperativeHandle(ref, () => innerRef.current!);

  const telegramUser = typeof window !== "undefined"
    ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user
    : null;
  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ")
    || telegramUser?.first_name
    || user?.username
    || telegramUser?.username
    || "User";
  const avatarUrl = user?.profileImageUrl || telegramUser?.photo_url || null;
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase() || "U";
  useEffect(() => setAvatarFailed(false), [avatarUrl]);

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

  const openAdmin = () => setLocation("/admin");
  const openSupport = () => {
    if (!supportLink) return;
    const tg = (window as any).Telegram?.WebApp;
    if (/^https:\/\/t\.me\//i.test(supportLink) && tg?.openTelegramLink) tg.openTelegramLink(supportLink);
    else if (tg?.openLink) tg.openLink(supportLink);
    else window.open(supportLink, "_blank", "noopener,noreferrer");
  };
  const handleProfileKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (location === "/" && (event.key === "Enter" || event.key === " ")) openAdmin();
  };

  return (
    <div
      ref={innerRef}
      className="fixed top-0 left-0 right-0 z-[1200]"
      style={{
        background: "#000000",
        paddingTop: `${overlayTop + 2}px`,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px 9px", gap: 10, minHeight: 48, boxSizing: "border-box" }}>
        <div
          role={location === "/" ? "button" : undefined}
          tabIndex={location === "/" ? 0 : undefined}
          aria-label={`${displayName}'s profile${location === "/" ? ". Double-click to open Admin panel" : ""}`}
          title={location === "/" ? "Double-click to open Admin panel" : undefined}
          onDoubleClick={location === "/" ? openAdmin : undefined}
          onKeyDown={handleProfileKeyDown}
          style={{ display: "flex", alignItems: "center", gap: 9, flex: 1, minWidth: 0, cursor: location === "/" ? "pointer" : "default" }}
        >
          <span style={{ width: 36, height: 36, borderRadius: "50%", overflow: "hidden", display: "grid", placeItems: "center", flexShrink: 0, background: "linear-gradient(145deg, #292b35, #13141a)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 12, fontWeight: 900 }}>
            {avatarUrl && !avatarFailed
              ? <img src={avatarUrl} alt="" onError={() => setAvatarFailed(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              : initials}
          </span>
          <span style={{ color: "#fff", fontSize: 16, lineHeight: 1.1, fontWeight: 900, letterSpacing: "-0.025em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{displayName}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
          {location !== "/statistics" && (
            <button type="button" aria-label="Live payout statistics" title="Live payouts" onClick={() => setLocation("/statistics")} className="angular-header-control" style={{ width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 0, background: "linear-gradient(145deg, #191a22, #101116)", color: "#ed8950", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "pointer" }}>
              <BarChart3 size={21} strokeWidth={2.5} aria-hidden="true" />
            </button>
          )}
          <button type="button" aria-label="Help" className="angular-header-control" style={{ width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 0, background: "linear-gradient(145deg, #191a22, #101116)", color: "#b7bac8", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "default" }}>
            <CircleHelp size={21} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Contact Support" title="Contact Support" onClick={openSupport} className="angular-header-control" style={{ position: "relative", width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 0, background: "linear-gradient(145deg, #191a22, #101116)", color: "#b7bac8", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "pointer" }}>
            <MessageCircle size={21} aria-hidden="true" />
          </button>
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
