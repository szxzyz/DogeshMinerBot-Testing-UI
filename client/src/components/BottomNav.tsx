import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { NavigationFriendsIcon, NavigationGameIcon, NavigationHomeIcon, NavigationMissionIcon, NavigationRankIcon } from "@/components/TaskRewardIcons";

const DIM = "#777386";
const ACTIVE = "#FFFFFF";

type TabKind = "home" | "rank" | "mission" | "game" | "friends";

function TabIcon({ kind, active }: { kind: TabKind; active: boolean }) {
  const iconProps = { size: 28, active };
  switch (kind) {
    case "home": return <NavigationHomeIcon {...iconProps} />;
    case "rank": return <NavigationRankIcon {...iconProps} />;
    case "mission": return <NavigationMissionIcon {...iconProps} />;
    case "game": return <NavigationGameIcon {...iconProps} />;
    case "friends": return <NavigationFriendsIcon {...iconProps} />;
  }
}

const TABS: { id: TabKind; label: string; path: string; kind: TabKind }[] = [
  { id: "home", label: "Home", path: "/", kind: "home" },
  { id: "game", label: "Arcade", path: "/game", kind: "game" },
  { id: "mission", label: "Task", path: "/mission", kind: "mission" },
  { id: "friends", label: "Refer", path: "/affiliates", kind: "friends" },
  { id: "rank", label: "Rank", path: "/leaderboard", kind: "rank" },
];

export const TasksIcon = ({ active }: { active: boolean; c: string }) => <TabIcon kind="mission" active={active} />;
export const FriendsIcon = ({ active }: { active: boolean; c: string }) => <TabIcon kind="friends" active={active} />;
export const SpinIcon = () => <TabIcon kind="game" active />;

export default function BottomNav({ hidden = false }: { hidden?: boolean }) {
  const [location, setLocation] = useLocation();
  const lastHomeTapAt = useRef(0);
  const currentPath = location.split("?")[0];
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 15_000, refetchInterval: 30_000 });
  const gameNavigationEnabled = appSettings?.gameNavigationEnabled !== false;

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
    const active = tab.id === "game" ? currentPath.startsWith("/game") : currentPath === tab.path;
    const color = active ? ACTIVE : DIM;
    return <button key={tab.id} type="button" onClick={() => handleTabClick(tab)} aria-label={tab.label} aria-current={active ? "page" : undefined} style={{ flex: "1 1 0", minWidth: 0, height: "100%", margin: "0 2px", border: 0, borderRadius: 28, background: active ? "rgba(255,255,255,0.14)" : "transparent", boxShadow: active ? "inset 0 1px 0 rgba(255,255,255,0.3)" : "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, padding: "3px 0", touchAction: "manipulation" }}>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: 28 }}><TabIcon kind={tab.kind} active={active} /></span>
      <span style={{ fontSize: "clamp(10px, 2.7vw, 11px)", fontWeight: active ? 750 : 550, color, lineHeight: 1, whiteSpace: "nowrap" }}>{tab.label}</span>
    </button>;
  };

  const home = TABS[0];
  const groupedTabs = TABS.slice(1).filter((tab) => tab.id !== 'game' || gameNavigationEnabled);
  return <nav aria-label="Main navigation" style={{ position: "fixed", left: "50%", bottom: "calc(max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px) + 6px)", transform: `translate(-50%, ${hidden ? "calc(100% + 18px)" : "0"})`, opacity: hidden ? 0 : 1, pointerEvents: hidden ? "none" : "auto", width: "min(380px, calc(100% - 16px))", height: 64, boxSizing: "border-box", display: "flex", alignItems: "stretch", gap: 8, zIndex: 600, transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease" }}>
    <div style={{ width: 72, flex: "0 0 72px", padding: 5, boxSizing: "border-box", display: "flex", borderRadius: 32, background: "var(--dashboard-earnings-card-bg)", boxShadow: "0 12px 30px rgba(0,0,0,0.52)", backdropFilter: "blur(18px) saturate(150%)", WebkitBackdropFilter: "blur(18px) saturate(150%)" }}>
      {renderTab(home)}
    </div>
    <div style={{ flex: "1 1 auto", minWidth: 0, padding: 5, boxSizing: "border-box", display: "flex", borderRadius: 32, background: "var(--dashboard-earnings-card-bg)", boxShadow: "0 12px 30px rgba(0,0,0,0.52)", backdropFilter: "blur(18px) saturate(150%)", WebkitBackdropFilter: "blur(18px) saturate(150%)" }}>
      {groupedTabs.map(renderTab)}
    </div>
  </nav>;
}
