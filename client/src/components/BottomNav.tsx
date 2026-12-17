import { useRef } from "react";
import { useLocation } from "wouter";
import { NavigationFriendsIcon, NavigationGameIcon, NavigationMissionIcon, NavigationRankIcon } from "@/components/TaskRewardIcons";

const DIM = "#9AA8B6";
const ACTIVE = "#FFFFFF";

type TabKind = "home" | "mine" | "rank" | "mission" | "game" | "friends" | "wallet" | "account" | "shop" | "boosters";

const MiningIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="29" height="29" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.5 20.5 12 12" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
      <path d="m7.1 7.7 2.1-2.1a6 6 0 0 1 8.5 0l2.7 2.7a1.5 1.5 0 0 1 0 2.1l-2.1 2.1a1.5 1.5 0 0 1-2.1 0l-6.9-6.9a1.5 1.5 0 0 0-2.1 0Z" fill={active ? c : "none"} opacity={active ? 0.14 : 1} stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
};

const WalletIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="6" width="18" height="13" rx="3" fill={active ? c : "none"} opacity={active ? 0.18 : 1} stroke={c} strokeWidth="1.8" />
      <path d="M3 10h18" stroke={c} strokeWidth="1.8" />
      <circle cx="17" cy="14.5" r="1.4" fill={c} />
    </svg>
  );
};

const AccountIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="9" r="3.4" fill={active ? c : "none"} opacity={active ? 0.18 : 1} stroke={c} strokeWidth="1.8" />
      <path d="M5 20c1.2-3.2 3.8-4.8 7-4.8s5.8 1.6 7 4.8" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
};

const ShopIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7l1.2-3h13.6L20 7" stroke={c} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M3.5 7h17v1.5a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0A2.5 2.5 0 0 1 3.5 8.5V7Z" fill={active ? c : "none"} opacity={active ? 0.16 : 1} stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M5.5 11.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-7.5" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
};

const BoostersIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3c3.2 1.6 4.8 4.6 4.8 8.2 0 1-.1 1.9-.4 2.8H7.6c-.3-.9-.4-1.8-.4-2.8C7.2 7.6 8.8 4.6 12 3Z" fill={active ? c : "none"} opacity={active ? 0.16 : 1} stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
      <circle cx="12" cy="10" r="2" stroke={c} strokeWidth="1.7" />
      <path d="M7.6 14.5c-1 .8-1.9 2.2-2.3 3.7 1.5-.4 2.9-1.3 3.7-2.3M16.4 14.5c1 .8 1.9 2.2 2.3 3.7-1.5-.4-2.9-1.3-3.7-2.3M12 15v4.5" stroke={c} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

const HomeLineIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.5 11.2 12 4l8.5 7.2" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.8 9.6V19a1 1 0 0 0 1 1h10.4a1 1 0 0 0 1-1V9.6" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill={active ? c : "none"} opacity={active ? 0.18 : 1} />
      <path d="M9.8 20v-5.2h4.4V20" stroke={c} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill={active ? c : "none"} opacity={active ? 0.3 : 1} />
    </svg>
  );
};

function TabIcon({ kind, active }: { kind: TabKind; active: boolean }) {
  const iconProps = { size: 28, active };
  switch (kind) {
    case "home": return <HomeLineIcon active={active} />;
    case "mine": return <MiningIcon active={active} />;
    case "rank": return <NavigationRankIcon {...iconProps} />;
    case "mission": return <NavigationMissionIcon {...iconProps} />;
    case "game": return <NavigationGameIcon {...iconProps} />;
    case "friends": return <NavigationFriendsIcon {...iconProps} />;
    case "wallet": return <WalletIcon active={active} />;
    case "account": return <AccountIcon active={active} />;
    case "shop": return <ShopIcon active={active} />;
    case "boosters": return <BoostersIcon active={active} />;
  }
}

const TABS: { id: TabKind; label: string; path: string; kind: TabKind }[] = [
  { id: "home", label: "Home", path: "/", kind: "home" },
  { id: "mine", label: "Farm", path: "/mine", kind: "mine" },
  { id: "shop", label: "Shop", path: "/shop", kind: "shop" },
  { id: "boosters", label: "Boosters", path: "/boosters", kind: "boosters" },
  { id: "wallet", label: "Wallet", path: "/wallet", kind: "wallet" },
];

export const TasksIcon = ({ active }: { active: boolean; c: string }) => <TabIcon kind="mission" active={active} />;
export const FriendsIcon = ({ active }: { active: boolean; c: string }) => <TabIcon kind="friends" active={active} />;

export default function BottomNav({ hidden = false }: { hidden?: boolean }) {
  const [location, setLocation] = useLocation();
  const lastHomeTapAt = useRef(0);
  const currentPath = location.split("?")[0];

  const handleTabClick = (tab: typeof TABS[number]) => {
    if (tab.id === "home") {
      const now = Date.now();
      if (now - lastHomeTapAt.current <= 400) {
        lastHomeTapAt.current = 0;
        setLocation("/admin");
        return;
      }
      lastHomeTapAt.current = now;
      setLocation(tab.path);
      return;
    }
    lastHomeTapAt.current = 0;
    setLocation(tab.path);
  };

  const renderTab = (tab: typeof TABS[number]) => {
    const active = tab.id === "game" ? currentPath.startsWith("/game")
      : tab.id === "mission" ? ["/mission", "/tasks"].includes(currentPath)
      : currentPath === tab.path;
    const color = active ? ACTIVE : DIM;
    return <button key={tab.id} type="button" onClick={() => handleTabClick(tab)} aria-label={tab.label} aria-current={active ? "page" : undefined} style={{ flex: "1 1 0", minWidth: 0, height: "100%", margin: "0 2px", border: 0, borderRadius: 28, background: active ? "rgba(255,255,255,0.14)" : "transparent", boxShadow: active ? "inset 0 1px 0 rgba(255,255,255,0.3)" : "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, padding: "3px 0", touchAction: "manipulation" }}>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: 28 }}><TabIcon kind={tab.kind} active={active} /></span>
      <span style={{ fontSize: "clamp(10px, 2.7vw, 11px)", fontWeight: active ? 750 : 550, color, lineHeight: 1, whiteSpace: "nowrap" }}>{tab.label}</span>
    </button>;
  };

  return <nav aria-label="Main navigation" style={{ position: "fixed", left: "50%", bottom: "calc(max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px) + 6px)", transform: `translate(-50%, ${hidden ? "calc(100% + 18px)" : "0"})`, opacity: hidden ? 0 : 1, pointerEvents: hidden ? "none" : "auto", width: "min(430px, calc(100% - 24px))", height: 64, boxSizing: "border-box", display: "flex", alignItems: "stretch", zIndex: 600, transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease" }}>
    <div style={{ flex: "1 1 auto", minWidth: 0, padding: 5, boxSizing: "border-box", display: "flex", borderRadius: 32, background: "var(--dashboard-earnings-card-bg)", boxShadow: "0 12px 30px rgba(0,0,0,0.52)", backdropFilter: "blur(18px) saturate(150%)", WebkitBackdropFilter: "blur(18px) saturate(150%)" }}>
      {TABS.map(renderTab)}
    </div>
  </nav>;
}
