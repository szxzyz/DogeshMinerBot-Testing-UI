import { useEffect, useRef, useState } from "react";
import { Clover, Moon, Sun } from "lucide-react";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

export default function GameHeader(_props: GameHeaderProps) {
  const timerRef = useRef<HTMLDivElement>(null);
  const [overlayTop, setOverlayTop] = useState(0);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    const saved = window.localStorage.getItem("cloverbounty-theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.body.dataset.theme = theme;
    window.localStorage.setItem("cloverbounty-theme", theme);
  }, [theme]);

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
    <div ref={timerRef} className="xmethod-appbar fixed top-0 left-0 right-0 z-[1200]" style={{ paddingTop: overlayTop }}>
      <div className="xmethod-appbar__inner">
        <div className="xmethod-brand" aria-label="CloverBounty">
          <span className="xmethod-brand__mark"><Clover size={19} strokeWidth={2.4} /></span>
          <span className="xmethod-brand__name">Clover<span>Bounty</span></span>
        </div>
        <button
          type="button"
          className="xmethod-theme-toggle"
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
        >
          {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </div>
    </div>
  );
}
