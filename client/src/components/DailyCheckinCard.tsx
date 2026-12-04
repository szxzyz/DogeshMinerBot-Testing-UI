import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatUserReward } from "@/lib/rewardFormat";
import { CalendarCheck } from "lucide-react";
import DailyCheckinSheet from "@/components/DailyCheckinSheet";

const DAILY_BONUS_USD = 0.005;

export default function DailyCheckinCard() {
  const [sheetOpen, setSheetOpen] = useState(false);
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

  const claimed = Boolean(status?.alreadyClaimedToday);
  const openSheet = () => {
    if (status && !claimed) setSheetOpen(true);
  };
  const refreshCheckin = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/daily-checkin/status"] });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
  };

  return (
    <>
      <section aria-label="Daily Check-in Reward" style={{ marginBottom: 12 }}>
        <button
          type="button"
          onClick={openSheet}
          disabled={!status || claimed}
          aria-label={claimed ? "Daily Check-in Reward completed" : "Open Daily Check-in Reward"}
          className="angular-page-card active:scale-[0.99] transition-transform"
          style={{
            display: "flex", alignItems: "center", gap: 9, width: "100%", minHeight: 68,
            boxSizing: "border-box", padding: "8px 10px", border: "none", borderRadius: 18,
            background: "#1E1E26",
            boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", textAlign: "left",
            cursor: !status || claimed ? "not-allowed" : "pointer",
          }}
        >
          <span aria-hidden="true" className="angular-cut-control" style={{ width: 42, height: 42, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #4285f4, #5b4be7)", boxShadow: "0 4px 12px rgba(66,133,244,0.22)" }}><CalendarCheck size={23} strokeWidth={2.2} color="#fff" /></span>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ color: "#fff", fontSize: 13, lineHeight: 1, fontWeight: 800, letterSpacing: "0" }}>Daily Check-in Reward</span>
            <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", color: "#f4ce48" }}>
              ${formatUserReward(DAILY_BONUS_USD)}
            </span>
          </span>
          <span className="angular-cut-control liquid-glass-button" style={{
            background: claimed ? "rgba(255,255,255,0.08)" : "linear-gradient(90deg, #168cff, #2878df)",
            color: claimed ? "rgba(255,255,255,0.55)" : "#fff",
            border: "none", minWidth: 92, height: 38, borderRadius: 12, padding: "0 10px", fontSize: 12, fontWeight: 950,
            flexShrink: 0, letterSpacing: "0.02em", whiteSpace: "nowrap", boxShadow: claimed ? "none" : "0 5px 15px rgba(107,33,168,0.24)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>{claimed ? "Claimed" : "Claim"}</span>
        </button>
      </section>
      <DailyCheckinSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        streak={Math.max(0, Number(status?.streak) || 0)}
        dayIndex={Math.min(6, Math.max(0, Number(status?.dayIndex) || 0))}
        alreadyClaimedToday={claimed}
        onClaimed={() => {
          setSheetOpen(false);
          refreshCheckin();
        }}
      />
    </>
  );
}
