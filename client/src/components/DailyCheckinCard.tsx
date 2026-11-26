import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { showNotification } from "@/components/AppNotification";
import { apiRequest } from "@/lib/queryClient";

const CHECKIN_REWARDS = [20, 30, 40, 50, 60, 70, 80];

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
      showNotification(data.message || `${data.reward} Gold claimed`, "success");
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

  const dayIndex = Math.min(6, Math.max(0, Number(status?.dayIndex) || 0));
  const todayReward = CHECKIN_REWARDS[dayIndex] ?? CHECKIN_REWARDS[0];
  const claimed = Boolean(status?.alreadyClaimedToday);
  const isPending = claimMutation.isPending;

  return (
    <section aria-label="Daily Bonus" style={{ marginBottom: 10 }}>
      <button
        type="button"
        onClick={() => claimMutation.mutate()}
        disabled={!status || claimed || isPending}
        aria-label={claimed ? "Daily Bonus completed" : "Claim Daily Bonus"}
        className="angular-page-card active:scale-[0.99] transition-transform"
        style={{
          display: "flex", alignItems: "center", gap: 9, width: "100%", minHeight: 68,
          boxSizing: "border-box", padding: "8px 10px", border: 0, borderRadius: 20,
          background: "var(--giveaway-card-surface)",
          boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", textAlign: "left",
          cursor: !status || claimed || isPending ? "not-allowed" : "pointer",
        }}
      >
        <img src="/assets/gift.svg" alt="" aria-hidden="true" style={{ width: 42, height: 42, objectFit: "contain", flexShrink: 0, filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.2))" }} />
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ color: "#fff", fontSize: 15, lineHeight: 1, fontWeight: 950, letterSpacing: "-0.025em" }}>DAILY BONUS</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#f4ce48", fontSize: 16, lineHeight: 1, fontWeight: 950, fontVariantNumeric: "tabular-nums" }}>
            <img src="/assets/gold.svg" alt="" aria-hidden="true" style={{ width: 18, height: 18, objectFit: "contain" }} />{todayReward.toLocaleString()}
          </span>
        </span>
        <span className="angular-cut-control" style={{
          background: claimed || isPending ? "rgba(255,255,255,0.08)" : "#f4d044",
          color: claimed || isPending ? "rgba(255,255,255,0.55)" : "#17171a",
          border: "none", width: 72, height: 34, borderRadius: 12, padding: 0, fontSize: 12, fontWeight: 950,
          flexShrink: 0, letterSpacing: "0.02em", whiteSpace: "nowrap", boxShadow: claimed || isPending ? "none" : "0 5px 15px rgba(244,208,68,0.16)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>{claimed ? "Claimed" : isPending ? "Claiming" : "Claim"}</span>
      </button>
    </section>
  );
}
