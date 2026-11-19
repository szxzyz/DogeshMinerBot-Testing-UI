import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import { Play, X } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import PopupShell from "@/components/PopupShell";
import { useAdSession } from "@/hooks/useAdSession";
import { apiRequest } from "@/lib/queryClient";
import { cancelRegisteredAdSession, confirmProviderCompletion, postWithAdVerification } from "@/lib/adRewardClaim";
import { showAdgramAd } from "@/lib/showAd";

// 7-day streak rewards (Gold) — mirrors server CHECKIN_REWARDS
export const CHECKIN_REWARDS = [20, 30, 40, 50, 60, 70, 80];

interface DailyCheckinSheetProps {
  open: boolean;
  onClose: () => void;
  /** streak state returned from GET /api/daily-checkin/status */
  streak: number;
  dayIndex: number;
  alreadyClaimedToday: boolean;
  onClaimed: (data: { reward: number; newStreak: number }) => void;
  /** AdsGram interstitial block id (env-based, never hardcoded). Optional. */
  adsgramBlockId?: string;
}

function GemCoin({ size = 20, circle = false }: { size?: number; circle?: boolean }) {
  // Same circular style as the Gold balance icon in the app header
  return (
    <img
      src="/assets/gem-icon.png"
      alt="Gold"
      draggable={false}
      style={{
        width: size,
        height: size,
        maxWidth: size,
        borderRadius: "50%",
        objectFit: "cover",
        display: "block",
        flexShrink: 0,
        margin: "0 auto",
      }}
    />
  );
}

