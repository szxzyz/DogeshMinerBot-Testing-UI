import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { BarChart3, CircleHelp, MessageCircle } from "lucide-react";
import { useLocation } from "wouter";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

const Header = forwardRef<HTMLDivElement, GameHeaderProps>((_props, ref) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [overlayTop, setOverlayTop] = useState(0);
  const [, setLocation] = useLocation();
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

  return (
    <div
      ref={innerRef}
      className="fixed top-0 left-0 right-0 z-[1200]"
      style={{
        background: "#000000",
        paddingTop: `${overlayTop + 30}px`,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 12px 9px", gap: 10, minHeight: 48, boxSizing: "border-box" }}>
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
    </div>
  );
});

Header.displayName = "Header";
export default Header;
