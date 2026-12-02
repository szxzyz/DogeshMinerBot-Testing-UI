import { useRef } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/hooks/useLanguage";

const ACTIVE = "#ffffff";
const DIM = "rgba(255,255,255,0.48)";

type TabKind = "home" | "mission" | "cash" | "game" | "friends" | "wallet";

function TabIcon({ kind, active, color }: { kind: TabKind; active: boolean; color: string }) {
  if (kind === "home") {
    return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m3.5 10.4 8.5-6.8 8.5 6.8v8.1a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-8.1Z" fill={active ? color : "none"} opacity={active ? 0.14 : 1} stroke={color} strokeWidth="1.7" strokeLinejoin="round"/><path d="M9.1 20v-5.8h5.8V20M3.8 10.3 12 3.8l8.2 6.5" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
  }
  if (kind === "mission") {
    return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" fill={active ? color : "none"} opacity={active ? 0.15 : 1} stroke={color} strokeWidth="1.8"/><path d="M8 9h8M8 13h5M8 17h3" stroke={color} strokeWidth="1.8" strokeLinecap="round"/></svg>;
  }
  if (kind === "cash") {
    return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.8" y="5" width="16.2" height="14" rx="4" fill={active ? color : "none"} opacity={active ? 0.14 : 1} stroke={color} strokeWidth="1.7"/><path d="M9.2 9.1 14 12l-4.8 2.9V9.1Z" fill={color} stroke={color} strokeWidth="1.1" strokeLinejoin="round"/><path d="m19 9 2.2-1.5v9L19 15" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
  }
  if (kind === "game") {
    return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.4" fill={active ? color : "none"} opacity={active ? 0.14 : 1} stroke={color} strokeWidth="1.7"/><path d="M12 3.6v3.1M12 17.3v3.1M3.6 12h3.1M17.3 12h3.1M6.05 6.05l2.2 2.2M15.75 15.75l2.2 2.2M17.95 6.05l-2.2 2.2M8.25 15.75l-2.2 2.2" stroke={color} strokeWidth="1.45" strokeLinecap="round"/><path d="m12 8.2 1.05 2.15 2.37.35-1.71 1.67.4 2.36L12 13.62l-2.11 1.11.4-2.36-1.71-1.67 2.37-.35L12 8.2Z" fill={color}/></svg>;
  }
  if (kind === "friends") {
    return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.2 14.1 8l5.2.55-3.9 3.5 1.1 5.1L12 14.5l-4.5 2.65 1.1-5.1-3.9-3.5L9.9 8 12 3.2Z" fill={active ? color : "none"} opacity={active ? 0.16 : 1} stroke={color} strokeWidth="1.7" strokeLinejoin="round"/><path d="M4 19.5c1.1-1.5 2.6-2.25 4.5-2.25M20 19.5c-1.1-1.5-2.6-2.25-4.5-2.25" stroke={color} strokeWidth="1.7" strokeLinecap="round"/><circle cx="4" cy="19.5" r="1.2" fill={color}/><circle cx="20" cy="19.5" r="1.2" fill={color}/></svg>;
  }
  if (kind === "wallet") {
    return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H19a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a3 3 0 0 1-3-3V6.5Z" fill={active ? color : "none"} opacity={active ? 0.14 : 1} stroke={color} strokeWidth="1.7" strokeLinejoin="round"/><path d="M3.5 7h14A2.5 2.5 0 0 1 20 9.5V11h-4.5a2.5 2.5 0 0 0 0 5H20" stroke={color} strokeWidth="1.7" strokeLinejoin="round"/><circle cx="15.5" cy="13.5" r=".8" fill={color}/></svg>;
  }
  return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.4 7.2h9.2c1.7 0 2.9 1.1 3.5 2.7l1.5 4.3c.6 1.8-.3 3.8-2 4.3-1.2.4-2.3-.1-3.1-1l-1.5-1.7H9l-1.5 1.7c-.8.9-1.9 1.4-3.1 1-1.7-.5-2.6-2.5-2-4.3l1.5-4.3c.6-1.6 1.8-2.7 3.5-2.7Z" fill={active ? color : "none"} opacity={active ? 0.14 : 1} stroke={color} strokeWidth="1.7" strokeLinejoin="round"/><path d="M7 10.5v4M5 12.5h4" stroke={color} strokeWidth="1.7" strokeLinecap="round"/><circle cx="16.4" cy="11.4" r="1" fill={color}/><circle cx="18.4" cy="13.5" r="1" fill={color}/></svg>;
}

