import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { showNotification } from "@/components/AppNotification";
import ProfileMissionPopup from "@/components/ProfileMissionPopup";
import { formatUserReward } from "@/lib/rewardFormat";
import { CalendarCheck2 } from "lucide-react";

const DAILY_BONUS_USD = 0.005;

type ClaimError = Error & { requiresNameTag?: boolean };

export default function DailyCheckinCard({ referenceStyle = false, grouped = false }: { referenceStyle?: boolean; grouped?: boolean }) {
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
        boxSizing: "border-box", padding: grouped ? "10px 0" : "8px 10px", border: "none", borderRadius: grouped ? 0 : 18,
        borderBottom: grouped ? "1px solid rgba(255,255,255,0.10)" : "none",
        background: grouped ? "transparent" : referenceStyle ? "#fff" : "#1E2A36", boxShadow: referenceStyle && !grouped ? "0 4px 12px rgba(45, 61, 105, 0.10)" : "none", color: referenceStyle ? "#17203d" : "#fff", textAlign: "left",
      }}>
        <span aria-hidden="true" className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #25527C, #326B9C)", color: "#fff", boxShadow: "0 5px 12px rgba(37,99,235,0.24)" }}>
          <CalendarCheck2 size={23} />
        </span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ color: referenceStyle ? "#17203d" : "#fff", fontSize: 13, lineHeight: 1, fontWeight: 800 }}>Daily Check-in Reward</span>
          <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", color: referenceStyle ? "#326B9C" : "#E9B64D" }}>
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
            background: claimed || claimMutation.isPending ? (referenceStyle ? "#e8edf7" : "rgba(255,255,255,0.08)") : "linear-gradient(90deg, #326B9C, #326B9C)",
            color: claimed || claimMutation.isPending ? (referenceStyle ? "#9AA8B6" : "rgba(255,255,255,0.55)") : "#fff",
            border: "none", minWidth: 92, height: 38, borderRadius: 12, padding: "0 10px", fontSize: 12, fontWeight: 950,
            flexShrink: 0, letterSpacing: "0.02em", whiteSpace: "nowrap", boxShadow: claimed || claimMutation.isPending ? "none" : "0 5px 15px rgba(50,107,156,0.24)",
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
