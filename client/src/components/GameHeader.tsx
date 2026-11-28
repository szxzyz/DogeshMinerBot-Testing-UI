import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { BarChart3, CircleHelp, Clock, MessageCircle, ClipboardList, UsersRound, Wallet, Shield, Globe, type LucideIcon } from "lucide-react";
import { useLocation } from "wouter";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

const PAGE_IDENTITIES: Record<string, { title: string; Icon: LucideIcon }> = {
  "/mission": { title: "Tasks", Icon: ClipboardList },
  "/affiliates": { title: "Friends", Icon: UsersRound },
  "/ad2cash": { title: "Ad2Cash", Icon: Wallet },
  "/admin": { title: "Admin Dashboard", Icon: Shield },
  "/admin/country-controls": { title: "Country Controls", Icon: Globe },
};

const Header = forwardRef<HTMLDivElement, GameHeaderProps>((_props, ref) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [overlayTop, setOverlayTop] = useState(0);
  const [location, setLocation] = useLocation();
  useImperativeHandle(ref, () => innerRef.current!);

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
  const normalizedLocation = location.replace(/\/+$/, "") || "/";
  const pageIdentity = normalizedLocation === "/" ? null : PAGE_IDENTITIES[normalizedLocation] ?? { title: "Page Not Found", Icon: CircleHelp };

  return (
    <div
      ref={innerRef}
      className="fixed top-0 left-0 right-0 z-[1200]"
      style={{
        background: "#000000",
        paddingTop: `${overlayTop + 26}px`,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px 9px", gap: 10, minHeight: 48, boxSizing: "border-box" }}>
        {pageIdentity ? (
          <div aria-label={`${pageIdentity.title} page`} style={{ display: "flex", alignItems: "center", gap: 9, flex: 1, minWidth: 0 }}>
            <span style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", flexShrink: 0, background: "linear-gradient(145deg, #292b35, #13141a)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff" }}>
              <pageIdentity.Icon size={19} strokeWidth={2.3} aria-hidden="true" />
            </span>
            <span style={{ color: "#fff", fontSize: 16, lineHeight: 1.1, fontWeight: 900, letterSpacing: "-0.025em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pageIdentity.title}</span>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            aria-label="PR GIGS. Double-click to open Admin panel"
            title="Double-click to open Admin panel"
            onDoubleClick={openAdmin}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") openAdmin(); }}
            style={{ display: "flex", alignItems: "center", gap: 9, flex: 1, minWidth: 0, cursor: "pointer", transform: "none" }}
          >
            <span style={{ width: 36, height: 36, borderRadius: 11, display: "grid", placeItems: "center", flexShrink: 0, background: "linear-gradient(145deg, #292b35, #13141a)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 14, fontWeight: 950, letterSpacing: "-0.05em" }}>PR</span>
            <span style={{ color: "#fff", fontSize: 16, lineHeight: 1, fontWeight: 900, letterSpacing: "-0.025em", whiteSpace: "nowrap" }}>PR GIGS</span>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
          <button type="button" aria-label="Statistics" className="angular-header-control" style={{ width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 0, background: "linear-gradient(145deg, #191a22, #101116)", color: "#ed8950", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "default" }}>
            <BarChart3 size={21} strokeWidth={2.5} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Help" className="angular-header-control" style={{ width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 0, background: "linear-gradient(145deg, #191a22, #101116)", color: "#b7bac8", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "default" }}>
            <CircleHelp size={21} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Messages" className="angular-header-control" style={{ position: "relative", width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 0, background: "linear-gradient(145deg, #191a22, #101116)", color: "#b7bac8", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "default" }}>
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
