import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useWebSocket } from "@/hooks/useWebSocket";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import GameHeader from "@/components/GameHeader";
import { useSeasonEnd } from "@/lib/SeasonEndContext";
import BanScreen from "@/components/BanScreen";
import BottomNav from "@/components/BottomNav";

interface LayoutProps {
  children: React.ReactNode;
  hideWalletSummary?: boolean;
}

export default function Layout({ children, hideWalletSummary = false }: LayoutProps) {
  const [location] = useLocation();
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
  }, [location]);

  if (user?.banned) {
    return <BanScreen reason={user.bannedReason} />;
  }

  return (
    <div className="app-theme-background h-[100dvh] w-full flex flex-col overflow-hidden">
      {/* Fixed header — always visible on all pages */}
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
        <motion.div
          key={location.split("?")[0]}
          initial={{ opacity: 0.92 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          className="min-h-full"
          style={{ willChange: "opacity" }}
        >
          {children}
        </motion.div>
      </div>

      {!showSeasonEnd && <BottomNav hidden={isNavHidden} />}
    </div>
  );
}
