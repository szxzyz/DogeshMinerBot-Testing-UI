import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarCheck } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import ProfileMissionPopup from "@/components/ProfileMissionPopup";
import { formatUserReward } from "@/lib/rewardFormat";

const DAILY_BONUS_USD = 0.005;

type ClaimError = Error & { requiresNameTag?: boolean };

export default function DailyCheckinCard() {
  const queryClient = useQueryClient();
  const [nameTagOpen, setNameTagOpen] = useState(false);
  const [nameTagMissing, setNameTagMissing] = useState(false);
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
    <section aria-label="Daily Check-in Reward" style={{ marginBottom: 12 }}>
      <div className="angular-page-card" style={{
        display: "flex", alignItems: "center", gap: 9, width: "100%", minHeight: 68,
        boxSizing: "border-box", padding: "8px 10px", border: "none", borderRadius: 18,
        background: "#1E1E26", boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", textAlign: "left",
      }}>
        <span aria-hidden="true" className="angular-cut-control" style={{ width: 42, height: 42, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #4285f4, #5b4be7)", boxShadow: "0 4px 12px rgba(66,133,244,0.22)" }}>
          <CalendarCheck size={23} strokeWidth={2.2} color="#fff" />
        </span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ color: "#fff", fontSize: 13, lineHeight: 1, fontWeight: 800 }}>Daily Check-in Reward</span>
          <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", color: "#f4ce48" }}>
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
            background: claimed || claimMutation.isPending ? "rgba(255,255,255,0.08)" : "linear-gradient(90deg, #168cff, #2878df)",
            color: claimed || claimMutation.isPending ? "rgba(255,255,255,0.55)" : "#fff",
            border: "none", minWidth: 92, height: 38, borderRadius: 12, padding: "0 10px", fontSize: 12, fontWeight: 950,
            flexShrink: 0, letterSpacing: "0.02em", whiteSpace: "nowrap", boxShadow: claimed || claimMutation.isPending ? "none" : "0 5px 15px rgba(107,33,168,0.24)",
            display: "flex", alignItems: "center", justifyContent: "center", cursor: claimed || claimMutation.isPending ? "not-allowed" : "pointer",
          }}
        >
          {claimed ? "Claimed" : claimMutation.isPending ? "Claiming…" : "Claim"}
        </button>
      </div>
    </section>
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
