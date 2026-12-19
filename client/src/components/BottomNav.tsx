import { useRef } from "react";
import { useLocation } from "wouter";
import { NavigationMissionIcon } from "@/components/TaskRewardIcons";

const DIM = "#8EA0B3";
const ACTIVE = "#FFD166";

type TabKind = "mine" | "shop" | "recruit" | "tasks" | "wallet";

const MineIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.5 19.5 14.8 9.2" stroke={c} strokeWidth="1.9" strokeLinecap="round" />
      <path d="M13 4.2c3.4-.6 6.2.9 7.6 4.4-2.2-1.5-4.4-1.9-6.6-1.2" stroke={c} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill={active ? c : "none"} opacity={active ? 0.25 : 1} />
      <path d="M9.2 8.4c-1.2-1.1-2.6-1.6-4.2-1.4" stroke={c} strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
};

const ShopIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 9.5 5.2 5h13.6L20 9.5" stroke={c} strokeWidth="1.8" strokeLinejoin="round" fill={active ? c : "none"} opacity={active ? 0.18 : 1} />
      <path d="M4.8 9.5V19a1 1 0 0 0 1 1h12.4a1 1 0 0 0 1-1V9.5" stroke={c} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9.2 20v-5.6h5.6V20" stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M4 9.5h16" stroke={c} strokeWidth="1.8" />
    </svg>
  );
};

const RecruitIcon = ({ active }: { active: boolean }) => {
  const c = active ? ACTIVE : DIM;
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12.5c0-4.3 2.9-7 7-7s7 2.7 7 7" stroke={c} strokeWidth="1.8" strokeLinecap="round" fill={active ? c : "none"} opacity={active ? 0.18 : 1} />
      <path d="M3.6 12.8h16.8" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 5.5V3.6" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="15.8" r="2.6" stroke={c} strokeWidth="1.7" fill={active ? c : "none"} opacity={active ? 0.25 : 1} />
      <path d="M7 20.2c.9-2.2 2.7-3.3 5-3.3s4.1 1.1 5 3.3" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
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

function TabIcon({ kind, active }: { kind: TabKind; active: boolean }) {
  switch (kind) {
    case "mine": return <MineIcon active={active} />;
    case "shop": return <ShopIcon active={active} />;
    case "recruit": return <RecruitIcon active={active} />;
    case "tasks": return <NavigationMissionIcon size={28} active={active} />;
    case "wallet": return <WalletIcon active={active} />;
  }
}

const TABS: { id: TabKind; label: string; path: string }[] = [
  { id: "mine", label: "Mine", path: "/" },
  { id: "shop", label: "Shop", path: "/shop" },
  { id: "recruit", label: "Recruit", path: "/recruit" },
  { id: "tasks", label: "Tasks", path: "/tasks" },
  { id: "wallet", label: "Wallet", path: "/wallet" },
];

export default function BottomNav({ hidden = false }: { hidden?: boolean }) {
  const [location, setLocation] = useLocation();
  const lastHomeTapAt = useRef(0);
  const currentPath = location.split("?")[0];

  const handleTabClick = (tab: typeof TABS[number]) => {
    if (tab.id === "mine") {
      const now = Date.now();
      // Hidden admin portal: double-tap Mine.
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
    const active = tab.id === "tasks" ? ["/tasks", "/mission"].includes(currentPath)
      : currentPath === tab.path;
    const color = active ? ACTIVE : DIM;
    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => handleTabClick(tab)}
        aria-label={tab.label}
        aria-current={active ? "page" : undefined}
        className="game-nav__tab"
      >
        <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: 28 }}>
          <TabIcon kind={tab.id} active={active} />
        </span>
        <span style={{ fontSize: "clamp(9.5px, 2.5vw, 10.5px)", fontWeight: active ? 900 : 650, color, lineHeight: 1, whiteSpace: "nowrap" }}>{tab.label}</span>
      </button>
    );
  };

  return (
    <nav aria-label="Main navigation" style={{ position: "fixed", left: "50%", bottom: "calc(max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px) + 6px)", transform: `translate(-50%, ${hidden ? "calc(100% + 18px)" : "0"})`, opacity: hidden ? 0 : 1, pointerEvents: hidden ? "none" : "auto", width: "min(448px, calc(100% - 20px))", height: 66, boxSizing: "border-box", display: "flex", alignItems: "stretch", zIndex: 600, transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease" }}>
      <div style={{ flex: "1 1 auto", minWidth: 0, padding: 5, boxSizing: "border-box", display: "flex", borderRadius: 30, background: "linear-gradient(180deg, rgba(24,35,47,0.96), rgba(10,16,23,0.97))", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.09), 0 0 0 1px rgba(148,163,184,0.16), 0 14px 32px rgba(0,0,0,0.55)", backdropFilter: "blur(18px) saturate(140%)", WebkitBackdropFilter: "blur(18px) saturate(140%)" }}>
        {TABS.map(renderTab)}
      </div>
    </nav>
  );
}
