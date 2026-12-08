import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { showNotification } from "@/components/AppNotification";
import ProfileMissionPopup from "@/components/ProfileMissionPopup";
import { formatUserReward } from "@/lib/rewardFormat";
import { DailyCheckinIcon } from "@/components/TaskRewardIcons";

const DAILY_BONUS_USD = 0.005;

type ClaimError = Error & { requiresNameTag?: boolean };

export default function DailyCheckinCard({ referenceStyle = false }: { referenceStyle?: boolean }) {
  const queryClient = useQueryClient();
  const [nameTagOpen, setNameTagOpen] = useState(false);
  const [nameTagMissing, setNameTagMissing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const { data: status } = useQuery<any>({
    queryKey: ["/api/daily-checkin/status"],
    queryFn: async () => {
      const response = await fetch("/api/daily-checkin/status", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load check-in status");
      return response.json();
    },
    retry: false,
  });

  const claimed = Boolean(status?.alreadyClaimedToday);
  const claimMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/missions/daily-checkin/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        credentials: "include",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error || data.message || "Could not claim Daily Check-in Reward") as ClaimError;
        error.requiresNameTag = data.requiresNameTag === true;
        throw error;
      }
      return data;
    },
    onSuccess: (data) => {
      setDismissed(true);
      setNameTagOpen(false);
      showNotification(data.message || `$${Number(data.reward ?? DAILY_BONUS_USD).toFixed(4)} USD claimed`, "success");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/daily-checkin/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
    },
    onError: (error: ClaimError) => {
      if (error.requiresNameTag) {
        setNameTagMissing(true);
        setNameTagOpen(true);
        return;
      }
      showNotification(error.message || "Could not claim reward", "error");
    },
  });

  const checkIn = () => {
    setNameTagMissing(false);
    claimMutation.mutate();
  };

  return <>
    {!claimed && !dismissed && <section aria-label="Daily Check-in Reward">
      <div className="angular-page-card section-card--checkin" style={{
        display: "flex", alignItems: "center", gap: 9, width: "100%", minHeight: 68,
        boxSizing: "border-box", padding: "8px 10px", border: "none", borderRadius: 18,
        background: referenceStyle ? "#EFEFEF" : "#242424", boxShadow: referenceStyle ? "0 4px 12px rgba(30, 30, 30, 0.10)" : "0 8px 22px rgba(0,0,0,0.25)", color: referenceStyle ? "#1E1E1E" : "#EFEFEF", textAlign: "left",
      }}>
        <span aria-hidden="true" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0 }}>
          <DailyCheckinIcon size={42} />
        </span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ color: referenceStyle ? "#1E1E1E" : "#EFEFEF", fontSize: 13, lineHeight: 1, fontWeight: 800 }}>Daily Check-in Reward</span>
          <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", color: referenceStyle ? "#3670FF" : "#F9D601" }}>
            ${formatUserReward(DAILY_BONUS_USD)}
          </span>
        </span>
        <button
          type="button"
          onClick={checkIn}
          disabled={claimed || claimMutation.isPending}
          aria-label={claimed ? "Daily Check-in Reward completed" : "Claim Daily Check-in Reward"}
          className="angular-cut-control active:scale-[0.98] transition-transform"
          style={{
            background: claimed || claimMutation.isPending ? (referenceStyle ? "#1E1E1E" : "rgba(255,255,255,0.08)") : "linear-gradient(90deg, #3670FF, #4A82FF)",
            color: claimed || claimMutation.isPending ? (referenceStyle ? "#A3A3A3" : "rgba(255,255,255,0.55)") : "#EFEFEF",
            border: "none", minWidth: 92, height: 38, borderRadius: 12, padding: "0 10px", fontSize: 12, fontWeight: 950,
            flexShrink: 0, letterSpacing: "0.02em", whiteSpace: "nowrap", boxShadow: claimed || claimMutation.isPending ? "none" : "0 5px 15px rgba(30, 62, 140,0.24)",
            display: "flex", alignItems: "center", justifyContent: "center", cursor: claimed || claimMutation.isPending ? "not-allowed" : "pointer",
          }}
        >
          {claimed ? "Claimed" : claimMutation.isPending ? "Claiming…" : "Claim"}
        </button>
      </div>
    </section>}
    <ProfileMissionPopup
      mode="name_tag"
      open={nameTagOpen}
      checking={claimMutation.isPending}
      missing={nameTagMissing}
      referralLink=""
      onClose={() => setNameTagOpen(false)}
      onCheck={checkIn}
    />
  </>;
}
