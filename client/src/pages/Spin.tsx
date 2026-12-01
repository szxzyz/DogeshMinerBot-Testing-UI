import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Disc3, Gift, Loader2, Play, RotateCcw, Users, Zap } from "lucide-react";
import { useLocation } from "wouter";
import Layout from "@/components/Layout";
import { apiRequest } from "@/lib/queryClient";
import { showNotification } from "@/components/AppNotification";
import { useAdSession } from "@/hooks/useAdSession";
import { useAdFlow } from "@/hooks/useAdFlow";
import { cancelRegisteredAdSession, confirmProviderCompletion, postWithAdVerification } from "@/lib/adRewardClaim";

const COLORS = ["#7c3aed", "#4f46e5", "#9333ea", "#6d28d9", "#2563eb", "#8b5cf6", "#5b21b6"];
const MULTIPLIERS = [1, 5, 10, 50, 100];
const SLICE = 360 / 7;
const WHEEL_MS = 4300;

type Prize = { type: string; amount: number; label: string; oddsPercent: number };
type SpinStatus = { availableSpins: number; spinAdsWatched: number; maxAdsPerPeriod: number; prizes: Prize[]; nextResetAt: string };
type Provider = "adsgram" | "monetag" | "gigapub" | "uslads";

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function displayMoney(type: string, amount: number) {
  const value = amount.toFixed(10).replace(/\.?0+$/, "");
  if (type === "USD") return `$${value}`;
  if (type === "TON") return `${value} TON`;
  return `${amount} ${amount === 1 ? "spin" : "spins"}`;
}

