import { useState, useRef, useEffect, memo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, Play, Zap } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { showNotification } from "@/components/AppNotification";
import { useAdSession } from "@/hooks/useAdSession";
import { useLanguage } from "@/hooks/useLanguage";
import { useAdFlow } from "@/hooks/useAdFlow";
import { cancelRegisteredAdSession, confirmProviderCompletion, postWithAdVerification } from "@/lib/adRewardClaim";

interface AdWatchingSectionProps {
  user: any;
  hideTitle?: boolean;
  sectionTitle?: string;
  subtitle?: string;
}

// Provider cards are controlled by Admin settings and only render when the
// corresponding provider is configured. This keeps the UI in sync with the
// runtime ad flow instead of showing cards that can never open an ad.
const AD_CARDS = [
  { id: 0, adType: "adsgram", title: "AdsGram", accentColor: "#3b82f6", logo: "/adsgram-logo.jpg" },
  { id: 1, adType: "monetag", title: "MonetaG", accentColor: "#3b82f6", logo: "/monetag-logo.jpg" },
  { id: 2, adType: "gigapub", title: "Gigapub", accentColor: "#3b82f6", logo: "/gigapub-logo.jpg" },
  { id: 3, adType: "uslads",  title: "USL Ads", accentColor: "#3b82f6", logo: "/usl-logo.jpg" },
];

