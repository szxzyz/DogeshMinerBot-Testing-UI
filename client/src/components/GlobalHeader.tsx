// Persistent global header (dark-green design system): rendered by Layout on
// EVERY page — never conditionally hidden. It sits in normal flow above the
// scroll container, so it stays visible while scrolling and can never overlap
// page content. Balance comes from the existing /api/auth/user endpoint; the
// icon actions preserve the old GameHeader destinations (Leaderboard/Tasks)
// and add Notifications. GameHeader.tsx itself is left untouched.
import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Bell, ListChecks, Trophy } from "lucide-react";
import { formatDogs } from "@/lib/currency";

function LogoMark() {
  return (
    <svg width="27" height="27" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" stroke="#4ade80" strokeWidth="1.7" />
      <rect x="9.5" y="9.5" width="5" height="5" fill="#4ade80" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" stroke="#4ade80" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export default function GlobalHeader() {
  const [, setLocation] = useLocation();
  const ref = useRef<HTMLElement>(null);
  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
    staleTime: 30_000,
  });
  const balance = Math.max(0, Number(user?.gramBalance ?? 0) || 0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const setHeightVar = () =>
      document.documentElement.style.setProperty("--header-height", `${Math.ceil(el.offsetHeight)}px`);
    setHeightVar();
    window.addEventListener("resize", setHeightVar);
    return () => {
      document.documentElement.style.removeProperty("--header-height");
      window.removeEventListener("resize", setHeightVar);
    };
  }, []);

  return (
    <header ref={ref} className="ds-global-header">
      <button type="button" className="ds-global-brand" onClick={() => setLocation("/")} aria-label="DogeshMiner — home">
        <LogoMark />
        <span className="ds-global-name">DogeshMiner</span>
      </button>
      <div className="ds-global-actions">
        <button
          type="button"
          className="ds-balance-chip"
          onClick={() => setLocation("/wallet")}
          aria-label={`Wallet — balance ${formatDogs(balance)}`}
        >
          <span className="ds-balance-coin" aria-hidden="true">D</span>
          <span>{formatDogs(balance)}</span>
        </button>
        <button type="button" className="ds-icon-btn" onClick={() => setLocation("/leaderboard")} aria-label="Leaderboard">
          <Trophy size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <button type="button" className="ds-icon-btn" onClick={() => setLocation("/tasks")} aria-label="Tasks">
          <ListChecks size={19} strokeWidth={2} aria-hidden="true" />
        </button>
        <button type="button" className="ds-icon-btn" onClick={() => setLocation("/notifications")} aria-label="Notifications">
          <Bell size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
