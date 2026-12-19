import { Switch, Route, useLocation } from "wouter";
import { queryClient, apiRequest } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./game.css";
import { TonConnectUIProvider } from "@tonconnect/ui-react";
import AppNotification from "@/components/AppNotification";
import LoadingFallback from "@/components/LoadingScreen";
import { useEffect, lazy, Suspense, useState, useCallback } from "react";
import { setupDeviceTracking } from "@/lib/deviceId";
import Layout from "@/components/Layout";
import BanScreen from "@/components/BanScreen";
import CountryBlockedScreen from "@/components/CountryBlockedScreen";
import SeasonEndOverlay from "@/components/SeasonEndOverlay";
import MembershipGate, { type MembershipState } from "@/components/MembershipGate";
import { SeasonEndContext } from "@/lib/SeasonEndContext";
import { useAdmin } from "@/hooks/useAdmin";

import { LanguageProvider } from "@/hooks/useLanguage";

// Eagerly import frequently-visited pages — no Suspense flash on navigation
import Home from "@/pages/Home";
import Leaderboard from "@/pages/Leaderboard";
import Wallet from "@/pages/Wallet";
import Account from "@/pages/Account";
import SpinWheel from "@/pages/SpinWheel";
import Boosters from "@/pages/Boosters";
import Notifications from "@/pages/Notifications";
import Help from "@/pages/Help";
import News from "@/pages/News";
import Mission from "@/pages/Mission";
import SwagBux from "@/pages/SwagBux";
import Ambassador from "@/pages/Ambassador";
import Affiliates from "@/pages/Affiliates";
import LivePayouts from "@/pages/LivePayouts";
import Arcade from "@/pages/Arcade";
import ArcadeGame from "@/pages/ArcadeGame";
import Shop from "@/pages/Shop";
import Recruit from "@/pages/Recruit";
import Vip from "@/pages/Vip";

// Lazy-load heavy/rare pages only
const Admin = lazy(() => import("@/pages/Admin"));
const CountryControls = lazy(() => import("@/pages/CountryControls"));
const NotFound = lazy(() => import("@/pages/not-found"));

function Router() {
  return (
    <Suspense fallback={null}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/mission" component={Mission} />
        <Route path="/tasks" component={Mission} />
        <Route path="/leaderboard" component={Leaderboard} />
        <Route path="/wallet" component={Wallet} />
        <Route path="/account" component={Account} />
        <Route path="/spin" component={SpinWheel} />
        <Route path="/boosters" component={Boosters} />
        <Route path="/notifications" component={Notifications} />
        <Route path="/help" component={Help} />
        <Route path="/news" component={News} />
        <Route path="/ad2cash" component={SwagBux} />
        <Route path="/ambassador" component={Ambassador} />
        <Route path="/statistics" component={LivePayouts} />
        <Route path="/game/:slug" component={ArcadeGame} />
        <Route path="/game" component={Arcade} />
        <Route path="/ad-surfing" component={LegacyAdsRedirect} />
        <Route path="/ads" component={LegacyAdsRedirect} />
        <Route path="/admin" component={Admin} />
        <Route path="/admin/country-controls" component={CountryControls} />
        {/* Primary navigation destinations */}
        <Route path="/affiliates" component={Affiliates} />
        {/* Game sections: Shop, Recruit, VIP */}
        <Route path="/shop" component={Shop} />
        <Route path="/recruit" component={Recruit} />
        <Route path="/vip" component={Vip} />
        <Route path="/machine" component={LegacyTaskRedirect} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function LegacyTaskRedirect() {
  const [, setLocation] = useLocation();

  useEffect(() => {
    setLocation("/mission");
  }, [setLocation]);

  return null;
}

function LegacyAdsRedirect() {
  const [, setLocation] = useLocation();

  useEffect(() => {
    setLocation("/?section=ad-watch");
  }, [setLocation]);

  return null;
}

function DeepLinkRedirector() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    const param = localStorage.getItem("tg_start_param") || "";
    if (!param) return;
    if (param === "page_withdraw") {
      localStorage.removeItem("tg_start_param");
      setLocation("/");
    } else if (param === "page_referral") {
      localStorage.removeItem("tg_start_param");
      setLocation("/affiliates");
    } else if (param === "page_ambassador") {
      localStorage.removeItem("tg_start_param");
      setLocation("/ambassador");
    }
  }, [setLocation]);
  return null;
}

