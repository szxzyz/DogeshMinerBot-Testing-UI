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

  const nextMilestone = nextLevelIndex >= 0 ? milestones[nextLevelIndex] : null;
  const previousThreshold = nextLevelIndex <= 0 ? 0 : milestones[nextLevelIndex - 1].ads;
  const levelProgress = nextMilestone
    ? Math.max(0, Math.min(100, ((adsWatched - previousThreshold) / (nextMilestone.ads - previousThreshold)) * 100))
    : 100;
  const isReady = !!nextMilestone && currentMilestoneIndex === nextLevelIndex && adsWatched >= nextMilestone.ads;

  return (
    <section className="mb-4 text-white" aria-label="Daily bonus">
      <div className="mb-2">
        <h2 style={{ margin: '0 0 3px 4px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>Daily bonus</h2>
        <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>
          {nextMilestone ? `${adsRemaining} views to the next level` : 'All daily bonus levels claimed'}
        </p>
      </div>

      <div className="angular-page-card p-4 text-white" style={{ background: '#1E1E26', boxShadow: '0 5px 14px rgba(0,0,0,0.16)' }}>
        <div className="flex items-center gap-3">
          <div className="flex h-[76px] w-[76px] shrink-0 flex-col items-center justify-center rounded-full border-[7px] border-white/[0.07] text-center">
            <span className="text-lg font-extrabold leading-none">Lv. {nextLevelIndex < 0 ? milestones.length : nextLevelIndex}</span>
            <span className="mt-1 text-[10px] text-white/45">of {milestones.length}</span>
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white/85">
              {nextMilestone ? `Next: ${nextMilestone.ads} views` : 'Complete'}
            </span>
            {nextMilestone && <p className="mt-2 mb-0 text-xs font-semibold text-white/55">Reward: {nextMilestone.label}</p>}
          </div>
        </div>

        {nextMilestone && (
          <div className="mt-4 flex gap-1.5" role="progressbar" aria-label="Daily bonus progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(levelProgress)}>
            {milestones.map((_, index) => (
              <span key={index} className="h-1.5 flex-1 rounded-full" style={{ background: index < nextLevelIndex ? '#a855f7' : index === nextLevelIndex ? `linear-gradient(90deg, #a855f7 ${levelProgress}%, rgba(255,255,255,0.08) ${levelProgress}%)` : 'rgba(255,255,255,0.08)' }} />
            ))}
          </div>
        )}

        {isReady && nextMilestone && (
          <button
            type="button"
            onClick={() => claimMutation.mutate()}
            disabled={claimMutation.isPending || isLoading}
            className="angular-cut-control mt-3 flex w-full items-center justify-center px-4 py-2.5 text-xs font-extrabold tracking-[0.08em] transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            style={{ background: '#34d399', color: '#101114' }}
          >
            {claimMutation.isPending ? 'CLAIMING...' : `CLAIM ${nextMilestone.label}`}
          </button>
        )}

        <div className="mt-4 flex items-center gap-2 text-xs font-medium text-white/55">
          <Clock className="h-4 w-4" aria-hidden="true" />
          <span>Progress resets in {countdown}</span>
        </div>
      </div>
    </section>
  );
}