export default function DailyCheckinSheet({
  open,
  onClose,
  streak,
  dayIndex,
  alreadyClaimedToday,
  onClaimed,
  adsgramBlockId,
}: DailyCheckinSheetProps) {
  const queryClient = useQueryClient();
  const { startSession, endSession, cancelSession, waitForForeground } = useAdSession();
  const [adShown, setAdShown] = useState(false);
  const [adLoading, setAdLoading] = useState(false);

  const claimMutation = useMutation({
    mutationFn: async ({ doubleReward = false, proof = null }: { doubleReward?: boolean; proof?: any }) => {
      return postWithAdVerification<{ success: boolean; reward: number; newStreak: number; isDouble?: boolean }>(
        "/api/missions/daily-checkin/claim",
        { doubleReward, proof },
      );
    },
    onSuccess: (data) => {
      showNotification(`${data.reward} Gold claimed`, "success");
      playClaimSuccessEffects();
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/daily-checkin/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
      onClaimed(data);
    },
    onError: (err: Error) => {
      showNotification(err.message, "error");
    },
    onSettled: () => setAdLoading(false),
  });

  const handleClaim = async () => {
    if (claimMutation.isPending || adLoading || alreadyClaimedToday) return;
    setAdLoading(true);
    const sessionId = startSession();
    try {
      const registration = await apiRequest("POST", "/api/ads/register-session", {
        sessionId,
        adType: "adsgram",
        context: "daily_checkin",
      });
      if (!registration.ok) throw new Error("Ad verification is not available right now");
      const blockId = adsgramBlockId || import.meta.env.VITE_ADSGRAM_CHECKIN_BLOCK_ID || import.meta.env.VITE_ADSGRAM_BLOCK_ID || "";
      await showAdgramAd(blockId);
      await confirmProviderCompletion(sessionId, "adsgram");
      await waitForForeground();
      const session = endSession();
      claimMutation.mutate({
        doubleReward: false,
        proof: {
          sessionId: session.sessionId,
          backgroundEntered: session.backgroundEntered,
          backgroundDuration: session.backgroundDuration,
        },
      });
    } catch {
      await cancelRegisteredAdSession(sessionId);
      cancelSession();
      setAdLoading(false);
      showNotification("Please interact with ads.", "error");
    }
  };

  // ── Claim success feedback: Telegram haptic + coin-claim sound ──
  const playClaimSuccessEffects = () => {
    const tg = window.Telegram?.WebApp as any;
    // Telegram native haptic vibration (works in TG app)
    try {
      if (tg?.HapticFeedback) {
        tg.HapticFeedback.notificationOccurred("success");
      } else if (tg?.hapticFeedback) {
        tg.hapticFeedback("impact", "medium");
      }
    } catch {
      /* haptics may not be available outside Telegram */
    }
    // Light coin-claim chime via Web Audio API (works everywhere)
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      // Two-note ascending "coin" chime
      const notes = [
        { t: 0, freq: 880, dur: 0.12 },
        { t: 0.10, freq: 1318.5, dur: 0.22 },
      ];
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(note.freq, now + note.t);
        gain.gain.setValueAtTime(0, now + note.t);
        gain.gain.linearRampToValueAtTime(0.25, now + note.t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + note.t + note.dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + note.t);
        osc.stop(now + note.t + note.dur + 0.02);
      }
      ctx.close().catch(() => {});
    } catch {
      /* audio errors should never surface */
    }
  };

  const isPending = claimMutation.isPending || adLoading;
  const daysRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const current = daysRef.current?.children?.[Math.min(dayIndex, CHECKIN_REWARDS.length - 1)] as HTMLElement | undefined;
    current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [open, dayIndex]);

  if (!open) return null;

  return (
    <PopupShell onClose={onClose} maxWidth={390}>
      <div style={{ position: "relative", margin: "-22px -18px -20px", padding: "15px 14px 16px", borderRadius: 20, border: "1px solid rgba(255,255,255,0.15)", background: "linear-gradient(145deg, rgba(255,255,255,0.13) 0%, rgba(35,38,50,0.94) 34%, rgba(19,21,29,0.96) 100%)", color: "#fff", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.2), inset 0 -1px 0 rgba(255,255,255,0.04), 0 22px 55px rgba(0,0,0,0.42)", backdropFilter: "blur(24px) saturate(145%)", WebkitBackdropFilter: "blur(24px) saturate(145%)" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: "inherit", pointerEvents: "none", background: "radial-gradient(ellipse at 8% 0%, rgba(255,255,255,0.14), transparent 38%), linear-gradient(110deg, rgba(255,255,255,0.045), transparent 38%, rgba(255,255,255,0.025))" }} />
        <button type="button" onClick={onClose} aria-label="Close Daily Bonus" style={{ position: "absolute", zIndex: 2, top: 10, right: 10, width: 30, height: 30, display: "grid", placeItems: "center", border: "1px solid rgba(255,255,255,0.09)", borderRadius: 9, background: "rgba(255,255,255,0.055)", color: "rgba(255,255,255,0.68)", backdropFilter: "blur(10px)" }}>
          <X size={22} />
        </button>

        <div style={{ position: "relative", zIndex: 1, textAlign: "center", padding: "2px 20px 0" }}>
          <img src="/assets/daily-checkin.png" alt="" aria-hidden="true" draggable={false} style={{ display: "block", width: 66, height: 66, margin: "0 auto 5px", objectFit: "contain", filter: "drop-shadow(0 7px 12px rgba(0,0,0,0.32))" }} />
          <h2 style={{ margin: 0, color: "#fff", fontSize: 25, lineHeight: 1.05, fontWeight: 950, letterSpacing: "-0.025em" }}>DAILY BONUS</h2>
          <p style={{ margin: "8px 0 0", color: "rgba(255,255,255,0.72)", fontSize: 12, lineHeight: 1.4 }}>
            Come back every day — the reward grows. Miss a day and the series starts over.
          </p>
        </div>

        <div style={{ position: "relative", zIndex: 1, display: "flex", justifyContent: "space-between", alignItems: "center", margin: "18px 2px 8px", color: "rgba(255,255,255,0.58)", fontSize: 11, fontWeight: 800 }}>
          <span>{streak > 0 ? `WEEK 1 · STREAK ${streak}` : "WEEK 1"}</span>
          <span>Day {Math.min(dayIndex + 1, CHECKIN_REWARDS.length)} of {CHECKIN_REWARDS.length}</span>
        </div>

        <div ref={daysRef} style={{ position: "relative", zIndex: 1, display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 7 }}>
          {CHECKIN_REWARDS.map((reward, idx) => {
            const isCurrentDay = idx === dayIndex && !alreadyClaimedToday;
            const isPast = idx < dayIndex || alreadyClaimedToday;
            const isFuture = idx > dayIndex && !alreadyClaimedToday;
            return (
              <div
                key={idx}
                style={{
                  gridColumn: idx === 6 ? "span 2" : undefined,
                  minHeight: 78,
                  boxSizing: "border-box",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                  padding: "7px 4px",
                  borderRadius: 14,
                  border: isCurrentDay ? "1px solid rgba(244,206,72,0.92)" : "1px solid rgba(255,255,255,0.085)",
                  background: isCurrentDay ? "linear-gradient(145deg, rgba(244,206,72,0.18), rgba(244,206,72,0.055))" : "linear-gradient(145deg, rgba(255,255,255,0.09), rgba(255,255,255,0.035))",
                  textAlign: "center",
                  opacity: isFuture ? 0.62 : 1,
                  boxShadow: isCurrentDay ? "inset 0 1px 0 rgba(255,255,255,0.13), 0 0 16px rgba(244,206,72,0.15)" : "inset 0 1px 0 rgba(255,255,255,0.08), 0 5px 14px rgba(0,0,0,0.12)",
                  backdropFilter: "blur(12px)",
                }}
              >
                <span style={{ color: isCurrentDay ? "#f4ce48" : "rgba(255,255,255,0.5)", fontSize: 10, fontWeight: 750 }}>Day {idx + 1}</span>
                <GemCoin size={24} circle />
                <span style={{ color: isPast ? "#f4ce48" : "#fff", fontSize: 14, lineHeight: 1, fontWeight: 900 }}>{reward.toLocaleString()}</span>
              </div>
            );
          })}
        </div>

        <div style={{ position: "relative", zIndex: 1, display: "grid", gap: 8, marginTop: 14 }}>
          <button
            onClick={handleClaim}
            disabled={isPending || alreadyClaimedToday}
            style={{
              width: "100%", height: 46, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
              borderRadius: 12, border: 0,
              background: alreadyClaimedToday ? "rgba(255,255,255,0.08)" : "#f4d044",
              color: alreadyClaimedToday ? "rgba(255,255,255,0.4)" : "#17171a",
              fontSize: 12, fontWeight: 900, letterSpacing: "0.01em",
              cursor: isPending || alreadyClaimedToday ? "not-allowed" : "pointer",
              boxShadow: alreadyClaimedToday ? "none" : "0 4px 12px rgba(244,208,68,0.14)",
            }}
            className="active:scale-[0.98] transition-transform"
          >
            {isPending ? (
              <span style={{ width: 15, height: 15, borderRadius: "50%", border: "2px solid rgba(23,23,26,0.25)", borderTopColor: "#17171a", animation: "spin-hdc 0.7s linear infinite" }} />
            ) : alreadyClaimedToday ? (
              "CLAIMED TODAY"
            ) : (
              <><Play size={15} fill="currentColor" />WATCH THE AD AND CLAIM</>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{ width: "100%", height: 42, boxSizing: "border-box", border: "1px solid rgba(255,255,255,0.32)", borderRadius: 12, background: "transparent", color: "#fff", fontSize: 13, fontWeight: 850, letterSpacing: "0.02em" }}
            className="active:scale-[0.98] transition-transform"
          >
            LATER
          </button>
        </div>
        <style>{`@keyframes spin-hdc { to { transform: rotate(360deg); } }`}</style>
      </div>
    </PopupShell>
  );
}
