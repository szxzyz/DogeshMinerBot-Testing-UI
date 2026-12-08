import { useRef } from "react";
import { useLocation } from "wouter";
import { BarChart3 } from "lucide-react";
import { NavigationFriendsIcon, NavigationGameIcon, NavigationMissionIcon } from "@/components/TaskRewardIcons";

const DIM = "#777386";
const TAB_ACCENTS: Record<TabKind, string> = {
  home: "#4936D5",
  rank: "#4936D5",
  cash: "#4936D5",
  game: "#4936D5",
  friends: "#4936D5",
};

type TabKind = "home" | "rank" | "cash" | "game" | "friends";

function TabIcon({ kind, active, color }: { kind: TabKind; active: boolean; color: string }) {
  if (kind === "home") {
    return <NavigationMissionIcon size={28} active={active} />;
  }
  if (kind === "rank") {
    return <BarChart3 size={26} strokeWidth={2.4} color={color} aria-hidden="true" />;
  }
  if (kind === "cash") {
    return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.8" y="5" width="16.2" height="14" rx="4" fill={active ? color : "none"} opacity={active ? 0.14 : 1} stroke={color} strokeWidth="1.7"/><path d="M9.2 9.1 14 12l-4.8 2.9V9.1Z" fill={color} stroke={color} strokeWidth="1.1" strokeLinejoin="round"/><path d="m19 9 2.2-1.5v9L19 15" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
  }
  if (kind === "game") return <NavigationGameIcon size={28} active={active} />;
  if (kind === "friends") {
    return <NavigationFriendsIcon size={28} active={active} />;
  }
  return null;
}

const TABS: { id: TabKind; label: string; path: string; kind: TabKind }[] = [
  { id: "home", label: "Earnings", path: "/", kind: "home" },
  { id: "rank", label: "Rank", path: "/leaderboard", kind: "rank" },
  { id: "friends", label: "Friends", path: "/affiliates", kind: "friends" },
  { id: "game", label: "Game", path: "/game", kind: "game" },
  { id: "cash", label: "Cash", path: "/ad2cash", kind: "cash" },
];

export const TasksIcon = ({ active, c }: { active: boolean; c: string }) => <TabIcon kind="rank" active={active} color={c} />;
export const FriendsIcon = ({ active, c }: { active: boolean; c: string }) => <TabIcon kind="friends" active={active} color={c} />;
export const AdsIcon = ({ active, c }: { active: boolean; c: string }) => <TabIcon kind="cash" active={active} color={c} />;
export const SpinIcon = () => <TabIcon kind="game" active color="#fff" />;

export default function BottomNav({ hidden = false }: { hidden?: boolean }) {
  const [location, setLocation] = useLocation();
  const lastHomeTapAt = useRef(0);
  const currentPath = location.split("?")[0];
  const isRank = currentPath === "/leaderboard";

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
    const active = currentPath === tab.path;
    const color = active ? TAB_ACCENTS[tab.kind] : DIM;
    return <button key={tab.id} type="button" onClick={() => handleTabClick(tab)} aria-label={tab.label} aria-current={active ? "page" : undefined} style={{ flex: "1 1 0", minWidth: 0, height: "100%", margin: "0 2px", border: 0, borderRadius: 28, background: active ? `color-mix(in srgb, ${color} 16%, transparent)` : "transparent", boxShadow: active ? `inset 0 1px 0 color-mix(in srgb, ${color} 38%, transparent), 0 0 16px color-mix(in srgb, ${color} 12%, transparent)` : "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, padding: "3px 0", touchAction: "manipulation" }}>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: 28 }}><TabIcon kind={tab.kind} active={active} color={color} /></span>
      <span style={{ fontSize: "clamp(10px, 2.7vw, 11px)", fontWeight: active ? 750 : 550, color, lineHeight: 1, whiteSpace: "nowrap" }}>{tab.label}</span>
    </button>;
  };

  const home = TABS[0];
  const groupedTabs = TABS.slice(1);
  return <nav className={isRank ? "mission-reference-nav" : undefined} aria-label="Main navigation" style={{ position: "fixed", left: "50%", bottom: "calc(max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px) + 6px)", transform: `translate(-50%, ${hidden ? "calc(100% + 18px)" : "0"})`, opacity: hidden ? 0 : 1, pointerEvents: hidden ? "none" : "auto", width: "min(380px, calc(100% - 16px))", height: 64, boxSizing: "border-box", display: "flex", alignItems: "stretch", gap: 8, zIndex: 600, transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease" }}>
    <div style={{ width: 72, flex: "0 0 72px", padding: 5, boxSizing: "border-box", display: "flex", borderRadius: 32, background: "var(--dashboard-earnings-card-bg)", boxShadow: "0 12px 30px rgba(0,0,0,0.52)", backdropFilter: "blur(18px) saturate(150%)", WebkitBackdropFilter: "blur(18px) saturate(150%)" }}>
      {renderTab(home)}
    </div>
    <div style={{ flex: "1 1 auto", minWidth: 0, padding: 5, boxSizing: "border-box", display: "flex", borderRadius: 32, background: "var(--dashboard-earnings-card-bg)", boxShadow: "0 12px 30px rgba(0,0,0,0.52)", backdropFilter: "blur(18px) saturate(150%)", WebkitBackdropFilter: "blur(18px) saturate(150%)" }}>
      {groupedTabs.map(renderTab)}
    </div>
  </nav>;
}
