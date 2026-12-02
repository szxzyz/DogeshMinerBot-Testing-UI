import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Clock, Medal } from "lucide-react";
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

function formatBonusReward(milestone: BonusMilestone) {
  if (milestone.currency === "USD") return `$${milestone.reward}`;
  return milestone.label || `${milestone.reward} SWAG`;
}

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
      const rewardLabel = milestone ? formatBonusReward(milestone) : "Daily bonus";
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

  return (
    <section className="mb-4 text-white" aria-label="Daily Bonus">
      <div className="mb-2">
        <h2 style={{ margin: '0 0 3px 4px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Daily Bonus</h2>
        <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>
          Watch more ads - earn extra rewards daily
        </p>
      </div>

      <div aria-label="Daily bonus milestones" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {milestones.map((milestone, index) => {
          const isClaimed = claimedIndices.has(index);
          const isNext = index === nextLevelIndex;
          const isReady = !!bonusStatus && !isLoading && index === currentMilestoneIndex && adsWatched >= milestone.ads && !isClaimed;
          const previousThreshold = index === 0 ? 0 : milestones[index - 1].ads;
          const progress = Math.max(0, Math.min(100,
            ((adsWatched - previousThreshold) / Math.max(1, milestone.ads - previousThreshold)) * 100,
          ));

          return (
            <article
              key={`${milestone.ads}-${milestone.currency}`}
              className="angular-page-card"
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 12px', background: 'linear-gradient(145deg, #211a2b, #17151e)', border: '1px solid rgba(150,87,245,0.16)', borderRadius: 18, boxShadow: '0 8px 22px rgba(0,0,0,0.24)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div aria-label={`LV ${index + 1}`} style={{ width: 42, height: 42, flexShrink: 0, position: 'relative', display: 'grid', placeItems: 'center', color: '#d6a8ff' }}>
                  <Medal size={42} strokeWidth={1.8} aria-hidden="true" />
                  <span style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', marginTop: 2, fontSize: 8, lineHeight: 1, fontWeight: 950, color: '#fff', whiteSpace: 'nowrap' }}>LV {index + 1}</span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: '#fff', fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>Watch {milestone.ads} Ads</div>
                  <div className="card-reward-amount" style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 5, color: '#e9c8ff' }}>{formatBonusReward(milestone)}</div>
                </div>
                {isReady ? (
                  <button
                    type="button"
                    onClick={() => claimMutation.mutate()}
                    disabled={claimMutation.isPending}
                    className="angular-cut-control"
                    style={{ background: claimMutation.isPending ? 'rgba(255,255,255,0.12)' : 'linear-gradient(90deg, #8b42e8, #ce3f9f)', color: claimMutation.isPending ? 'rgba(255,255,255,0.48)' : '#fff', border: 'none', minWidth: 92, height: 38, padding: '0 10px', borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: claimMutation.isPending ? 'not-allowed' : 'pointer', flexShrink: 0, whiteSpace: 'nowrap' }}
                  >
                    {claimMutation.isPending ? '...' : 'CLAIM'}
                  </button>
                ) : (
                  <span style={{ flexShrink: 0, color: isClaimed ? '#34d399' : isNext ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.35)', fontSize: 10, fontWeight: 800 }}>
                    {isClaimed ? 'CLAIMED' : isNext ? `${Math.max(0, milestone.ads - adsWatched)} LEFT` : 'LOCKED'}
                  </span>
                )}
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.08]" role="progressbar" aria-label={`Level ${index + 1} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
                <div className="h-full rounded-full bg-gradient-to-r from-[#9657f5] to-[#e143a7] transition-[width] duration-300" style={{ width: `${progress}%` }} />
              </div>
            </article>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-2 text-xs font-medium text-white/45">
        <Clock className="h-4 w-4" aria-hidden="true" />
        <span>Progress resets in {countdown}</span>
      </div>
    </section>
  );
}
