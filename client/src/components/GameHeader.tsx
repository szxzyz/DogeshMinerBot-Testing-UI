import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useLocation } from "wouter";
import { TonIcon } from "@/components/TonIcon";
import DepositPopup from "@/components/DepositPopup";

interface GameHeaderProps {
  hideWalletSummary?: boolean;
}

const Header = forwardRef<HTMLDivElement, GameHeaderProps>(({ hideWalletSummary = false }, ref) => {
  const innerRef = useRef<HTMLDivElement>(null);
  const [overlayTop, setOverlayTop] = useState(0);
  const [depositOpen, setDepositOpen] = useState(false);
  const [, setLocation] = useLocation();
  useImperativeHandle(ref, () => innerRef.current!);
  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
    staleTime: 0,
  });
  const telegramUser = typeof window !== "undefined"
    ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user
    : null;
  const displayName = user?.firstName || telegramUser?.first_name || user?.telegramUsername || "User";
  const profileImageUrl = user?.profileImageUrl || telegramUser?.photo_url || null;
  const telegramId = user?.telegramId || telegramUser?.id?.toString() || null;
  const tonBalance = user?.tonBalance === undefined || user?.tonBalance === null
    ? null
    : parseFloat(String(user.tonBalance));
  const goldBalanceValue = Number(user?.balance ?? user?.balanceGold ?? user?.balance_gold ?? user?.gemBalance ?? 0);
  const goldBalance = Number.isFinite(goldBalanceValue) ? Math.max(0, Math.floor(goldBalanceValue)) : 0;
  const initials = displayName.slice(0, 2).toUpperCase();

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
        paddingTop: `${overlayTop + 6}px`,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px 10px", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9, flex: 1, minWidth: 0 }}>
          <span
            role="button"
            tabIndex={0}
            aria-label="Double-click profile photo to open Admin panel"
            title="Double-click to open Admin panel"
            onDoubleClick={() => setLocation("/admin")}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setLocation("/admin"); }}
            className="active:scale-[0.98] transition-transform"
            style={{ width: 36, height: 36, borderRadius: "50%", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, background: "rgba(255,255,255,0.08)", border: "1.5px solid rgba(255,255,255,0.12)", cursor: "pointer" }}
          >
            {profileImageUrl ? (
              <img src={profileImageUrl} alt={displayName} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(event) => { event.currentTarget.style.display = "none"; }} />
            ) : (
              <span style={{ color: "#fff", fontSize: 13, fontWeight: 900 }}>{initials}</span>
            )}
          </span>
          <span style={{ display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
            <span style={{ color: "#fff", fontSize: 14, fontWeight: 700, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayName}</span>
            {telegramId && <span style={{ color: "rgba(255,255,255,0.35)", fontSize: 10, fontWeight: 500, marginTop: 1, fontFamily: "monospace", letterSpacing: "0.02em" }}>ID: {telegramId}</span>}
          </span>
        </div>
        <div style={{ display: hideWalletSummary ? "none" : "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setDepositOpen(true)}
            aria-label="Top up TON balance"
            className="angular-header-control active:scale-95 transition-transform"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 3, padding: "7px 6px", minWidth: 102, maxWidth: 112, height: 36, boxSizing: "border-box", background: "linear-gradient(145deg, #1a1c20 0%, #121317 100%)", border: "none", borderRadius: 10, cursor: "pointer", flexShrink: 0, boxShadow: "0 6px 16px rgba(0,0,0,0.2)" }}
          >
            <TonIcon size={16} />
            <span style={{ flex: "1 1 auto", minWidth: 0, color: "#fff", fontSize: 12, fontWeight: 900, fontVariantNumeric: "tabular-nums", lineHeight: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {tonBalance === null || !Number.isFinite(tonBalance) ? "—" : tonBalance.toLocaleString(undefined, { maximumFractionDigits: 4 })}
            </span>
            <span style={{ width: 14, height: 14, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: "50%", background: "rgba(255,255,255,0.16)", color: "#fff", flexShrink: 0 }}>
              <Plus size={10} strokeWidth={3} />
            </span>
          </button>
          <div
            aria-label={`Gold balance: ${goldBalance.toLocaleString()}`}
            title="Gold balance"
            className="angular-header-control"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "7px 6px", minWidth: 92, maxWidth: 112, height: 36, boxSizing: "border-box", background: "linear-gradient(145deg, #1a1c20 0%, #121317 100%)", border: "none", borderRadius: 10, flexShrink: 0, boxShadow: "0 6px 16px rgba(0,0,0,0.2)" }}
          >
            <img src="/assets/gold.svg" alt="" style={{ width: 18, height: 18, objectFit: "contain", flexShrink: 0 }} />
            <span style={{ flex: "1 1 auto", minWidth: 0, color: "#fff", fontSize: 12, fontWeight: 900, fontVariantNumeric: "tabular-nums", lineHeight: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "center" }}>
              {goldBalance.toLocaleString()}
            </span>
            <span aria-hidden="true" style={{ width: 18, height: 18, flexShrink: 0 }} />
          </div>
        </div>
      </div>
      {!hideWalletSummary && <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />}
    </div>
  );
});

Header.displayName = "Header";
export default Header;