export default function SpinPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [multiplier, setMultiplier] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [lastPrize, setLastPrize] = useState<string | null>(null);
  const [provider, setProvider] = useState<Provider>("adsgram");
  const [adBusy, setAdBusy] = useState(false);
  const [adStep, setAdStep] = useState<"idle" | "loading" | "verifying">("idle");
  const isSpinningRef = useRef(false);
  const autoRunningRef = useRef(false);
  const { startSession, endSession, cancelSession, waitForForeground, getSessionStart } = useAdSession();
  const { showMonetagAd, showGigaPubAd, showUSLAd } = useAdFlow();

  const { data: status } = useQuery<SpinStatus>({
    queryKey: ["/api/spin/status"],
    staleTime: 8_000,
    refetchInterval: 20_000,
  });
  const { data: appConfig } = useQuery<any>({ queryKey: ["/api/config/app"], staleTime: 5 * 60_000 });
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], staleTime: 30_000 });

  const providers = useMemo(() => {
    if (!appSettings || !appConfig) return [] as Provider[];
    const configured: Provider[] = [];
    if (appSettings.adsgramEnabled !== false && (appConfig.adsgramRewardBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID)) configured.push("adsgram");
    if (appSettings.monetagEnabled !== false && (appConfig.monetagZoneId || import.meta.env.VITE_MONETAG_ZONE_ID || import.meta.env.MONETAG_ZONE_ID)) configured.push("monetag");
    if (appSettings.gigapubEnabled !== false) configured.push("gigapub");
    if (appSettings.usladsEnabled !== false) configured.push("uslads");
    return configured;
  }, [appSettings, appConfig]);

  useEffect(() => {
    if (providers.length && !providers.includes(provider)) setProvider(providers[0]);
  }, [providers, provider]);

  const wheelBackground = useMemo(() => {
    const stops = COLORS.flatMap((color, index) => [`${color} ${index * SLICE}deg`, `${color} ${(index + 1) * SLICE}deg`]);
    return `conic-gradient(${stops.join(",")})`;
  }, []);

  const performSpin = async (notify = true): Promise<boolean> => {
    if (isSpinningRef.current) return false;
    isSpinningRef.current = true;
    setIsSpinning(true);
    setLastPrize(null);
    try {
      const requestId = crypto.randomUUID();
      const response = await apiRequest("POST", "/api/spin/use", { multiplier, requestId });
      const result = await response.json();
      if (!result?.success) throw new Error(result?.error || "Spin failed");
      queryClient.setQueryData(["/api/spin/status"], (old: any) => ({ ...old, availableSpins: result.availableSpins }));
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });

      if (Number.isInteger(result.prizeIndex) && result.prizeIndex >= 0) {
        const center = result.prizeIndex * SLICE + SLICE / 2;
        const targetMod = (360 - center + 360) % 360;
        setRotation((previous) => {
          const currentMod = ((previous % 360) + 360) % 360;
          const extra = (targetMod - currentMod + 360) % 360;
          return previous + 6 * 360 + extra;
        });
        await delay(WHEEL_MS + 120);
      } else {
        await delay(200);
      }
      setLastPrize(result.reward?.label || "Prize credited");
      if (notify) showNotification("Spin reward credited", "success", result.reward?.label);
      return true;
    } catch (error: any) {
      showNotification(error?.message || "Spin failed", "error");
      queryClient.invalidateQueries({ queryKey: ["/api/spin/status"] });
      return false;
    } finally {
      isSpinningRef.current = false;
      setIsSpinning(false);
    }
  };

  const toggleAuto = async () => {
    if (autoRunningRef.current) {
      autoRunningRef.current = false;
      setAutoRunning(false);
      return;
    }
    autoRunningRef.current = true;
    setAutoRunning(true);
    while (autoRunningRef.current) {
      const available = Number(queryClient.getQueryData<SpinStatus>(["/api/spin/status"])?.availableSpins || 0);
      if (available < multiplier) break;
      const completed = await performSpin(false);
      if (!completed) break;
    }
    autoRunningRef.current = false;
    setAutoRunning(false);
  };

  useEffect(() => () => { autoRunningRef.current = false; }, []);

  const showAdsgramAd = async () => {
    const blockId = appConfig?.adsgramRewardBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID || "";
    if (!blockId) return { success: false, unavailable: true };
    const startedAt = Date.now();
    while (!window.Adsgram && Date.now() - startedAt < 10_000) await delay(200);
    if (!window.Adsgram) return { success: false, unavailable: true };
    try {
      const result: any = await window.Adsgram.init({ blockId }).show();
      return { success: result?.done !== false && result?.error !== true, unavailable: false };
    } catch {
      return { success: false, unavailable: false };
    }
  };

  const watchSpinAd = async () => {
    if (adBusy || !provider) return;
    setAdBusy(true);
    setAdStep("loading");
    let sessionId: string | null = null;
    let providerCompleted = false;
    try {
      sessionId = startSession();
      const registered = await apiRequest("POST", "/api/ads/register-session", { sessionId, adType: provider, context: "spin_ad" });
      if (!registered.ok) throw new Error("Could not start this ad. Please try again.");

      let result: { success: boolean; unavailable: boolean };
      if (provider === "adsgram") {
        result = await showAdsgramAd();
      } else if (provider === "monetag") {
        const ad = await showMonetagAd(sessionId, "spin_ad");
        result = { success: ad.success && ad.watchedFully, unavailable: ad.unavailable };
      } else if (provider === "gigapub") {
        result = await showGigaPubAd();
      } else {
        result = await showUSLAd();
      }
      if (result.unavailable) throw new Error("No ad is available right now. Please try again later.");
      if (!result.success) throw new Error("Please complete the ad to earn your spin.");

      if (provider !== "monetag") await confirmProviderCompletion(sessionId, provider as Exclude<Provider, "monetag">);
      providerCompleted = true;
      setAdStep("verifying");
      if (provider === "adsgram" || provider === "gigapub") await waitForForeground();
      if (provider !== "adsgram") {
        const remaining = 3_200 - (Date.now() - getSessionStart());
        if (remaining > 0) await delay(remaining);
      }
      const session = endSession();
      const reward: any = await postWithAdVerification("/api/spin/adwatch", {
        sessionId: session.sessionId,
        backgroundDuration: session.backgroundDuration,
        backgroundEntered: session.backgroundEntered,
        sessionStart: session.sessionStart,
      });
      if (reward.pending) throw new Error("Waiting for the ad network to verify this view. Please try again shortly.");
      queryClient.setQueryData(["/api/spin/status"], (old: any) => ({
        ...old,
        availableSpins: reward.availableSpins,
        spinAdsWatched: reward.adsWatched,
      }));
      showNotification("Spin earned from verified ad", "success");
    } catch (error: any) {
      if (!providerCompleted && sessionId) await cancelRegisteredAdSession(sessionId);
      cancelSession();
      showNotification(error?.message || "Ad could not be verified", "error");
    } finally {
      setAdBusy(false);
      setAdStep("idle");
    }
  };

  const availableSpins = Number(status?.availableSpins || 0);
  const canSpin = availableSpins >= multiplier;

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-3 pb-28 text-white">
        <button type="button" onClick={() => setLocation("/")} aria-label="Back home" className="mb-4 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-white/75" style={{ background: "rgba(255,255,255,.07)" }}>
          <ArrowLeft size={17} /> Home
        </button>

        <header className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h1 className="m-0 text-[28px] font-black leading-tight tracking-tight">Spin &amp; win</h1>
            <p className="mt-1 text-sm text-white/60">Every spin is a prize</p>
          </div>
          <div className="rounded-2xl px-4 py-2 text-right" style={{ background: "linear-gradient(140deg,#3d1580,#6b21a8)", boxShadow: "0 8px 20px rgba(0,0,0,.25)" }}>
            <div className="text-[10px] font-extrabold uppercase tracking-[.14em] text-white/65">Spins</div>
            <div className="text-2xl font-black tabular-nums">{status ? availableSpins : "—"}</div>
          </div>
        </header>

        <section aria-label="Wheel of Fortune" className="mb-5 rounded-[28px] p-4" style={{ background: "linear-gradient(145deg,rgba(45,24,78,.95),rgba(20,13,39,.97))", boxShadow: "0 14px 34px rgba(0,0,0,.3)" }}>
          <div className="relative mx-auto mb-4" style={{ width: "min(82vw, 330px)", aspectRatio: "1" }}>
            <div className="absolute left-1/2 top-[-6px] z-20 -translate-x-1/2" style={{ width: 0, height: 0, borderLeft: "15px solid transparent", borderRight: "15px solid transparent", borderTop: "28px solid #f5d0fe", filter: "drop-shadow(0 3px 4px rgba(0,0,0,.5))" }} />
            <div className="absolute inset-0 rounded-full p-[9px]" style={{ background: "linear-gradient(145deg,#f0abfc,#7c3aed 45%,#2e1065)", boxShadow: "0 0 0 2px rgba(255,255,255,.15),0 14px 28px rgba(0,0,0,.45)" }}>
              <div
                className="relative h-full w-full rounded-full"
                style={{ background: wheelBackground, transform: `rotate(${rotation}deg)`, transition: isSpinning ? `transform ${WHEEL_MS}ms cubic-bezier(.08,.75,.12,1)` : "none", boxShadow: "inset 0 0 0 2px rgba(255,255,255,.45), inset 0 0 30px rgba(0,0,0,.32)" }}
              >
                {status?.prizes?.map((prize, index) => {
                  const angle = index * SLICE + SLICE / 2;
                  return <div key={`${prize.label}-${index}`} className="absolute left-1/2 top-1/2 flex w-[75px] -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" style={{ transform: `translate(-50%,-50%) rotate(${angle}deg) translateY(-91px) rotate(${-angle}deg)` }}>
                    <span className="rounded-md px-1 py-[3px] text-[9px] font-black leading-tight text-white" style={{ background: "rgba(13,9,28,.58)", textShadow: "0 1px 3px #000" }}>{prize.label}</span>
                  </div>;
                })}
                <div className="absolute left-1/2 top-1/2 z-10 grid h-[58px] w-[58px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-white/70" style={{ background: "radial-gradient(circle at 35% 25%,#a78bfa,#4c1d95 70%)", boxShadow: "0 5px 12px rgba(0,0,0,.45)" }}>
                  <Disc3 size={28} strokeWidth={2.3} />
                </div>
              </div>
              <div className="pointer-events-none absolute inset-[9px] rounded-full" style={{ background: `repeating-conic-gradient(from 0deg, transparent 0deg ${SLICE - 0.6}deg, rgba(255,255,255,.72) ${SLICE - 0.6}deg ${SLICE}deg)` }} />
            </div>
          </div>

          {lastPrize && <div role="status" className="mb-3 rounded-xl px-3 py-2 text-center text-sm font-black text-fuchsia-100" style={{ background: "rgba(126,34,206,.28)" }}>You won {lastPrize}</div>}
          <div className="mb-3 flex flex-wrap justify-center gap-2" aria-label="Bet multiplier">
            {MULTIPLIERS.map((value) => (
              <button key={value} type="button" aria-pressed={multiplier === value} disabled={isSpinning || autoRunning} onClick={() => setMultiplier(value)} className="rounded-xl px-3 py-2 text-sm font-black transition-transform active:scale-95 disabled:opacity-50" style={{ background: multiplier === value ? "linear-gradient(135deg,#9333ea,#6d28d9)" : "rgba(255,255,255,.08)", color: "#fff", boxShadow: multiplier === value ? "0 5px 15px rgba(124,58,237,.4)" : "none" }}>{value}x</button>
            ))}
          </div>
          <p className="mb-3 text-center text-xs text-white/55">This spin uses {multiplier} {multiplier === 1 ? "spin" : "spins"}; the prize is multiplied by {multiplier}x.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void performSpin()} disabled={!canSpin || isSpinning || autoRunning || !status} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-black text-white disabled:cursor-not-allowed disabled:opacity-45" style={{ background: "linear-gradient(135deg,#a855f7,#6d28d9)", boxShadow: "0 8px 20px rgba(109,40,217,.3)" }}>
              {isSpinning ? <Loader2 size={17} className="animate-spin" /> : <Play size={17} fill="currentColor" />} Spin ({multiplier}x)
            </button>
            <button type="button" onClick={() => void toggleAuto()} disabled={(!autoRunning && (!canSpin || isSpinning || !status))} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-black text-white disabled:cursor-not-allowed disabled:opacity-45" style={{ background: autoRunning ? "linear-gradient(135deg,#c2410c,#9a3412)" : "rgba(255,255,255,.1)" }}>
              {autoRunning ? <RotateCcw size={16} /> : <Zap size={16} />} {autoRunning ? "Stop auto" : "Auto"}
            </button>
          </div>
          {!canSpin && <p className="mb-0 mt-3 text-center text-xs font-semibold text-white/45">Need {multiplier} spins for {multiplier}x. Earn more below.</p>}
        </section>

        <section aria-labelledby="prizes-title" className="mb-5 rounded-[24px] p-4" style={{ background: "rgba(255,255,255,.055)" }}>
          <h2 id="prizes-title" className="mb-3 flex items-center gap-2 text-base font-black"><Gift size={18} className="text-fuchsia-300" /> Rewards and odds</h2>
          <div className="space-y-2">
            {(status?.prizes || []).map((prize, index) => (
              <div key={`${prize.label}-${index}`} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,.045)" }}>
                <span className="flex min-w-0 items-center gap-2 text-sm font-bold"><span className="h-2.5 w-2.5 flex-none rounded-sm" style={{ background: COLORS[index] }} />{prize.label}</span>
                <span className="flex-none text-xs font-bold tabular-nums text-white/55">{prize.oddsPercent.toFixed(4)}%</span>
              </div>
            ))}
          </div>
          <p className="mb-0 mt-3 text-[11px] leading-relaxed text-white/45">Odds are proportionally normalized from the original prize weights. Reward selection is performed securely on the server.</p>
        </section>

        <section aria-labelledby="get-spins-title" className="rounded-[24px] p-4" style={{ background: "linear-gradient(145deg,rgba(45,24,78,.88),rgba(20,13,39,.95))" }}>
          <h2 id="get-spins-title" className="mb-3 text-lg font-black">Get more spin</h2>
          <div className="mb-3 rounded-2xl p-3" style={{ background: "rgba(255,255,255,.055)" }}>
            <div className="mb-1 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-extrabold"><Disc3 size={17} className="text-purple-300" /> Watch an ad</span>
              <span className="text-xs font-bold text-white/55">+1 spin · {status?.spinAdsWatched ?? 0}/{status?.maxAdsPerPeriod ?? 50}</span>
            </div>
            <p className="mb-3 text-xs text-white/50">One spin for each verified ad; the limit resets with the app header timer.</p>
            {providers.length > 1 && <div className="mb-3 flex flex-wrap gap-2">{providers.map((item) => <button key={item} type="button" aria-pressed={provider === item} onClick={() => setProvider(item)} className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold capitalize" style={{ background: provider === item ? "rgba(168,85,247,.42)" : "rgba(255,255,255,.07)" }}>{item === "uslads" ? "USL Ads" : item}</button>)}</div>}
            <button type="button" onClick={() => void watchSpinAd()} disabled={adBusy || !providers.length || (status?.spinAdsWatched ?? 0) >= (status?.maxAdsPerPeriod ?? 50)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-black disabled:opacity-45" style={{ background: "linear-gradient(135deg,#9333ea,#6d28d9)" }}>
              {adBusy ? <><Loader2 size={16} className="animate-spin" /> {adStep === "verifying" ? "Verifying ad…" : "Opening ad…"}</> : <><Play size={16} fill="currentColor" /> Watch</>}
            </button>
            {!providers.length && <p className="mb-0 mt-2 text-[11px] text-amber-200/70">No Spin ad network is configured right now.</p>}
          </div>
          <button type="button" onClick={() => setLocation("/?section=game-tasks")} className="mb-2 flex w-full items-center justify-between rounded-2xl p-3 text-left" style={{ background: "rgba(255,255,255,.055)" }}>
            <span><span className="flex items-center gap-2 text-sm font-extrabold"><Check size={17} className="text-purple-300" /> Complete task</span><span className="mt-1 block text-xs text-white/50">+1 spin for each completed Social or Game task</span></span><span className="text-white/45">›</span>
          </button>
          <button type="button" onClick={() => setLocation("/affiliates")} className="flex w-full items-center justify-between rounded-2xl p-3 text-left" style={{ background: "rgba(255,255,255,.055)" }}>
            <span><span className="flex items-center gap-2 text-sm font-extrabold"><Users size={17} className="text-purple-300" /> Invite your friends</span><span className="mt-1 block text-xs text-white/50">+1 spin when a friend meets the Admin ad-watch rule</span></span><span className="text-white/45">›</span>
          </button>
        </section>
      </main>
    </Layout>
  );
}
