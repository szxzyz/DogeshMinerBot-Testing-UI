import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useQuery } from "@tanstack/react-query";
import GameHeader from "@/components/GameHeader";
import { useSeasonEnd } from "@/lib/SeasonEndContext";
import BanScreen from "@/components/BanScreen";
import BottomNav from "@/components/BottomNav";
import Snowfall from "@/components/Snowfall";

interface LayoutProps {
  children: React.ReactNode;
  hideWalletSummary?: boolean;
}

const SharedLayoutContext = createContext(false);

export default function Layout(props: LayoutProps) {
  const isInsideSharedLayout = useContext(SharedLayoutContext);
  if (isInsideSharedLayout) return <>{props.children}</>;
  return <LayoutShell {...props} />;
}

function LayoutShell({ children, hideWalletSummary = false }: LayoutProps) {
  const [location] = useLocation();
  const currentPath = location.split("?")[0];
  const isAd2CashScreen = ["/", "/mission", "/game", "/affiliates", "/wallet"].includes(currentPath);
  const { isConnected } = useWebSocket();
  const { showSeasonEnd } = useSeasonEnd();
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
      <div className={`app-theme-background relative h-[100dvh] w-full flex flex-col overflow-hidden${isAd2CashScreen ? " ad2cash-theme" : ""}`}>
      <Snowfall />
      <div className="relative z-[3] flex h-full min-h-0 w-full flex-col">
      <GameHeader hideWalletSummary={hideWalletSummary} />
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-hide"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)", // Keep the shared layout unchanged for all pages
          paddingTop: "var(--header-height, 56px)",
          WebkitOverflowScrolling: 'touch',
        }}
      >
        <div key={currentPath} className="min-h-full">
          {children}
        </div>
      </div>

      {!showSeasonEnd && <BottomNav hidden={isNavHidden} />}
      </div>
      </div>
    </SharedLayoutContext.Provider>
  );
}
