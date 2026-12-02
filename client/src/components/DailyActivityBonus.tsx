import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Clock } from "lucide-react";
import { showNotification } from "@/components/AppNotification";

type BonusMilestone = {
  ads: number;
  reward: string;
  currency: "SWAG" | "USD";
  label: string;
};

const FALLBACK_MILESTONES: BonusMilestone[] = [
  { ads: 100, reward: "100", currency: "SWAG", label: "100 SWAG" },
  { ads: 200, reward: "500", currency: "SWAG", label: "500 SWAG" },
  { ads: 300, reward: "1000", currency: "SWAG", label: "1000 SWAG" },
  { ads: 400, reward: "0.005", currency: "USD", label: "$0.005 USD" },
  { ads: 500, reward: "0.01", currency: "USD", label: "$0.01 USD" },
];

function useCountdown(targetIso: string | undefined, onReset?: () => void) {
  const [timeLeft, setTimeLeft] = useState("--:--:--");
  const hasFiredRef = useRef(false);
  const onResetRef = useRef(onReset);

  useEffect(() => {
    onResetRef.current = onReset;
  }, [onReset]);

  useEffect(() => {
    if (!targetIso) return;
    hasFiredRef.current = false;
    const targetMs = new Date(targetIso).getTime();

    const tick = () => {
      const difference = targetMs - Date.now();
      if (difference <= 1000) {
        setTimeLeft("00:00:00");
        if (!hasFiredRef.current) {
          hasFiredRef.current = true;
          onResetRef.current?.();
        }
        return;
      }
      const hours = Math.floor(difference / 3600000);
      const minutes = Math.floor((difference % 3600000) / 60000);
      const seconds = Math.floor((difference % 60000) / 1000);
      setTimeLeft(
        `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      );
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [targetIso]);

  return timeLeft;
}

export default function DailyActivityBonus({ user }: { user: any }) {
  const queryClient = useQueryClient();

  const { data: bonusStatus, isLoading } = useQuery({
    queryKey: ["/api/daily-bonus/status"],
    queryFn: async () => {
      const res = await apiRequest("GET", "/api/daily-bonus/status");
      return res.json();
    },
    refetchInterval: 60000,
  });

  const refreshBonusData = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    queryClient.invalidateQueries({ queryKey: ["/api/daily-bonus/status"] });
    queryClient.invalidateQueries({ queryKey: ["/api/user/stats"] });
  };
  const countdown = useCountdown(bonusStatus?.nextResetAt, refreshBonusData);

  const claimMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/daily-bonus/claim");
      if (!res.ok) throw await res.json();
      return res.json();
    },
    onSuccess: (data) => {
      refreshBonusData();
      queryClient.invalidateQueries({ queryKey: ["/api/leaderboard/weekly"] });
      const milestone = data?.milestone as BonusMilestone | undefined;
      const rewardLabel = milestone?.label || (
        milestone?.currency === "USD"
          ? `$${milestone.reward} USD`
          : `${milestone?.reward} ${milestone?.currency || "SWAG"}`
      );
      showNotification(`${rewardLabel} added to your balance!`, "success");
    },
    onError: (error: any) => {
      if (error?.alreadyClaimed) {
        showNotification("This level has already been claimed in this reset period.", "error");
      } else if (error?.noMilestone) {
        showNotification("Watch more verified ads to unlock the next reward.", "error");
      } else {
        showNotification(error?.message || "Failed to claim bonus.", "error");
      }
      queryClient.invalidateQueries({ queryKey: ["/api/daily-bonus/status"] });
    },
  });

  const milestones: BonusMilestone[] = bonusStatus?.milestones?.length
    ? bonusStatus.milestones
    : FALLBACK_MILESTONES;
  const fallbackCount =
    Number(user?.adsWatchedToday || 0) +
    Number(user?.monetagAdsWatchedToday || 0) +
    Number(user?.gigapubAdsWatchedToday || 0) +
    Number(user?.usladsAdsWatchedToday || 0);
  const adsWatched = Number(bonusStatus?.adsWatchedToday ?? fallbackCount);
  const claimedIndices = new Set<number>(
    (bonusStatus?.claimedMilestones || []).map((index: number) => Number(index)),
  );
  const nextLevelIndex = milestones.findIndex((_, index) => !claimedIndices.has(index));
  const currentMilestoneIndex = Number(bonusStatus?.currentMilestoneIndex ?? -1);
  const currentMilestone = currentMilestoneIndex >= 0 ? milestones[currentMilestoneIndex] : null;
  const adsRemaining = nextLevelIndex >= 0
    ? Math.max(0, milestones[nextLevelIndex].ads - adsWatched)
    : 0;

  return (
    <section className="mb-4 text-white" aria-label="Daily Activity Bonus">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 style={{ margin: '0 0 3px 4px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Daily Activity Bonus</h2>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>
            Watch more ads — earn extra rewards daily
          </p>
        </div>
        <div className="angular-cut-control flex shrink-0 items-center gap-1.5 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-white/65">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{countdown}</span>
        </div>
      </div>

      <div className="angular-page-card angular-page-card--compact p-3 text-white" style={{ background: '#1E1E26', boxShadow: '0 5px 14px rgba(0,0,0,0.16)' }}>
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="font-semibold text-white/75">{adsWatched} / 500 verified ads</span>
        {nextLevelIndex >= 0 ? (
          <span className="text-white/45">{adsRemaining} to next level</span>
        ) : (
          <span className="text-emerald-400">All levels claimed</span>
        )}
      </div>

      <div className="space-y-2">
        {milestones.map((milestone, index) => {
          const isClaimed = claimedIndices.has(index);
          const isNext = index === nextLevelIndex;
          const isReady = index === currentMilestoneIndex && adsWatched >= milestone.ads;
          const previousThreshold = index === 0 ? 0 : milestones[index - 1].ads;
          const levelProgress = Math.max(
            0,
            Math.min(100, ((adsWatched - previousThreshold) / (milestone.ads - previousThreshold)) * 100),
          );
          const stateLabel = isClaimed
            ? "CLAIMED"
            : isReady
              ? "READY"
              : isNext
                ? `${Math.max(0, milestone.ads - adsWatched)} ADS LEFT`
                : "LOCKED";

          return (
            <div
              key={`${milestone.ads}-${milestone.currency}`}
              className={`angular-page-card ${
                isNext || isReady ? "opacity-100" : isClaimed ? "opacity-65" : "opacity-50"
              }`}
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 12px', background: '#24242D', border: 'none', borderRadius: 18, boxShadow: '0 5px 14px rgba(0,0,0,0.16)' }}
            >
              <div className="flex items-center gap-2.5">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                  isClaimed
                    ? "bg-emerald-400/15 text-emerald-400"
                    : isReady
                      ? "bg-emerald-400 text-[#101114]"
                      : "bg-white/[0.08] text-white/65"
                }`}>
                  {isClaimed ? "✓" : index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white/90">
                      Level {index + 1} · {milestone.ads} ads
                    </span>
                    <span className="text-xs font-extrabold text-white">{milestone.label}</span>
                  </div>
                  {isNext && (
                    <div
                      className="mt-2 h-1 overflow-hidden bg-white/[0.08]"
                      role="progressbar"
                      aria-label={`Level ${index + 1} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(levelProgress)}
                    >
                      <div
                        className="h-full bg-emerald-400 transition-[width] duration-300"
                        style={{ width: `${levelProgress}%` }}
                      />
                    </div>
                  )}
                </div>
                <span className={`shrink-0 text-[9px] font-extrabold tracking-wide ${
                  isClaimed || isReady ? "text-emerald-400" : "text-white/40"
                }`}>
                  {stateLabel}
                </span>
              </div>
              {isReady && !isClaimed && (
                <button
                  type="button"
                  onClick={() => claimMutation.mutate()}
                  disabled={claimMutation.isPending || isLoading}
                  className="angular-cut-control mt-2.5 flex w-full items-center justify-center px-4 py-2.5 text-xs font-extrabold tracking-[0.08em] transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  style={{ background: '#34d399', color: '#101114' }}
                >
                  {claimMutation.isPending ? 'CLAIMING...' : `CLAIM ${milestone.label}`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 text-[10px] font-medium text-white/40">
        <span>App reset in {countdown}</span>
        <span>Claim each level once per reset</span>
      </div>
      </div>
    </section>
  );
}
