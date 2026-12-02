import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { showNotification } from "@/components/AppNotification";
import { apiRequest } from "@/lib/queryClient";
import { formatUserReward } from "@/lib/rewardFormat";
import { CalendarCheck } from "lucide-react";

const DAILY_BONUS_USD = 0.005;

export default function DailyCheckinCard() {
  const queryClient = useQueryClient();
  const { data: status } = useQuery<any>({
    queryKey: ["/api/daily-checkin/status"],
    queryFn: async () => {
      const response = await fetch("/api/daily-checkin/status", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load check-in status");
      return response.json();
    },
    retry: false,
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/missions/daily-checkin/claim", {});
      return response.json();
    },
    onSuccess: (data) => {
      showNotification(data.message || `$${Number(data.reward).toFixed(4)} USD claimed`, "success");
      try {
        const telegram = window.Telegram?.WebApp as any;
        telegram?.HapticFeedback?.notificationOccurred?.("success");
      } catch {
        // Haptics are optional outside Telegram.
      }
      queryClient.invalidateQueries({ queryKey: ["/api/daily-checkin/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
    },
    onError: (error: any) => {
      showNotification(error?.error || error?.message || "Unable to claim daily bonus", "error");
    },
  });

  const claimed = Boolean(status?.alreadyClaimedToday);
  const isPending = claimMutation.isPending;

  return (
    <section aria-label="Daily Bonus" style={{ marginBottom: 12 }}>
      <button
        type="button"
        onClick={() => claimMutation.mutate()}
        disabled={!status || claimed || isPending}
        aria-label={claimed ? "Daily Bonus completed" : "Claim Daily Bonus"}
        className="angular-page-card active:scale-[0.99] transition-transform"
        style={{
          display: "flex", alignItems: "center", gap: 9, width: "100%", minHeight: 68,
          boxSizing: "border-box", padding: "8px 10px", border: "1px solid rgba(216,180,254,0.12)", borderRadius: 18,
          background: "linear-gradient(145deg, #1c1922 0%, #15141a 100%)",
          boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", textAlign: "left",
          cursor: !status || claimed || isPending ? "not-allowed" : "pointer",
        }}
      >
        <span aria-hidden="true" className="angular-cut-control" style={{ width: 42, height: 42, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #9657f5, #e143a7)", boxShadow: "0 4px 12px rgba(150,87,245,0.24)" }}><CalendarCheck size={23} strokeWidth={2.2} color="#fff" /></span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ color: "#fff", fontSize: 15, lineHeight: 1, fontWeight: 950, letterSpacing: "-0.025em" }}>DAILY BONUS</span>
          <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", color: "#f4ce48" }}>
            ${formatUserReward(DAILY_BONUS_USD)}
          </span>
        </span>
        <span className="angular-cut-control" style={{
          background: claimed || isPending ? "rgba(255,255,255,0.08)" : "linear-gradient(95deg, #8b42e8, #ce3f9f)",
          color: claimed || isPending ? "rgba(255,255,255,0.55)" : "#fff",
          border: "none", minWidth: 92, height: 38, borderRadius: 12, padding: "0 10px", fontSize: 12, fontWeight: 950,
          flexShrink: 0, letterSpacing: "0.02em", whiteSpace: "nowrap", boxShadow: claimed || isPending ? "none" : "0 5px 15px rgba(139,66,232,0.28)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>{claimed ? "Claimed" : isPending ? "Claiming" : "Claim"}</span>
      </button>
    </section>
  );
}