function AdWatchingSection({ user, hideTitle, sectionTitle = "Watch Ads", subtitle }: AdWatchingSectionProps) {
  const queryClient = useQueryClient();
  const { startSession, endSession, cancelSession, waitForForeground } = useAdSession();
  const { t } = useLanguage();
  const { showMonetagAd, showGigaPubAd, showUSLAd } = useAdFlow();

  const { data: appConfig } = useQuery<any>({
    queryKey: ['/api/config/app'],
    staleTime: 5 * 60_000,
  });

  const [activeIndex,    setActiveIndex]    = useState(0);
  const [isShowingAds,   setIsShowingAds]   = useState(false);
  const [loadingAdType, setLoadingAdType] = useState<string | null>(null);
  const [currentAdStep,  setCurrentAdStep]  = useState<"idle" | "loading" | "verifying">("idle");

  const sessionRewardedRef = useRef(false);
  const currentAdTypeRef   = useRef<string>("monetag");

  const { data: appSettings } = useQuery({
    queryKey: ["/api/app-settings"],
    queryFn: async () => {
      const r = await apiRequest("GET", "/api/app-settings");
      return r.json();
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const watchAdMutation = useMutation({
    mutationFn: async (payload: {
      adType: string; sessionId: string;
      backgroundDuration: number; backgroundEntered: boolean; sessionStart: number;
    }) => {
      return postWithAdVerification("/api/ads/watch", payload);
    },
    onSuccess: (data: any) => {
      const rewardUsd = Number(data?.rewardUSD ?? 0);
      const adType = currentAdTypeRef.current;

      queryClient.setQueryData(["/api/auth/user"], (old: any) => {
        if (!old) return old;
        const updates: any = {
          usdBalance: data?.newUsdBalance !== undefined ? String(data.newUsdBalance) : old.usdBalance,
        };
        if      (adType === "adsgram") updates.adsWatchedToday = data?.adType === "adsgram" && data?.adTypeWatchedToday !== undefined ? data.adTypeWatchedToday : (old.adsWatchedToday || 0) + 1;
        else if (adType === "monetag") updates.monetagAdsWatchedToday = data?.adType === "monetag" && data?.adTypeWatchedToday !== undefined ? data.adTypeWatchedToday : (old.monetagAdsWatchedToday || 0) + 1;
        else if (adType === "gigapub") updates.gigapubAdsWatchedToday = data?.adType === "gigapub" && data?.adTypeWatchedToday !== undefined ? data.adTypeWatchedToday : (old.gigapubAdsWatchedToday || 0) + 1;
        else if (adType === "uslads")  updates.usladsAdsWatchedToday  = data?.adType === "uslads" && data?.adTypeWatchedToday !== undefined ? data.adTypeWatchedToday : (old.usladsAdsWatchedToday || 0) + 1;
        return { ...old, ...updates };
      });

      showNotification("Ad complete", "success", rewardUsd);

      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/user/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/daily-bonus/status"] });
    },
    onError: (error: any) => {
      sessionRewardedRef.current = false;
      const message = error?.message || "Failed to claim reward";
      showNotification(message, "error");
    },
  });

  const showAdsgramAd = (): Promise<{ success: boolean; unavailable: boolean }> =>
    new Promise((resolve) => {
      const blockId = appConfig?.adsgramRewardBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID || '';
      if (!blockId) { resolve({ success: false, unavailable: true }); return; }
      const startedAt = Date.now();
      const tryShow = () => {
        if (window.Adsgram) {
          window.Adsgram.init({ blockId }).show()
            .then((result: any) => resolve({ success: result?.done !== false && result?.error !== true, unavailable: false }))
            .catch(() => resolve({ success: false, unavailable: false }));
          return;
        }
        if (Date.now() - startedAt >= 10_000) { resolve({ success: false, unavailable: true }); return; }
        window.setTimeout(tryShow, 200);
      };
      tryShow();
    });

  const visibleCards = appSettings === undefined || appConfig === undefined
    ? []
    : AD_CARDS.filter((card) => {
        const enabled = appSettings?.[`${card.adType}Enabled`] !== false;
        if (!enabled) return false;
        if (card.adType === 'adsgram') return true;
        if (card.adType === 'monetag') return true;
        // Keep these provider cards visible even before credentials are added,
        // so users can see all available ad networks. The action remains
        // disabled until the provider is configured.
        if (card.adType === 'gigapub' || card.adType === 'uslads') return true;
        return false;
      });

  const isProviderConfigured = (adType: string) => {
    if (adType === 'adsgram') return Boolean(appConfig?.adsgramRewardBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID);
    if (adType === 'gigapub') return Boolean(appConfig?.gigapubScriptId || import.meta.env.VITE_GIGAPUB_SCRIPT_ID || '5883');
    // Keep the USL card actionable so a missing secret never appears as a
    // misleading "SETUP NEEDED" state. The SDK call reports a clear error if
    // the deployment has not supplied the real TowerAds API key yet.
    if (adType === 'uslads') return Boolean(
      appConfig?.uslAdsPlacementId || import.meta.env.VITE_USL_ADS_PLACEMENT_ID || 'plc_992db36dbed33f7c',
    );
    return true;
  };

  useEffect(() => {
    if (visibleCards.length > 0 && activeIndex >= visibleCards.length) {
      setActiveIndex(0);
    }
  }, [visibleCards.length, activeIndex]);

  const runAdFlowForCard = async (cardId: number) => {
    if (isShowingAds) return;
    const card = visibleCards.find(c => c.id === cardId);
    if (!card) {
      showNotification("This ad provider is not available right now", "error");
      return;
    }
    setIsShowingAds(true);
    setLoadingAdType(card.adType);
    sessionRewardedRef.current = false;
    currentAdTypeRef.current = card.adType;

    let sessionId: string | null = null;
    let providerCompleted = false;
    try {
      sessionId = startSession();
      setCurrentAdStep("loading");
      const regRes = await apiRequest("POST", "/api/ads/register-session", {
        sessionId,
        adType: card.adType,
        context: "ads_watch",
      });
      if (!regRes.ok) {
        const details = await regRes.json().catch(() => ({}));
        cancelSession();
        showNotification(details?.message || "Could not start the ad. Please try again.", "error");
        return;
      }
      let result: { success: boolean; unavailable: boolean };

      if (card.adType === "adsgram") {
        result = await showAdsgramAd();
      } else if (card.adType === "monetag") {
        const r = await showMonetagAd(sessionId, "ads_watch");
        result  = { success: r.success, unavailable: r.unavailable };
      } else if (card.adType === "gigapub") {
        result = await showGigaPubAd();
      } else if (card.adType === "uslads") {
        result = await showUSLAd();
      } else {
        result = { success: false, unavailable: true };
      }

      if (result.unavailable) {
        await cancelRegisteredAdSession(sessionId);
        cancelSession();
        showNotification("Ads not available", "error");
        return;
      }
      if (!result.success) {
        await cancelRegisteredAdSession(sessionId);
        cancelSession();
        showNotification(card.adType === "uslads"
          ? "USL Ads API key is missing. Add VITE_USL_ADS_API_KEY in deployment settings."
          : "Please watch the ad completely to claim your reward.", "error");
        return;
      }
      if (card.adType === "gigapub" || card.adType === "uslads") {
        await confirmProviderCompletion(sessionId, card.adType);
      }
      providerCompleted = true;

      setCurrentAdStep("verifying");
      if (card.adType === "monetag" || card.adType === "gigapub") await waitForForeground();
      if (card.adType === "monetag") {
        const session = endSession();
        if (session.totalDuration < 5_000 || ((session.backgroundEntered || session.backgroundDuration > 0) && session.backgroundDuration < 5_000)) {
          await cancelRegisteredAdSession(sessionId);
          showNotification("Return after at least five seconds to earn the ad reward.", "error");
          return;
        }
        if (!sessionRewardedRef.current) {
          sessionRewardedRef.current = true;
          await watchAdMutation.mutateAsync({ adType: card.adType, sessionId: session.sessionId, backgroundDuration: session.backgroundDuration, backgroundEntered: session.backgroundEntered, sessionStart: session.sessionStart });
        }
        return;
      }

      const session = endSession();
      if (!sessionRewardedRef.current) {
        sessionRewardedRef.current = true;
        await watchAdMutation.mutateAsync({
          adType:             card.adType,
          sessionId:          session.sessionId,
          backgroundDuration: session.backgroundDuration,
          backgroundEntered:  session.backgroundEntered,
          sessionStart:       session.sessionStart,
        });
      }
    } catch (error: any) {
      if (!providerCompleted && sessionId) await cancelRegisteredAdSession(sessionId);
      cancelSession();
      if (!providerCompleted) {
        showNotification(error?.message || "Could not verify the ad completion. Please try again.", "error");
      }
    } finally {
      setCurrentAdStep("idle");
      setLoadingAdType(null);
      setIsShowingAds(false);
    }
  };

  const handleStartEarning = (cardId: number) => {
    const card      = visibleCards.find(c => c.id === cardId);
    if (!card) return;
    const cardIndex = visibleCards.indexOf(card);
    if (isShowingAds || isCardLimitReached(card.adType)) return;
    if (cardIndex !== activeIndex) { setActiveIndex(cardIndex); return; }
    runAdFlowForCard(cardId);
  };

  const getCardWatched = (adType: string): number => {
    if (adType === "adsgram") return user?.adsWatchedToday || user?.adsWatched || 0;
    if (adType === "monetag") return user?.monetagAdsWatchedToday || 0;
    if (adType === "gigapub") return user?.gigapubAdsWatchedToday || 0;
    if (adType === "uslads")  return user?.usladsAdsWatchedToday  || 0;
    return 0;
  };

  const getCardLimit = (adType: string): number => {
    if (adType === "adsgram") return appSettings?.adsgramAdLimit ?? 40;
    if (adType === "monetag") return appSettings?.monetagAdLimit ?? 10;
    if (adType === "gigapub") return appSettings?.gigapubAdLimit ?? 10;
    if (adType === "uslads")  return appSettings?.usladsAdLimit  ?? 10;
    return 10;
  };

	  const getCardReward = (adType: string): number => {
	    if (adType === "adsgram") return appSettings?.adsgramRewardPerAd ?? appSettings?.rewardPerAd ?? 50;
	    if (adType === "monetag") return appSettings?.monetagRewardPerAd ?? 30;
	    if (adType === "gigapub") return appSettings?.gigapubRewardPerAd ?? 30;
	    if (adType === "uslads")  return appSettings?.usladsRewardPerAd  ?? 30;
	    return 30;
	  };

  const isCardLimitReached = (adType: string) =>
    getCardWatched(adType) >= getCardLimit(adType);
  const totalViewLimit = visibleCards.reduce((sum, card) => sum + getCardLimit(card.adType), 0);
  const totalViewsWatched = visibleCards.reduce((sum, card) => sum + getCardWatched(card.adType), 0);
  const viewProgress = totalViewLimit > 0 ? Math.min(100, (totalViewsWatched / totalViewLimit) * 100) : 0;

  return (
    <>
      <div data-ad-watching-section className={hideTitle ? "" : "mb-4"}>
        {!hideTitle && (
          <div className="mb-2 text-left">
            <h2 style={{ margin: 0, color: "#fff", fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: "-0.025em", textTransform: "uppercase" }}>
              {sectionTitle}
            </h2>
            {subtitle && <p className="m-0 mt-1 text-xs text-white/40">{subtitle}</p>}
          </div>
        )}

        <div className="select-none" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {visibleCards.map((card, index) => {
            const watched      = getCardWatched(card.adType);
            const limit        = getCardLimit(card.adType);
            const reward       = getCardReward(card.adType);
            const limitReached = isCardLimitReached(card.adType);
            const isLoading    = loadingAdType === card.adType;

            return (
              <div key={card.id}
                className="angular-page-card"
                style={{ width: "100%", boxSizing: "border-box", overflow: "hidden", background: "#1E1E26", border: "none", cursor: "pointer", boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}
                onClick={() => {
                  if (isShowingAds) return;
                  if (!isProviderConfigured(card.adType)) return;
                  if (index !== activeIndex) { setActiveIndex(index); return; }
                  handleStartEarning(card.id);
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px" }}>
                  <div className="angular-cut-control" style={{
                    width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                    overflow: "hidden", background: `${card.accentColor}18`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <img src={card.logo} alt="" aria-hidden="true" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 10, color: "rgba(255,255,255,0.42)", lineHeight: 1.3, marginBottom: 2 }}>
                      Sponsored by
                    </p>
                    <p className="text-white font-bold" style={{ fontSize: 13, lineHeight: 1.2 }}>
                      {card.title}
                    </p>
                  </div>

                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <p style={{ fontSize: 9, color: "rgba(255,255,255,0.38)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 2 }}>
                      Ad Limit
                    </p>
                    <span style={{ fontSize: 13, fontWeight: 800, color: limitReached ? "rgba(239,68,68,0.85)" : "rgba(255,255,255,0.75)" }}>
                      {watched}<span style={{ fontSize: 10, color: "rgba(255,255,255,0.38)", fontWeight: 500 }}>/{limit}</span>
                    </span>
                  </div>
                </div>

                {card.adType === "monetag" ? (
                  <>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "14px 16px 10px", textAlign: "center" }}>
                      <div style={{ width: 96, height: 96, border: "5px solid #7449eb", borderRadius: "50%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxSizing: "border-box", boxShadow: "0 0 0 7px rgba(116,73,235,0.08)" }}>
                        <strong style={{ color: "#fff", fontSize: 34, lineHeight: 1, fontWeight: 900 }}>5</strong>
                        <span style={{ marginTop: 3, color: "rgba(255,255,255,0.66)", fontSize: 12, lineHeight: 1, fontWeight: 700 }}>sec min</span>
                      </div>
                      <h3 style={{ margin: "16px 0 0", color: "#f5f5f7", fontSize: 18, lineHeight: 1.25, fontWeight: 850 }}>Watch until the timer ends</h3>
                      <p style={{ maxWidth: 360, margin: "5px 0 12px", color: "rgba(255,255,255,0.58)", fontSize: 13, lineHeight: 1.45 }}>
                        Finish the ad and its timer before coming back here. A minimum 5-second session is required.
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isShowingAds || limitReached || !isProviderConfigured(card.adType)) return;
                          runAdFlowForCard(card.id);
                        }}
                        disabled={isLoading || isShowingAds || limitReached || !isProviderConfigured(card.adType)}
                        style={{ width: "100%", minHeight: 58, padding: "7px 9px 7px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, border: 0, borderRadius: 999, background: "#f7f7f9", color: "#151519", fontSize: 17, fontWeight: 850, textAlign: "left", cursor: isLoading || isShowingAds || limitReached ? "not-allowed" : "pointer", opacity: isShowingAds || limitReached ? 0.55 : 1 }}
                      >
                        <span>{isLoading ? "Opening ad…" : limitReached ? "Limit reached" : "Watch Monetag ad"}</span>
                        <span style={{ width: 42, height: 42, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: "50%", background: "linear-gradient(135deg,#7b36d8,#e23a87)", color: "#fff" }}>
                          {isLoading ? <span style={{ width: 18, height: 18, border: "2px solid rgba(255,255,255,.4)", borderTopColor: "#fff", borderRadius: "50%", animation: "spin .8s linear infinite" }} /> : <Play size={21} fill="currentColor" />}
                        </span>
                      </button>
                    </div>
                    <div style={{ margin: "0 14px 14px", padding: "7px 13px 9px", borderTop: "1px solid rgba(255,255,255,0.09)" }}>
                      <h4 style={{ margin: "5px 0 4px", color: "#f5f5f7", fontSize: 15, lineHeight: 1.2, fontWeight: 850 }}>Pay per view</h4>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 34, gap: 8, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                        <span style={{ color: "rgba(255,255,255,0.58)", fontSize: 13 }}>Rate per view</span>
                        <span style={{ color: "#f5f5f7", fontSize: 13, fontWeight: 750, fontVariantNumeric: "tabular-nums" }}>${reward.toFixed(5)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 34, gap: 8, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                        <span style={{ display: "flex", alignItems: "center", gap: 7, color: "rgba(255,255,255,0.55)", fontSize: 13 }}><Zap size={15} />No income boost active</span>
                        <button type="button" onClick={(e) => { e.stopPropagation(); showNotification("Income boost purchases aren't available yet.", "error"); }} style={{ border: 0, padding: "4px 0 4px 8px", background: "transparent", color: "#b794ff", fontSize: 13, fontWeight: 850, cursor: "pointer" }}>Buy</button>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 38, gap: 8, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                        <strong style={{ color: "#f5f5f7", fontSize: 15, fontWeight: 850 }}>Total per view</strong>
                        <strong style={{ color: "#f5f5f7", fontSize: 15, fontWeight: 850, fontVariantNumeric: "tabular-nums" }}>${reward.toFixed(5)}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 34, gap: 8 }}>
                        <span style={{ color: "rgba(255,255,255,0.58)", fontSize: 13 }}>Tickets per view</span>
                        <strong style={{ color: "#e879b9", fontSize: 13, fontWeight: 850 }}>+15</strong>
                      </div>
                      <p style={{ margin: "3px 0 0", color: "rgba(255,255,255,0.55)", fontSize: 11, lineHeight: 1.45 }}>
                        The rate is set for your account by the country of registration. An income boost raises the dollar pay; tickets stay the same.
                      </p>
                    </div>
                  </>
                ) : (
                  <div style={{ padding: "0 12px 12px", display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 9, color: "rgba(255,255,255,0.38)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 3 }}>Reward</p>
                      <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#f4ce48" }}>${reward.toFixed(4)}</span>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isShowingAds) return;
                        if (!isProviderConfigured(card.adType)) return;
                        if (index !== activeIndex) { setActiveIndex(index); return; }
                        handleStartEarning(card.id);
                      }}
                      disabled={isLoading || limitReached || !isProviderConfigured(card.adType)}
                      className="angular-cut-control"
                      style={{ height: 38, boxSizing: "border-box", padding: "0 16px", borderRadius: 12, minWidth: 92, fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer", letterSpacing: "0.02em", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center", background: limitReached || !isProviderConfigured(card.adType) ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #3d1580, #6b21a8)", color: limitReached || !isProviderConfigured(card.adType) ? "rgba(255,255,255,0.48)" : "#fff", transition: "opacity 0.2s" }}
                    >
                      {isLoading ? <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.35)", borderTopColor: "#fff", animation: "spin 0.8s linear infinite" }} aria-label="Loading" /> : limitReached ? "LIMIT" : !isProviderConfigured(card.adType) ? "SETUP NEEDED" : "Watch"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {visibleCards.length > 0 && (
            <section className="angular-page-card" aria-label="Views today" style={{ boxSizing: "border-box", padding: "17px 18px 20px", background: "#1E1E26", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 22, boxShadow: "0 6px 18px rgba(0,0,0,0.18)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <span className="angular-cut-control" style={{ width: 42, height: 42, display: "grid", placeItems: "center", flexShrink: 0, color: "#a9d7ff", background: "linear-gradient(145deg,#194f9c,#163a78)" }}><Eye size={22} /></span>
                <span style={{ color: "rgba(255,255,255,0.62)", fontSize: 16, fontWeight: 700 }}>Views today</span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 9, marginTop: 17 }}>
                <strong style={{ color: "#f7f7f8", fontSize: 38, lineHeight: 1, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{totalViewsWatched}</strong>
                <span style={{ color: "rgba(255,255,255,0.48)", fontSize: 18, fontWeight: 700 }}>of {totalViewLimit}</span>
              </div>
              <div role="progressbar" aria-label="Ad views today" aria-valuemin={0} aria-valuemax={totalViewLimit} aria-valuenow={Math.min(totalViewsWatched, totalViewLimit)} style={{ height: 6, marginTop: 13, overflow: "hidden", borderRadius: 999, background: "rgba(255,255,255,0.1)" }}>
                <div style={{ width: `${viewProgress}%`, height: "100%", borderRadius: 999, background: "linear-gradient(90deg,#8b5cf6,#d84bcb)" }} />
              </div>
            </section>
          )}
          {visibleCards.length === 0 && (
            <div className="angular-page-card" style={{ boxSizing: "border-box", background: "#1E1E26", border: "none", boxShadow: "0 5px 14px rgba(0,0,0,0.16)", padding: "20px 16px", textAlign: "center", color: "rgba(255,255,255,0.52)", fontSize: 13, fontWeight: 600 }}>
              Ads are temporarily unavailable. Please try again shortly.
            </div>
          )}
        </div>
      </div>


    </>
  );
}

export default memo(AdWatchingSection);
