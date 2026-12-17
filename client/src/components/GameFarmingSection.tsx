// Visual implementation copied from szxzyz/tone-bucket
// (client/src/components/GameFarmingSection.tsx). The layout, styles and
// animations are kept identical; only the data bindings and the claim action
// are adapted to DogeshMinerBot's existing auth/ads APIs so nothing is fake.
import { useState } from "react";
import { useLocation } from "wouter";
import {
  Compass,
  Gauge,
  HandCoins,
  Layers3,
  Loader2,
  ArrowUpFromLine,
  ShoppingCart,
  Timer,
  TrendingUp,
  Waves,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import DepositPopup from "@/components/DepositPopup";
import GameWithdrawPopup from "@/components/GameWithdrawPopup";
import { showNotification } from "@/components/AppNotification";
import { apiRequest } from "@/lib/queryClient";
import { useAdSession } from "@/hooks/useAdSession";
import { cancelRegisteredAdSession, postWithAdVerification } from "@/lib/adRewardClaim";

const formatGram = (value: number) => (Number.isFinite(value) ? value : 0).toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const formatGramSix = (value: number) => (Number.isFinite(value) ? value : 0).toFixed(6);
const formatCompact = (value: number) => {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(2)}K`;
  return value.toFixed(2);
};

const actionPill: React.CSSProperties = {
  minWidth: 0, height: 42, boxSizing: "border-box", padding: "0 10px", borderRadius: 12,
  background: "linear-gradient(145deg, #1a1c20 0%, #121317 100%)", color: "#fff", fontSize: 12,
  fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center",
  gap: 7, border: "none", boxShadow: "0 5px 14px rgba(0,0,0,.22)",
};

export default function GameFarmingSection() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { startSession, endSession, cancelSession } = useAdSession();
  const { data: user, isLoading } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 10_000, refetchInterval: 30_000 });
  const { data: appConfig } = useQuery<any>({ queryKey: ["/api/config/app"], retry: false, staleTime: 5 * 60_000 });
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], retry: false, staleTime: 30_000, refetchInterval: 60_000 });
  const [isShowingClaimAd, setIsShowingClaimAd] = useState(false);
  const [tokenTapped, setTokenTapped] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const currentLevel = Math.max(1, Number(user?.level ?? 1));
  const balance = Math.max(0, Number(user?.gramBalance ?? 0));
  const adsToday = Math.max(0, Number(user?.adsWatchedToday ?? 0));
  const adReward = Math.max(0, Number(appSettings?.adsgramRewardPerAd ?? 0));
  const adsgramBlockId = appConfig?.adsgramRewardBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID || "";

  const claimMutation = useMutation({
    mutationFn: async (proof: any) => postWithAdVerification("/api/ads/watch", proof),
    onSuccess: (data: any) => {
      showNotification(`${formatGram(Number(data?.rewardGRAM ?? 0))} GRAM claimed`, "success");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/user/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
    },
    onError: (error: any) => showNotification(error?.message || "Could not claim GRAM", "error"),
  });

  const showAdsgramAd = (): Promise<{ success: boolean; unavailable: boolean }> =>
    new Promise((resolve) => {
      const blockId = adsgramBlockId;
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

  const handleClaim = async () => {
    if (isShowingClaimAd || claimMutation.isPending || isLoading) return;
    setIsShowingClaimAd(true);
    let sessionId: string | null = null;
    let providerCompleted = false;

    try {
      if (!adsgramBlockId) throw new Error("AdsGram is not configured right now. Please try again later.");

      sessionId = startSession();
      const registration = await apiRequest("POST", "/api/ads/register-session", {
        sessionId,
        adType: "adsgram",
        context: "ads_watch",
      });
      if (!registration.ok) {
        const details = await registration.json().catch(() => ({}));
        throw new Error(details?.message || "Could not start the AdsGram ad. Please try again.");
      }

      const result = await showAdsgramAd();
      if (result.unavailable) throw new Error("AdsGram is unavailable right now. Please try again later.");
      if (!result.success) throw new Error("Please watch the AdsGram ad completely before claiming.");
      providerCompleted = true;

      const session = endSession();
      await claimMutation.mutateAsync({
        adType: "adsgram",
        sessionId: session.sessionId,
        backgroundDuration: session.backgroundDuration,
        backgroundEntered: session.backgroundEntered,
        sessionStart: session.sessionStart,
      });
    } catch (error: any) {
      if (sessionId && !providerCompleted) await cancelRegisteredAdSession(sessionId);
      cancelSession();
      showNotification(error?.message || "Could not verify AdsGram completion. Please try again.", "error");
    } finally {
      setIsShowingClaimAd(false);
    }
  };

  const tapToken = () => {
    setTokenTapped(true);
    setShowBurst(true);
    window.setTimeout(() => setTokenTapped(false), 520);
    window.setTimeout(() => setShowBurst(false), 700);
  };

  const stats = [
    { label: "Level", value: `L${currentLevel}`, color: "#60a5fa", icon: <Layers3 size={15} strokeWidth={2.4} /> },
    { label: "Yield", value: `${adReward.toFixed(2)} GRAM/ad`, color: "#86efac", icon: <TrendingUp size={15} strokeWidth={2.4} /> },
    { label: "Power", value: `${adsToday} ads`, color: "#fbbf24", icon: <Gauge size={15} strokeWidth={2.4} /> },
    { label: "Pool", value: `${formatCompact(balance)} GRAM`, color: "#c4b5fd", icon: <Waves size={15} strokeWidth={2.4} /> },
  ];

  const claimPending = claimMutation.isPending;
  const claimDisabled = isShowingClaimAd || claimPending || isLoading || !adsgramBlockId;

  return (
    <>
      <style>{`
        @keyframes axnFloat { 0%,100% { transform: translateY(0) rotate(-1deg) scale(1); } 50% { transform: translateY(-7px) rotate(1deg) scale(1.025); } }
        @keyframes axnGlow { 0%,100% { filter: drop-shadow(0 0 10px rgba(37,99,235,.78)) drop-shadow(0 0 24px rgba(37,99,235,.35)); } 50% { filter: drop-shadow(0 0 18px rgba(147,197,253,1)) drop-shadow(0 0 40px rgba(37,99,235,.68)); } }
        @keyframes axnTap { 0% { transform: scale(1); } 35% { transform: scale(.9) rotate(-4deg); } 70% { transform: scale(1.1) rotate(4deg); } 100% { transform: scale(1); } }
        .axn-token { animation: axnFloat 3.2s ease-in-out infinite, axnGlow 2.1s ease-in-out infinite; transition: transform .18s ease; }
        .axn-token.tapped { animation: axnTap .52s cubic-bezier(.2,.8,.25,1), axnGlow .52s ease-in-out; }
        @keyframes axnPoint { 0% { opacity: 1; transform: translate(-50%,-50%) translate(0,0) scale(.25); } 55% { opacity: 1; transform: translate(-50%,-50%) translate(var(--x),var(--y)) scale(1); } 100% { opacity: 0; transform: translate(-50%,-50%) translate(calc(var(--x) * 1.35),calc(var(--y) * 1.35)) scale(.15); } }
        .axn-point { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; border-radius: 999px; background: #93c5fd; box-shadow: 0 0 10px #60a5fa, 0 0 20px rgba(37,99,235,.85); animation: axnPoint .68s cubic-bezier(.2,.8,.25,1) forwards; pointer-events: none; }
      `}</style>
      <section aria-labelledby="mining-card-title" style={{ marginBottom: 18, color: "#fff" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
          {stats.slice(0, 2).map((stat) => (
            <div key={stat.label} style={{ ...actionPill, padding: "0 5px", gap: 4 }}>
              <span style={{ color: stat.color, display: "inline-flex", flexShrink: 0 }}>{stat.icon}</span>
              <span style={{ fontSize: 12, fontWeight: 900, whiteSpace: "nowrap" }}>{stat.label}</span>
              <span style={{ fontSize: 12, fontWeight: 900, opacity: .92, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{stat.value}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 44 }}>
          {stats.slice(2).map((stat) => (
            <div key={stat.label} style={{ ...actionPill, padding: "0 5px", gap: 4 }}>
              <span style={{ color: stat.color, display: "inline-flex", flexShrink: 0 }}>{stat.icon}</span>
              <span style={{ fontSize: 12, fontWeight: 900, whiteSpace: "nowrap" }}>{stat.label}</span>
              <span style={{ fontSize: 12, fontWeight: 900, opacity: .92, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{stat.value}</span>
            </div>
          ))}
        </div>

        <div onPointerDown={tapToken} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") tapToken(); }} role="button" tabIndex={0} aria-label="Tap GRAM token" style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", margin: "5px auto 22px", height: 164, cursor: "pointer" }}>
          <img className={tokenTapped ? "axn-token tapped" : "axn-token"} src="/assets/axionet-mining.webp" alt="GRAM mining token" style={{ width: 150, height: 150, objectFit: "contain" }} />
          {showBurst && <div aria-hidden="true">{[["-56px", "-42px"], ["0px", "-68px"], ["56px", "-42px"], ["68px", "8px"], ["-68px", "8px"], ["-42px", "54px"], ["42px", "54px"]].map(([x, y]) => <span key={`${x}-${y}`} className="axn-point" style={{ "--x": x, "--y": y } as React.CSSProperties} />)}</div>}
        </div>

        <div style={{ textAlign: "center", marginBottom: 16 }}>
          <div style={{ color: "rgba(255,255,255,.62)", fontSize: 12, fontWeight: 800, letterSpacing: ".04em", textTransform: "uppercase", marginBottom: 5 }}>Unclaimed reward</div>
          <div style={{ color: "#fff", fontSize: "clamp(22px, 7vw, 30px)", fontWeight: 900, lineHeight: 1, letterSpacing: ".01em" }}>{formatGramSix(adReward)} <span style={{ fontSize: 14, fontWeight: 800 }}>GRAM</span></div>
        </div>

        <button type="button" onClick={handleClaim} disabled={claimDisabled} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "calc(100% - 28px)", margin: "0 auto", height: 46, border: "none", borderRadius: 12, background: "linear-gradient(135deg, #2563eb, #3b82f6)", color: "#fff", fontWeight: 950, fontSize: 13, textTransform: "uppercase", letterSpacing: ".04em", cursor: claimDisabled ? "default" : "pointer", boxShadow: "0 8px 20px rgba(37,99,235,.28)", opacity: claimDisabled ? .62 : 1 }}>
          {isShowingClaimAd || claimPending
            ? <><Loader2 size={15} className="animate-spin" />{isShowingClaimAd ? "Opening AdsGram…" : "Claiming GRAM…"}</>
            : isLoading
              ? <><Loader2 size={15} className="animate-spin" />Loading your account…</>
              : !adsgramBlockId
                ? <><Timer size={16} />AdsGram unavailable</>
                : <><HandCoins size={17} />Watch Ad &amp; Claim {formatGram(adReward)} GRAM</>}
        </button>
        <div style={{ color: "rgba(255,255,255,.45)", textAlign: "center", fontSize: 10, fontWeight: 700, marginTop: 7 }}>
          {isLoading ? "Loading your account…" : !adsgramBlockId ? "AdsGram is not configured for this deployment." : "Complete one AdsGram rewarded ad for each mining claim."}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 16 }}>
          <button type="button" onClick={() => setLocation("/statistics")} style={{ ...actionPill, gridColumn: "1 / -1", height: 42, cursor: "pointer" }}><Compass size={17} color="#60a5fa" /> Explore Miners</button>
          <button type="button" onClick={() => setDepositOpen(true)} style={{ ...actionPill, height: 44, cursor: "pointer" }}><ShoppingCart size={17} color="#86efac" /> Buy AXN</button>
          <button type="button" onClick={() => setWithdrawOpen(true)} style={{ ...actionPill, height: 44, cursor: "pointer" }}><ArrowUpFromLine size={17} color="#fca5a5" /> Sell AXN</button>
        </div>
      </section>
      <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balance} />
    </>
  );
}
