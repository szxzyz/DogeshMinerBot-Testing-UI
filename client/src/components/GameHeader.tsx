import { useEffect, useRef, useState } from "react";
import { Clover } from "lucide-react";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

export default function GameHeader(_props: GameHeaderProps) {
  const headerRef = useRef<HTMLDivElement>(null);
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
    const element = headerRef.current;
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
    <header
      ref={headerRef}
      className="fixed top-0 left-0 right-0 z-[1200]"
      style={{ paddingTop: overlayTop, background: "#0f0f0f" }}
    >
      <div
        aria-label="CloverBounty"
        style={{
          height: 54,
          display: "flex",
          alignItems: "center",
          gap: 9,
          padding: "0 16px",
          boxSizing: "border-box",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
        }}
      >
        <span style={{ width: 32, height: 32, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 11, color: "#fff", background: "linear-gradient(135deg, #16a34a, #22c55e)" }}>
          <Clover size={19} strokeWidth={2.4} />
        </span>
        <span style={{ color: "#fff", fontSize: 16, fontWeight: 850, letterSpacing: "-0.03em" }}>
          Clover<span style={{ color: "#4ade80" }}>Bounty</span>
        </span>
      </div>
    </header>
  );
}
