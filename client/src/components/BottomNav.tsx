import { useLocation } from "wouter";
import { useLanguage } from "@/hooks/useLanguage";

const ACTIVE = "#ffffff";
const DIM = "rgba(255,255,255,0.38)";

const HomeIcon = ({ active, c }: { active: boolean; c: string }) => (
  <svg width="29" height="29" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="m3.5 10.8 8.5-7 8.5 7v9.4a1 1 0 0 1-1 1h-5.1v-5.6h-4.8v5.6H4.5a1 1 0 0 1-1-1v-9.4Z" fill={active ? c : "none"} opacity={active ? 0.14 : 1} stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
    <path d="m12 7.2.7 1.5 1.7.3-1.2 1.1.3 1.6-1.5-.8-1.5.8.3-1.6-1.2-1.1 1.7-.3L12 7.2Z" fill={c} stroke={c} strokeWidth="0.7" strokeLinejoin="round" />
  </svg>
);

const TasksIcon = ({ active, c }: { active: boolean; c: string }) => (
  <svg width="29" height="29" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="4" width="18" height="16" rx="3" fill={active ? c : "none"} opacity={active ? 0.15 : 1} stroke={c} strokeWidth="1.8" />
    <path d="M8 9h8M8 13h5M8 17h3" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const FriendsIcon = ({ active, c }: { active: boolean; c: string }) => (
  <svg width="29" height="29" viewBox="0 0 24 24" fill="none">
    <path d="M12 3.2 14.1 8l5.2.55-3.9 3.5 1.1 5.1L12 14.5l-4.5 2.65 1.1-5.1-3.9-3.5L9.9 8 12 3.2Z" fill={active ? c : "none"} opacity={active ? 0.16 : 1} stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M4 19.5c1.1-1.5 2.6-2.25 4.5-2.25M20 19.5c-1.1-1.5-2.6-2.25-4.5-2.25" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
    <circle cx="4" cy="19.5" r="1.2" fill={c} />
    <circle cx="20" cy="19.5" r="1.2" fill={c} />
  </svg>
);

const GameIcon = ({ active, c }: { active: boolean; c: string }) => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M7.1 7.2h9.8a3.2 3.2 0 0 1 3.1 2.5l1 5a2.5 2.5 0 0 1-4.2 2.3l-2-1.8H9.2l-2 1.8A2.5 2.5 0 0 1 3 14.7l1-5a3.2 3.2 0 0 1 3.1-2.5Z" fill={active ? c : "none"} opacity={active ? 0.14 : 1} stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M8 10v4M6 12h4" stroke={c} strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="16" cy="11" r=".9" fill={c} />
    <circle cx="18" cy="13" r=".9" fill={c} />
  </svg>
);

export const AdsIcon = ({ active, c }: { active: boolean; c: string }) => (
  <svg width="29" height="29" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2.8" y="5" width="16.2" height="14" rx="4" fill={active ? c : "none"} opacity={active ? 0.14 : 1} stroke={c} strokeWidth="1.7" />
    <path d="M9.2 9.1 14 12l-4.8 2.9V9.1Z" fill={c} stroke={c} strokeWidth="1.1" strokeLinejoin="round" />
    <path d="m19 9 2.2-1.5v9L19 15" stroke={c} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 2.7v2.2M5.9 3.8h2.2" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const TABS = [
  { id: "home", key: "nav_home", path: "/" },
  { id: "mission", key: "nav_mission", path: "/mission" },
  { id: "friends", key: "nav_friends", path: "/affiliates" },
  { id: "account", key: "nav_account", path: "/account" },
] as const;

export default function BottomNav() {
  const [location, setLocation] = useLocation();
  const { t } = useLanguage();
  const labels = TABS.map((tab) => ({ ...tab, label: tab.id === "home" ? "Home" : tab.id === "mission" ? "Mission" : tab.id === "account" ? "Explore" : t(tab.key) }));

  return (
    <nav
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 600,
        display: "flex",
        alignItems: "stretch",
        height: 76,
        paddingBottom: "max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px)",
        background: "#0a0a0a",
      }}
      aria-label="Main navigation"
    >
      {labels.map((tab) => {
        const active = location === tab.path
          || (tab.id === "mission" && ["/ads", "/game", "/machine"].includes(location));
        const color = active ? ACTIVE : DIM;

        return (
          <button
            key={tab.id}
            onClick={() => setLocation(tab.path)}
            aria-label={tab.label}
            aria-current={active ? "page" : undefined}
            style={{
              flex: "1 1 0",
              minWidth: 0,
              height: "100%",
              border: "none",
              background: "transparent",
              cursor: "pointer",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              position: "relative",
              padding: "6px 0 4px",
            }}
          >
            {active && (
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: "25%",
                  right: "25%",
                  height: 2,
                  borderRadius: "0 0 3px 3px",
                  background: ACTIVE,
                }}
              />
            )}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: 34 }}>
              {tab.id === "home" ? <HomeIcon active={active} c={color} />
                : tab.id === "mission" ? <TasksIcon active={active} c={color} />
                : tab.id === "friends" ? <FriendsIcon active={active} c={color} />
                : tab.id === "account" ? <GameIcon active={active} c={color} />
                : null}
            </div>
            <span style={{ fontSize: "clamp(10px, 2.7vw, 11px)", fontWeight: active ? 700 : 500, letterSpacing: 0, color, lineHeight: 1, whiteSpace: "nowrap" }}>
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
