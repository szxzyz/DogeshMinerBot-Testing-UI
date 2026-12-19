import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useQuery } from "@tanstack/react-query";
import { useSeasonEnd } from "@/lib/SeasonEndContext";
import BanScreen from "@/components/BanScreen";
import BottomNav from "@/components/BottomNav";
import GameHeader from "@/components/GameHeader";
import NetworkToast from "@/components/NetworkToast";

interface LayoutProps {
  children: React.ReactNode;
}

const SharedLayoutContext = createContext(false);

export default function Layout(props: LayoutProps) {
  const isInsideSharedLayout = useContext(SharedLayoutContext);
  if (isInsideSharedLayout) return <>{props.children}</>;
  return <LayoutShell {...props} />;
}

function LayoutShell({ children }: LayoutProps) {
  const [location] = useLocation();
  const currentPath = location.split("?")[0];
  const { isConnected } = useWebSocket();
  const { showSeasonEnd } = useSeasonEnd();
  // Home carries its own game header + 5-item bottom nav (MiningHomeScreen),
  // so the shared floating header/nav are suppressed there only. Every other
  // page keeps the existing Layout header and bottom navigation unchanged.
  const isHome = currentPath === "/";
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScrollTopRef = useRef(0);
  const [isNavHidden, setIsNavHidden] = useState(false);

  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
  });

  useEffect(() => {
    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) return;

    const showNavigationAfterScrollStops = () => {
      if (scrollStopTimerRef.current) clearTimeout(scrollStopTimerRef.current);
      scrollStopTimerRef.current = setTimeout(() => setIsNavHidden(false), 360);
    };

    const handleScroll = () => {
      const currentScrollTop = Math.max(0, scrollContainer.scrollTop);
      const delta = currentScrollTop - lastScrollTopRef.current;

      // Ignore tiny sub-pixel movements and always show the nav at the top.
      if (currentScrollTop <= 4 || Math.abs(delta) < 2) {
        setIsNavHidden(false);
      } else if (delta > 0) {
        // Content is moving up: give the user more room to read.
        setIsNavHidden(true);
      } else {
        // Content is moving down: bring navigation back immediately.
        setIsNavHidden(false);
      }

      lastScrollTopRef.current = currentScrollTop;
      showNavigationAfterScrollStops();
    };

    scrollContainer.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      scrollContainer.removeEventListener("scroll", handleScroll);
      if (scrollStopTimerRef.current) clearTimeout(scrollStopTimerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) return;
    scrollContainer.scrollTop = 0;
    lastScrollTopRef.current = 0;
    setIsNavHidden(false);
  }, [currentPath]);

  if (user?.banned) {
    return <BanScreen reason={user.bannedReason} />;
  }

  return (
    <SharedLayoutContext.Provider value={true}>
      <div className="app-theme-background game-shell relative h-[100dvh] w-full flex flex-col overflow-hidden">
      <div className="relative z-[3] flex h-full min-h-0 w-full flex-col">
      {!isHome && <GameHeader />}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-hide"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)", // Keep the shared layout unchanged for all pages
          paddingTop: "var(--header-height, max(var(--tg-content-safe-area-inset-top, env(safe-area-inset-top, 0px)), 0px))",
          WebkitOverflowScrolling: 'touch',
        }}
      >
        <div key={currentPath} className="min-h-full">
          {children}
        </div>
      </div>

      {!isHome && !showSeasonEnd && <BottomNav hidden={isNavHidden} />}
      <NetworkToast />
      </div>
      </div>
    </SharedLayoutContext.Provider>
  );
}