const TABS: { id: TabKind; label: string; path: string; kind: TabKind }[] = [
  { id: "home", label: "Home", path: "/", kind: "home" },
  { id: "mission", label: "Task", path: "/mission", kind: "mission" },
  { id: "game", label: "Spin", path: "/spin", kind: "game" },
  { id: "cash", label: "Ad Surfing", path: "/ad-surfing", kind: "cash" },
  { id: "friends", label: "Friends", path: "/affiliates", kind: "friends" },
  { id: "wallet", label: "Withdraw", path: "/withdraw", kind: "wallet" },
];

export const TasksIcon = ({ active, c }: { active: boolean; c: string }) => <TabIcon kind="mission" active={active} color={c} />;
export const FriendsIcon = ({ active, c }: { active: boolean; c: string }) => <TabIcon kind="friends" active={active} color={c} />;
export const AdsIcon = ({ active, c }: { active: boolean; c: string }) => <TabIcon kind="cash" active={active} color={c} />;

export default function BottomNav({ hidden = false }: { hidden?: boolean }) {
  const [location, setLocation] = useLocation();
  const lastHomeTapAt = useRef(0);
  const currentPath = location.split("?")[0];
  const { t } = useLanguage();
  const tabs = TABS;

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

  return <nav aria-label="Main navigation" style={{ position: "fixed", left: "50%", bottom: "calc(max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px) + 6px)", transform: `translate(-50%, ${hidden ? "calc(100% + 18px)" : "0"})`, opacity: hidden ? 0 : 1, pointerEvents: hidden ? "none" : "auto", width: "min(380px, calc(100% - 16px))", height: 58, boxSizing: "border-box", padding: 5, zIndex: 600, display: "flex", alignItems: "stretch", borderRadius: 0, clipPath: "polygon(11px 0, 100% 0, 100% calc(100% - 11px), calc(100% - 11px) 100%, 0 100%, 0 11px)", background: "linear-gradient(180deg, rgba(31,32,39,0.98), rgba(17,18,23,0.98))", border: "1px solid rgba(255,255,255,0.13)", boxShadow: "0 12px 30px rgba(0,0,0,0.52), inset 0 1px 0 rgba(255,255,255,0.05)", backdropFilter: "blur(18px) saturate(150%)", WebkitBackdropFilter: "blur(18px) saturate(150%)", transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease" }}>
    {tabs.map((tab) => {
      const active = currentPath === tab.path;
      const color = active ? ACTIVE : DIM;
      const label = tab.id === "friends" ? t("nav_friends") : tab.label;
      return <button key={tab.id} type="button" onClick={() => handleTabClick(tab)} aria-label={label} aria-current={active ? "page" : undefined} style={{ flex: "1 1 0", minWidth: 0, height: "100%", margin: "0 2px", border: 0, borderRadius: 0, clipPath: "polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px)", background: active ? "linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0.045))" : "transparent", boxShadow: active ? "inset 0 1px 0 rgba(255,255,255,0.08)" : "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, padding: "3px 0", touchAction: "manipulation" }}>
        <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: 28 }}><TabIcon kind={tab.kind} active={active} color={color} /></span>
        <span style={{ fontSize: "clamp(10px, 2.7vw, 11px)", fontWeight: active ? 750 : 550, color, lineHeight: 1, whiteSpace: "nowrap" }}>{label}</span>
      </button>;
    })}
  </nav>;
}