function AppContent() {
  const [showSeasonEnd, setShowSeasonEnd] = useState(false);
  const [seasonLockActive, setSeasonLockActive] = useState(false);
  const { isAdmin } = useAdmin();
  const isDevMode = import.meta.env.DEV || import.meta.env.MODE === 'development';

  // Mandatory channel + payment-group membership. The server verifies it with
  // the Telegram Bot API; this query only renders the result. It lives inside
  // AppContent because QueryClientProvider wraps this component (not App).
  const { data: membership, isLoading: membershipLoading, isError: membershipError, refetch: refetchMembership } = useQuery<MembershipState>({
    queryKey: ['/api/membership/status'],
    queryFn: async () => {
      const response = await apiRequest('GET', '/api/membership/status');
      return response.json();
    },
    retry: 2,
  });

  // Use React Query so app-settings is deduplicated with every other component
  // fetching the same key, and the 10 s interval is replaced by a 30 s refetch
  // that doesn't cause top-level re-renders unless the data actually changes.
  const { data: appSettingsData } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (appSettingsData === undefined) return;
    if (appSettingsData?.seasonBroadcastActive) {
      setSeasonLockActive(true);
      setShowSeasonEnd(true);
    } else {
      setSeasonLockActive(false);
      localStorage.removeItem("season_end_seen");
    }
  }, [appSettingsData?.seasonBroadcastActive]);

  const handleCloseSeasonEnd = () => {
    if (!seasonLockActive) {
      localStorage.setItem("season_end_seen", "true");
      setShowSeasonEnd(false);
    }
  };

  const shouldShowSeasonEnd = showSeasonEnd && !isAdmin;

  if (membershipLoading) {
    return <LoadingFallback />;
  }

  // When verification is unavailable, still show the join screen (with an
  // error notice) instead of a bare retry splash: the user can join the chats
  // and re-check, and access is never granted without a successful check.
  if (membershipError || membership?.verification === 'unavailable') {
    const fallbackMembership: MembershipState = membership ?? {
      required: true,
      verification: 'unavailable',
      channel: { joined: false, link: 'https://t.me/SwagBux_channel', name: 'Channel' },
      group: { joined: false, link: 'https://t.me/SwagBux_payment', name: 'Payment group' },
    };
    return (
      <MembershipGate
        membership={fallbackMembership}
        initialError="Membership verification is temporarily unavailable. Join the chats and tap Check Membership again. If it keeps failing, the bot must be an admin in both the channel and the payment group."
        onVerified={() => { void refetchMembership(); }}
      />
    );
  }

  if (membership?.required && !(membership.channel?.joined && membership.group?.joined)) {
    return <MembershipGate membership={membership} onVerified={() => { void refetchMembership(); }} />;
  }


  return (
    <SeasonEndContext.Provider value={{ showSeasonEnd: shouldShowSeasonEnd }}>
      <AppNotification />
      <DeepLinkRedirector />
      {shouldShowSeasonEnd && <SeasonEndOverlay onClose={handleCloseSeasonEnd} isLocked={seasonLockActive} />}
      <Layout>
        <Router />
      </Layout>
    </SeasonEndContext.Provider>
  );
}

