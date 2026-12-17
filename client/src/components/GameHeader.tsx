import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

export default function GameHeader(_props: GameHeaderProps) {
  const timerRef = useRef<HTMLDivElement>(null);
  const [overlayTop, setOverlayTop] = useState(0);

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (!tg) return;
    const measure = () => setOverlayTop(Number(tg.safeAreaInset?.top ?? 0));
    measure();
    tg.onEvent?.("safeAreaChanged", measure);
    tg.onEvent?.("viewportChanged", measure);
    return () => {
      tg.offEvent?.("safeAreaChanged", measure);
      tg.offEvent?.("viewportChanged", measure);
    };
  }, []);

  useEffect(() => {
    const element = timerRef.current;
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
    <div ref={timerRef} className="fixed top-0 left-0 right-0 z-[1200]" style={{ paddingTop: overlayTop }}>
      <ResetCountdownBanner />
    </div>
  );
}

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
    <div aria-label="Next reset countdown" style={{ background: "#3F1581", border: "none", borderBottomLeftRadius: 14, borderBottomRightRadius: 14, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "5px 12px" }}>
      <Clock size={11} color="rgba(216,180,254,0.75)" strokeWidth={2.5} aria-hidden="true" />
      <span style={{ fontSize: 10, fontWeight: 700, color: "rgba(216,180,254,0.6)", letterSpacing: "0.1em", textTransform: "uppercase" }}>Reset</span>
      <span style={{ width: 1, height: 10, background: "rgba(255,255,255,0.2)", borderRadius: 1 }} />
      <span style={{ fontSize: 11, fontWeight: 700, color: "rgba(216,180,254,0.85)", letterSpacing: "0.04em", fontFamily: "Roboto Mono, monospace" }}>{nextResetLabel || "––:–– UTC"}</span>
      <span style={{ width: 1, height: 10, background: "rgba(255,255,255,0.2)", borderRadius: 1 }} />
      <span style={{ fontSize: 12, fontWeight: 800, color: "#e9d5ff", fontVariantNumeric: "tabular-nums", letterSpacing: "0.03em", fontFamily: "Roboto Mono, monospace" }}>{countdown || "––h ––m ––s"}</span>
    </div>
  );
}
