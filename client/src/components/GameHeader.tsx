import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Clock, Plus } from "lucide-react";
import { useLocation } from "wouter";
import CreatePanel from "@/components/CreatePanel";
import DepositPopup from "@/components/DepositPopup";
import { TonIcon } from "@/components/TonIcon";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

const Header = forwardRef<HTMLDivElement, GameHeaderProps>((_props, ref) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [overlayTop, setOverlayTop] = useState(0);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [location, setLocation] = useLocation();
  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
    staleTime: 30_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previous: any) => previous,
  });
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
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px 9px", gap: 8, minHeight: 48, boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
          {location !== "/statistics" && (
            <button type="button" aria-label="Live payout statistics" title="Live payouts" onClick={() => setLocation("/statistics")} style={{ width: 40, height: 40, display: "grid", placeItems: "center", padding: 0, border: 0, borderRadius: 10, background: "linear-gradient(145deg, #191a22, #101116)", color: "#a855f7", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", cursor: "pointer" }}>
              <BarChart3 size={21} strokeWidth={2.5} aria-hidden="true" />
            </button>
          )}
          <div aria-label={`USD balance $${(Number.isFinite(Number(user?.usdBalance)) ? Number(user?.usdBalance) : 0).toFixed(4)}`} style={{ minWidth: 92, height: 40, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", padding: "0 10px", border: 0, borderRadius: 10, background: "linear-gradient(145deg, #191a22, #101116)", color: "#fff", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", fontSize: 15, fontWeight: 900, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
            ${Number.isFinite(Number(user?.usdBalance)) ? Number(user?.usdBalance).toFixed(4) : "0.0000"}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <button type="button" aria-label="Deposit TON" title="Deposit TON" onClick={() => setDepositOpen(true)} style={{ height: 40, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4, flexShrink: 0, padding: "0 9px", border: 0, borderRadius: 11, background: "linear-gradient(145deg, #243b62, #15233d)", color: "#fff", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", fontSize: 11, fontWeight: 900, whiteSpace: "nowrap", cursor: "pointer" }}>
            <TonIcon size={18} />+ TON
          </button>
          <button type="button" aria-label="Add Task" onClick={() => setCreateTaskOpen(true)} style={{ height: 40, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, flexShrink: 0, padding: "0 10px", border: 0, borderRadius: 11, background: "linear-gradient(145deg, #252730, #17181f)", color: "#fff", boxShadow: "0 5px 14px rgba(0,0,0,0.22)", fontSize: 11, fontWeight: 900, whiteSpace: "nowrap", cursor: "pointer" }}>
            <Plus size={17} strokeWidth={2.7} aria-hidden="true" />Add Task
          </button>
        </div>
      </div>
      <ResetCountdownBanner />
      <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />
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
