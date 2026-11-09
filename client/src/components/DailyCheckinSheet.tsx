import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { showNotification } from "@/components/AppNotification";
import PopupShell from "@/components/PopupShell";
import { useAdSession } from "@/hooks/useAdSession";
import { apiRequest } from "@/lib/queryClient";
import { cancelRegisteredAdSession, confirmProviderCompletion, postWithAdVerification } from "@/lib/adRewardClaim";
import { showAdgramAd } from "@/lib/showAd";

// Seven-day rewards; after Day 7, the user keeps receiving the Day 7 reward.
export const CHECKIN_REWARDS = [50, 60, 75, 100, 125, 150, 200];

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

function GemCoin({ size = 20 }: { size?: number }) {
  // Same circular style as the GEM balance icon in the app header
  return (
    <img
      src="/assets/gems-icon.svg"
      alt="GEM"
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
      showNotification(`${data.reward} GEM claimed`, "success");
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
  if (!open) return null;

  return (
    <PopupShell onClose={onClose} maxWidth={390}>
      <div style={{ position: "relative", width: "100%" }}>
        {/* Daily Bonus header */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 900, color: "#fff", lineHeight: 1.1 }}>Daily Bonus</div>
            <div style={{ fontSize: 10, fontWeight: 600, color: "rgba(255,255,255,0.48)", marginTop: 5, lineHeight: 1.35 }}>
              Reach Day 7 for 200 GEM every day. Miss a day and your streak starts over.
            </div>
          </div>
          {streak > 0 && (
            <div
              style={{
                flexShrink: 0,
                background: "rgba(59,130,246,0.16)", borderRadius: 20, padding: "5px 9px",
                display: "flex",
                alignItems: "center",
                gap: 5, color: "#60a5fa", fontSize: 11, fontWeight: 900,
              }}
            >
              {streak} DAY{streak === 1 ? "" : "S"}
            </div>
          )}
        </div>

        {/* Fixed 4 + 3 reward grid; no horizontal scrolling. */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: 8,
            marginBottom: 14,
          }}
        >
          {CHECKIN_REWARDS.map((reward, idx) => {
            const isCurrentDay = idx === dayIndex;
            const isComplete = idx < dayIndex || (isCurrentDay && alreadyClaimedToday);
            return (
              <div
                key={idx}
                style={{
                  minWidth: 0,
                  minHeight: 76,
                  borderRadius: 13,
                  border: isCurrentDay ? "1.5px solid #3b82f6" : "1px solid rgba(255,255,255,0.07)",
                  background: isCurrentDay ? "rgba(37,99,235,0.16)" : "rgba(255,255,255,0.035)",
                  padding: "9px 3px 8px",
                  textAlign: "center",
                  boxShadow: isCurrentDay ? "0 0 16px rgba(37,99,235,0.2)" : "none",
                }}
              >
                <div style={{ color: isCurrentDay ? "#93c5fd" : "rgba(255,255,255,0.46)", fontSize: 9, fontWeight: 900, letterSpacing: "0.04em" }}>
                  DAY {idx + 1}
                </div>
                <div style={{ display: "flex", justifyContent: "center", margin: "6px auto 3px" }}><GemCoin size={17} /></div>
                <div style={{ fontSize: 14, fontWeight: 900, color: isComplete ? "#60a5fa" : "#fff", lineHeight: 1 }}>{reward}</div>
                <div style={{ marginTop: 3, color: "rgba(255,255,255,0.38)", fontSize: 8, fontWeight: 800 }}>GEM</div>
              </div>
            );
          })}
        </div>

        {/* Claim buttons row */}
        <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
          <button
            onClick={handleClaim}
            disabled={isPending || alreadyClaimedToday}
            style={{
              flex: 1,
              height: 48,
              borderRadius: 12,
              border: "none",
              background: alreadyClaimedToday
                ? "rgba(255,255,255,0.07)"
                : "linear-gradient(135deg, #1d4ed8, #2563eb)",
              color: alreadyClaimedToday ? "rgba(255,255,255,0.25)" : "#fff",
              fontSize: 14,
              fontWeight: 800,
              cursor: isPending || alreadyClaimedToday ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              boxShadow: alreadyClaimedToday ? "none" : "0 4px 16px rgba(37,99,235,0.4)",
            }}
            className="active:scale-95 transition-transform"
          >
            {isPending ? (
              <span style={{ width: 16, height: 16, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", animation: "spin-hdc 0.7s linear infinite" }} />
            ) : alreadyClaimedToday ? (
              "CLAIMED TODAY"
            ) : (
              "CLAIM REWARD"
            )}
          </button>
        </div>
        <style>{`@keyframes spin-hdc { to { transform: rotate(360deg); } }`}</style>
      </div>
    </PopupShell>
  );
}