function App() {
  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState<string>();
  const [isCountryBlocked, setIsCountryBlocked] = useState(false);
  const [userCountryCode, setUserCountryCode] = useState<string | null>(null);
  const [telegramId, setTelegramId] = useState<string | null>(null);
  const [isCheckingCountry, setIsCheckingCountry] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(true);
  const isDevMode = import.meta.env.DEV || import.meta.env.MODE === 'development';


  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (!tg) return;
    try {
      tg.ready();
    } catch {}
  }, []);

  const checkCountry = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      
      const tg = window.Telegram?.WebApp;
      if (tg?.initData) {
        headers['x-telegram-data'] = tg.initData;
      }
      
      const cachedUser = localStorage.getItem("tg_user");
      if (cachedUser) {
        try {
          const user = JSON.parse(cachedUser);
          headers['x-user-id'] = user.id.toString();
        } catch {}
      }
      
      const response = await fetch('/api/check-country', { 
        cache: 'no-store',
        headers
      });
      const data = await response.json();
      
      if (data.country) {
        setUserCountryCode(data.country.toUpperCase());
      }
      
      if (data.blocked) {
        setIsCountryBlocked(true);
      } else {
        setIsCountryBlocked(false);
      }
    } catch (err) {
      console.error("Country check error:", err);
    } finally {
      setIsCheckingCountry(false);
    }
  }, []);

  useEffect(() => {
    checkCountry();
  }, [checkCountry]);

  useEffect(() => {
    const handleCountryBlockChange = (event: CustomEvent) => {
      const { action, countryCode } = event.detail;
      
      if (userCountryCode && countryCode === userCountryCode) {
        if (action === 'blocked') {
          setIsCountryBlocked(true);
        } else if (action === 'unblocked') {
          setIsCountryBlocked(false);
        }
      }
    };
    
    window.addEventListener('countryBlockChanged', handleCountryBlockChange as EventListener);
    
    return () => {
      window.removeEventListener('countryBlockChanged', handleCountryBlockChange as EventListener);
    };
  }, [userCountryCode]);

  // Check ban status after auth completes
  const checkBanStatus = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      const tg = window.Telegram?.WebApp;
      if (tg?.initData) {
        headers['x-telegram-data'] = tg.initData;
      }

      const response = await fetch('/api/check-membership', {
        cache: 'no-store',
        headers,
      });
      const data = await response.json();

      if (data.banned) {
        setIsBanned(true);
        setBanReason(data.reason);
      }
    } catch (err) {
      console.error("Ban check error:", err);
    }
  }, []);

  useEffect(() => {
    // Don't wait for country check — run auth immediately in parallel
    if (isCountryBlocked) {
      // Let the country-blocked screen render instead of leaving the loading
      // fallback mounted indefinitely.
      setIsAuthenticating(false);
      return;
    }

    if (isDevMode) {
      console.log('Development mode: Skipping Telegram authentication');
      setTelegramId('dev-user-123');
      setIsAuthenticating(false);
      // Still check ban status in dev mode
      checkBanStatus();
      return;
    }
    
    const tg = window.Telegram?.WebApp;
    if (tg) {
      if (tg.initDataUnsafe?.user) {
        localStorage.setItem("tg_user", JSON.stringify(tg.initDataUnsafe.user));
        setTelegramId(tg.initDataUnsafe.user.id.toString());
      }
      
      if (tg.initDataUnsafe?.start_param) {
        localStorage.setItem("tg_start_param", tg.initDataUnsafe.start_param);
      }
      
      const { deviceId, fingerprint } = setupDeviceTracking();
      
      const headers: Record<string, string> = { 
        "Content-Type": "application/json",
        "x-device-id": deviceId,
        "x-device-fingerprint": JSON.stringify(fingerprint)
      };
      let body: any = {};
      let userTelegramId: string | null = null;
      
      const startParam = tg.initDataUnsafe?.start_param || localStorage.getItem("tg_start_param");
      
      if (tg.initData) {
        body = { initData: tg.initData };
        if (startParam) {
          body.startParam = startParam;
        }
        if (tg.initDataUnsafe?.user?.id) {
          userTelegramId = tg.initDataUnsafe.user.id.toString();
        }
      } else {
        const cachedUser = localStorage.getItem("tg_user");
        if (cachedUser) {
          try {
            const user = JSON.parse(cachedUser);
            headers["x-user-id"] = user.id.toString();
            userTelegramId = user.id.toString();
            if (startParam) {
              body.startParam = startParam;
            }
          } catch {}
        }
      }
      
      const authController = new AbortController();
      const authTimeout = window.setTimeout(() => authController.abort(), 12_000);
      fetch("/api/auth/telegram", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: authController.signal,
      })
        .then(res => res.json())
        .then(data => {
          if (data.referralProcessed) {
            localStorage.removeItem("tg_start_param");
          }
          if (data.banned) {
            setIsBanned(true);
            setBanReason(data.reason);
            setIsAuthenticating(false);
          } else if (userTelegramId) {
            setTelegramId(userTelegramId);
            setIsAuthenticating(false);
            // Now check ban status
            checkBanStatus();
          } else {
            setIsAuthenticating(false);
          }
        })
        .catch((error) => {
          console.error("Telegram authentication request failed:", error);
          setIsAuthenticating(false);
        });
      return () => {
        window.clearTimeout(authTimeout);
        authController.abort();
      };
    } else {
      setIsAuthenticating(false);
    }
  }, [isDevMode, isCountryBlocked, checkBanStatus]);

  if (isBanned) {
    return <BanScreen reason={banReason} />;
  }

  if (isAuthenticating) {
    // Keep the loading screen visible until the app is actually ready.
    // Returning null here would leave an empty (black) root between the
    // Turnstile splash finishing and Telegram auth completing.
    return <LoadingFallback />;
  }

  if (isCountryBlocked) {
    return <CountryBlockedScreen />;
  }

  if (!telegramId && !isDevMode) {
    return (
      <div className="fixed inset-0 z-[9999] bg-black flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <div className="w-20 h-20 mx-auto mb-8 rounded-full border-2 border-white/20 flex items-center justify-center">
            <svg className="w-10 h-10 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
            </svg>
          </div>
          <h1 className="text-2xl font-semibold text-white mb-4 tracking-tight">Open in Telegram</h1>
          <p className="text-white/60 text-base leading-relaxed">
            Please open this app from Telegram to continue.
          </p>
        </div>
      </div>
    );
  }

  const manifestUrl = `${window.location.origin}/tonconnect-manifest.json`;

  // Detect if running inside Telegram Mini App
  const isTelegramEnv = typeof window !== 'undefined' && !!(window as any).Telegram?.WebApp?.initData;

  return (
    <TonConnectUIProvider
      manifestUrl={manifestUrl}
      actionsConfiguration={{
        // In Telegram Mini App, tell wallets to return to the actual Mini App URL.
        returnStrategy: (isTelegramEnv ? 'tgback' : 'back') as any,
      }}
      uiPreferences={{
        theme: 'DARK' as any,
      }}
    >
      <QueryClientProvider client={queryClient}>
        <LanguageProvider>
          <TooltipProvider>
            <AppContent />
          </TooltipProvider>
        </LanguageProvider>
      </QueryClientProvider>
    </TonConnectUIProvider>
  );
}

export default App;
