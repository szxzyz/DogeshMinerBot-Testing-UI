import { useState, useRef, useEffect, memo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { AdsIcon } from "@/components/BottomNav";
import { showNotification } from "@/components/AppNotification";
import { useAdSession } from "@/hooks/useAdSession";
import { useLanguage } from "@/hooks/useLanguage";
import { useAdFlow } from "@/hooks/useAdFlow";
import { cancelRegisteredAdSession, confirmProviderCompletion, postWithAdVerification } from "@/lib/adRewardClaim";
import { Play, Tv } from "lucide-react";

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
  { id: 1, adType: "adsgram", title: "AdsGram", accentColor: "#2563eb" },
  { id: 2, adType: "monetag", title: "MonetaG", accentColor: "#3b82f6" },
  { id: 3, adType: "gigapub", title: "Gigapub", accentColor: "#3b82f6" },
  { id: 4, adType: "uslads",  title: "USL Ads", accentColor: "#3b82f6" },
];

function AdWatchingSection({ user, hideTitle, sectionTitle = "Watch Ads", subtitle }: AdWatchingSectionProps) {
  const queryClient = useQueryClient();
  const { startSession, endSession, cancelSession, waitForForeground, getSessionStart } = useAdSession();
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
  const currentAdTypeRef   = useRef<string>("adsgram");

  const { data: appSettings } = useQuery({
    queryKey: ["/api/app-settings"],
    queryFn: async () => {
      const r = await apiRequest("GET", "/api/app-settings");
      return r.json();
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const { data: missionStatus } = useQuery<any>({ queryKey: ["/api/missions/status"], retry: false });
  const adGoalProgress = Math.min(30, Math.max(0, Number(missionStatus?.ads30?.progress ?? user?.adsWatchedToday ?? 0)));
  const adGoalReward = Math.max(0, Number(missionStatus?.ads30?.reward ?? 0) || 0);
  const adGoalRewardConfigured = missionStatus?.ads30?.rewardConfigured === true;
  const adGoalClaimed = !!missionStatus?.ads30?.claimed;
  const adGoalReached = adGoalProgress >= 30;

  const watchAdMutation = useMutation({
    mutationFn: async (payload: {
      adType: string; sessionId: string;
      backgroundDuration: number; backgroundEntered: boolean; sessionStart: number;
    }) => {
      return postWithAdVerification("/api/ads/watch", payload);
    },
    onSuccess: (data: any) => {
      const rewardGems = data?.rewardGems || 0;
      const adType = currentAdTypeRef.current;

      queryClient.setQueryData(["/api/auth/user"], (old: any) => {
        if (!old) return old;
        const updates: any = {
          balance: data?.newBalance !== undefined ? String(data.newBalance) : old.balance,
        };
        if      (adType === "adsgram") updates.adsWatchedToday        = data?.adType === "adsgram" && data?.adTypeWatchedToday !== undefined ? data.adTypeWatchedToday : (old.adsWatchedToday || 0) + 1;
        else if (adType === "monetag") updates.monetagAdsWatchedToday = data?.adType === "monetag" && data?.adTypeWatchedToday !== undefined ? data.adTypeWatchedToday : (old.monetagAdsWatchedToday || 0) + 1;
        else if (adType === "gigapub") updates.gigapubAdsWatchedToday = data?.adType === "gigapub" && data?.adTypeWatchedToday !== undefined ? data.adTypeWatchedToday : (old.gigapubAdsWatchedToday || 0) + 1;
        else if (adType === "uslads")  updates.usladsAdsWatchedToday  = data?.adType === "uslads" && data?.adTypeWatchedToday !== undefined ? data.adTypeWatchedToday : (old.usladsAdsWatchedToday || 0) + 1;
        return { ...old, ...updates };
      });

      showNotification(
        <div className="text-white">
          <span className="font-semibold text-white">Ad Watch Successful — Earned {rewardGems} Gold</span>
        </div> as any,
        "success"
      );

      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/user/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
    },
    onError: (error: any) => {
      sessionRewardedRef.current = false;
      const message = error?.message || "Failed to claim reward";
      showNotification(message, "error");
    },
  });

  const adsGoalClaimMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/missions/ads-goal/claim", { goalType: "ads_30" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to claim ad goal reward");
      return data;
    },
    onSuccess: (data: any) => {
      showNotification(data.message || `You earned ${adGoalReward.toLocaleString()} Gold!`, "success");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
    },
    onError: (error: any) => showNotification(error?.message || "Failed to claim ad goal reward", "error"),
  });

  const showAdsgramAd = (): Promise<{ success: boolean; unavailable: boolean }> =>
    new Promise((resolve) => {
      const blockId = appConfig?.adsgramRewardBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID || '';
      if (!blockId) {
        resolve({ success: false, unavailable: true });
        return;
      }

      // AdsGram loads asynchronously in index.html. Wait briefly for the SDK
      // instead of treating a slow script load as an empty ad inventory.
      const startedAt = Date.now();
      const tryShow = () => {
        if (window.Adsgram) {
          window.Adsgram.init({ blockId })
            .show()
            .then((result: any) => resolve({
              // A resolved AdsGram rewarded promise means the ad was completed.
              // Keep an explicit guard for SDK versions that resolve with an
              // unfinished or error payload instead of rejecting.
              success: result?.done !== false && result?.error !== true,
              unavailable: false,
            }))
            .catch(() => resolve({ success: false, unavailable: false }));
          return;
        }
        if (Date.now() - startedAt >= 10_000) {
          resolve({ success: false, unavailable: true });
          return;
        }
        window.setTimeout(tryShow, 200);
      };
      tryShow();
    });

  const visibleCards = appSettings === undefined || appConfig === undefined
    ? []
    : AD_CARDS.filter((card) => {
        const enabled = appSettings?.[`${card.adType}Enabled`] !== false;
        if (!enabled) return false;
        if (card.adType === 'adsgram') return Boolean(appConfig?.adsgramRewardBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID);
        if (card.adType === 'monetag') return Boolean(appConfig?.monetagZoneId || import.meta.env.VITE_MONETAG_ZONE_ID || import.meta.env.MONETAG_ZONE_ID);
        // Keep these provider cards visible even before credentials are added,
        // so users can see all available ad networks. The action remains
        // disabled until the provider is configured.
        if (card.adType === 'gigapub' || card.adType === 'uslads') return true;
        return false;
      });

  const isProviderConfigured = (adType: string) => {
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
        showNotification(card.adType === "adsgram"
          ? "Please interact with ads."
          : card.adType === "uslads"
          ? "USL Ads API key is missing. Add VITE_USL_ADS_API_KEY in deployment settings."
          : "Please watch the ad completely to claim your reward.", "error");
        return;
      }
      if (card.adType === "adsgram" || card.adType === "gigapub" || card.adType === "uslads") {
        await confirmProviderCompletion(sessionId, card.adType);
      }
      providerCompleted = true;

      // Match GrabPenny: AdsGram/GigaPub can move the Mini App behind a native
      // overlay, so wait until Telegram returns before ending the lifecycle
      // session. This keeps the one-time background event in the claim payload.
      setCurrentAdStep("verifying");
      if (card.adType === "adsgram" || card.adType === "gigapub") {
        await waitForForeground();
      }
      // Give Monetag's native overlay/postback enough time to settle before
      // claiming, without exposing any extra UI instruction to the user.
      if (card.adType === "monetag" || card.adType === "gigapub" || card.adType === "uslads") {
        const remaining = 3_200 - (Date.now() - getSessionStart());
        if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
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

  const handleAdGoalAction = () => {
    if (adGoalReached && !adGoalClaimed) {
      if (!adGoalRewardConfigured) {
        showNotification("The 30-ad reward has not been configured by Admin yet.", "info");
        return;
      }
      adsGoalClaimMutation.mutate();
      return;
    }
    const card = visibleCards[activeIndex] || visibleCards[0];
    if (!card) {
      showNotification("Ads are temporarily unavailable. Please try again shortly.", "info");
      return;
    }
    runAdFlowForCard(card.id);
  };


  const getCardWatched = (adType: string): number => {
    if (adType === "adsgram") return user?.adsWatchedToday || 0;
    if (adType === "monetag") return user?.monetagAdsWatchedToday || 0;
    if (adType === "gigapub") return user?.gigapubAdsWatchedToday || 0;
    if (adType === "uslads")  return user?.usladsAdsWatchedToday  || 0;
    return 0;
  };

  const getCardLimit = (adType: string): number => {
    if (adType === "adsgram") return appSettings?.adsgramAdLimit ?? appSettings?.dailyAdLimit ?? 10;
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
          <div className="mb-3 text-left">
            <h2 className="text-[15px] font-extrabold text-white tracking-widest uppercase mb-0.5">
              {sectionTitle}
            </h2>
            {subtitle && <p className="m-0 mt-1 text-xs text-white/40">{subtitle}</p>}
          </div>
        )}

        <div style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", marginBottom: 10, background: "#1E1E26", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 44, height: 44, borderRadius: 15, flexShrink: 0, background: "linear-gradient(145deg, #f6c84f, #d99816)", display: "grid", placeItems: "center", position: "relative", boxShadow: "0 5px 12px rgba(230,170,35,0.22)" }}>
              <Tv size={23} color="#fff" strokeWidth={2.2} aria-hidden="true" />
              <Play size={8} color="#fff" fill="#fff" strokeWidth={1.5} aria-hidden="true" style={{ position: "absolute", top: 17, left: 19 }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>View 30 ads</div>
              <div style={{ color: "rgba(255,255,255,0.48)", fontSize: 11, lineHeight: 1.35, marginTop: 3 }}>Progress is saved until the end of the day</div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 5 }}>
                {adGoalRewardConfigured ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#f4ce48", fontSize: 15, fontWeight: 950, lineHeight: 1 }}>
                    <img src="/assets/gem-icon.png" alt="" aria-hidden="true" style={{ width: 18, height: 18, objectFit: "contain" }} />+{adGoalReward.toLocaleString()}
                  </span>
                ) : <span style={{ color: "rgba(255,255,255,0.42)", fontSize: 10, fontWeight: 600 }}>Reward not set in Admin</span>}
                <span style={{ color: "rgba(255,255,255,0.48)", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>{adGoalProgress}/30</span>
              </div>
              <div role="progressbar" aria-label="Daily ads watched" aria-valuemin={0} aria-valuemax={30} aria-valuenow={adGoalProgress} style={{ height: 5, marginTop: 7, overflow: "hidden", borderRadius: 99, background: "rgba(255,255,255,0.16)" }}>
                <div style={{ width: `${(adGoalProgress / 30) * 100}%`, height: "100%", borderRadius: 99, background: "#f4ce48", transition: "width 0.35s ease" }} />
              </div>
            </div>
            <button type="button" onClick={handleAdGoalAction} disabled={isShowingAds || adsGoalClaimMutation.isPending || adGoalClaimed || (adGoalReached && !adGoalRewardConfigured) || (!adGoalReached && visibleCards.length === 0)} style={{ background: adGoalClaimed || (adGoalReached && !adGoalRewardConfigured) ? "rgba(255,255,255,0.12)" : "#f4f3f8", color: adGoalClaimed || (adGoalReached && !adGoalRewardConfigured) ? "rgba(255,255,255,0.48)" : "#18181d", border: "none", minWidth: 74, height: 36, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isShowingAds || adsGoalClaimMutation.isPending || adGoalClaimed || (adGoalReached && !adGoalRewardConfigured) ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>
              {adsGoalClaimMutation.isPending ? "..." : adGoalClaimed ? "DONE" : adGoalReached ? adGoalRewardConfigured ? "CLAIM" : "NOT SET" : isShowingAds ? "..." : "WATCH"}
            </button>
          </div>
        </div>

        <div className="select-none" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {visibleCards.map((card, index) => {
            const watched      = getCardWatched(card.adType);
            const limit        = getCardLimit(card.adType);
	            const reward       = getCardReward(card.adType);
	            const limitReached = isCardLimitReached(card.adType);
            const isLoading    = loadingAdType === card.adType;

            return (
              <div key={card.id}
                style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", borderRadius: 18, overflow: "hidden", background: "#1E1E26", border: "1px solid rgba(255,255,255,0.08)", cursor: "pointer", boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}
                onClick={() => {
                  if (isShowingAds) return;
                  if (!isProviderConfigured(card.adType)) return;
                  if (index !== activeIndex) { setActiveIndex(index); return; }
                  handleStartEarning(card.id);
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: 15, flexShrink: 0,
                    overflow: "hidden", background: `${card.accentColor}18`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <AdsIcon active={false} c={card.accentColor} />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="text-white font-bold" style={{ fontSize: 15, lineHeight: 1.2 }}>
                      {card.title}
                    </p>
                    <p style={{ fontSize: 11, color: "rgba(255,255,255,0.48)", lineHeight: 1.3, marginTop: 3 }}>
                      Daily limit · {watched}/{limit}
                    </p>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#f4ce48", fontSize: 15, fontWeight: 950, lineHeight: 1, marginTop: 5 }}>
                      <img src="/assets/gem-icon.png" alt="" aria-hidden="true" style={{ width: 18, height: 18, objectFit: "contain" }} />+{reward.toLocaleString()}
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
                    style={{
                      height: 36, boxSizing: "border-box", padding: "0 8px", borderRadius: 20, minWidth: isProviderConfigured(card.adType) ? 74 : 92,
                      fontSize: 11, fontWeight: 850, border: "none", cursor: "pointer",
                      letterSpacing: "0.02em", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center",
                      background: limitReached || !isProviderConfigured(card.adType) ? "rgba(255,255,255,0.12)" : "#f4f3f8",
                      color:      limitReached || !isProviderConfigured(card.adType) ? "rgba(255,255,255,0.48)" : "#18181d",
                      transition: "opacity 0.2s",
                    }}
                  >
                    {isLoading ? (
                      <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.35)", borderTopColor: "#fff", animation: "spin 0.8s linear infinite" }} aria-label="Loading" />
                    ) : limitReached ? "LIMIT" : !isProviderConfigured(card.adType) ? "SETUP NEEDED" : "GET Gold"}
                  </button>
                </div>
              </div>
            );
          })}
          {visibleCards.length === 0 && (
            <div style={{ boxSizing: "border-box", borderRadius: 18, background: "#1E1E26", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "0 5px 14px rgba(0,0,0,0.16)", padding: "11px 12px", textAlign: "center", color: "rgba(255,255,255,0.52)", fontSize: 12, fontWeight: 600 }}>
              Ads are temporarily unavailable. Please try again shortly.
            </div>
          )}
        </div>
      </div>


    </>
  );
}

export default memo(AdWatchingSection);
