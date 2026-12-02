import { useState, useRef, useEffect, memo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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

                <div style={{ padding: "0 12px 12px", display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 9, color: "rgba(255,255,255,0.38)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 3 }}>
                      Reward
                    </p>
                    <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#f4ce48" }}>
                      ${reward.toFixed(4)}
                    </span>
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
                    style={{
                      height: 38, boxSizing: "border-box", padding: "0 16px", borderRadius: 12, minWidth: 92,
                      fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer",
                      letterSpacing: "0.02em", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center",
                      background: limitReached || !isProviderConfigured(card.adType) ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #3d1580, #6b21a8)",
                      color:      limitReached || !isProviderConfigured(card.adType) ? "rgba(255,255,255,0.48)" : "#fff",
                      transition: "opacity 0.2s",
                    }}
                  >
                    {isLoading ? (
                      <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.35)", borderTopColor: "#fff", animation: "spin 0.8s linear infinite" }} aria-label="Loading" />
                    ) : limitReached ? "LIMIT" : !isProviderConfigured(card.adType) ? "SETUP NEEDED" : "Watch"}
                  </button>
                </div>
                {card.adType === "monetag" && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{ margin: "0 12px 13px", padding: "8px 11px 10px", border: "1px solid rgba(255,255,255,0.07)", background: "rgba(13,13,26,0.42)", display: "grid", gap: 0 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 34, borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                      <span style={{ fontSize: 12, color: "rgba(255,255,255,0.72)", fontWeight: 650 }}>No income boost active</span>
                      <button
                        type="button"
                        onClick={() => showNotification("Income boost purchases aren't available yet.", "error")}
                        style={{ border: 0, padding: "3px 0 3px 8px", background: "transparent", color: "#c084fc", fontSize: 13, fontWeight: 850, cursor: "pointer" }}
                      >
                        Buy
                      </button>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 32, borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                      <span style={{ fontSize: 12, color: "rgba(255,255,255,0.62)" }}>Total per view</span>
                      <span style={{ fontSize: 13, color: "#f4ce48", fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>${reward.toFixed(5)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 31 }}>
                      <span style={{ fontSize: 12, color: "rgba(255,255,255,0.62)" }}>Swag per view</span>
                      <span style={{ fontSize: 13, color: "#fff", fontWeight: 800 }}>+15</span>
                    </div>
                    <p style={{ margin: "6px 0 0", color: "rgba(255,255,255,0.42)", fontSize: 10, lineHeight: 1.45 }}>
                      The rate is set for your account by the country of registration. An income boost raises the dollar pay; Swag stay the same.
                    </p>
                  </div>
                )}
              </div>
            );
          })}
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
