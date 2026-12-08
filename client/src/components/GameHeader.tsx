import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

export default function GameHeader(_props: GameHeaderProps) {
  const [location] = useLocation();
  const isMission = location.split("?")[0] === "/mission";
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
      {isMission ? <div className="mission-reference-header"><span>Telegram Task</span><span className="mission-reference-header__dot" /></div> : <div aria-hidden="true" style={{ height: 0 }} />}
    </div>
  );
}
