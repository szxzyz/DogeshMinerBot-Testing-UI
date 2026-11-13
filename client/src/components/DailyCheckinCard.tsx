import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import DailyCheckinSheet, { CHECKIN_REWARDS } from "@/components/DailyCheckinSheet";

export default function DailyCheckinCard() {
  const [open, setOpen] = useState(false);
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
  const { data: appConfig } = useQuery<any>({ queryKey: ["/api/config/app"], staleTime: 5 * 60_000, retry: false });

  const dayIndex = Math.min(6, Math.max(0, Number(status?.dayIndex) || 0));
  const dayNumber = dayIndex + 1;
  const todayReward = CHECKIN_REWARDS[dayIndex] ?? CHECKIN_REWARDS[0];
  const claimed = Boolean(status?.alreadyClaimedToday);
  const streak = Math.max(0, Number(status?.streak) || 0);

  return (
    <>
      <section aria-label="Daily Bonus" style={{ marginBottom: 14 }}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={claimed}
          aria-label={claimed ? "Daily Bonus completed" : "Open Daily Bonus"}
          style={{
            display: "flex", alignItems: "center", gap: 14, width: "100%", minHeight: 118,
            boxSizing: "border-box", padding: "16px 15px", border: 0, borderRadius: 24,
            background: "linear-gradient(145deg, #24242e 0%, #1c1c25 100%)",
            boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", textAlign: "left", cursor: claimed ? "not-allowed" : "pointer",
          }}
        >
          <img src="/assets/daily-checkin.png" alt="" aria-hidden="true" style={{ width: 78, height: 78, objectFit: "contain", flexShrink: 0, filter: "drop-shadow(0 5px 8px rgba(0,0,0,0.2))" }} />
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
            <span style={{ color: "#fff", fontSize: 22, lineHeight: 1, fontWeight: 950, letterSpacing: "-0.035em" }}>DAILY BONUS</span>
            <span style={{ color: "rgba(255,255,255,0.48)", fontSize: 12, fontWeight: 600, lineHeight: 1.2, whiteSpace: "nowrap" }}>
              Day {dayNumber} of 7 · {claimed ? "Claimed today" : "the reward is waiting"}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#f4ce48", fontSize: 22, lineHeight: 1, fontWeight: 950, fontVariantNumeric: "tabular-nums" }}>
              <img src="/assets/gems-icon.svg" alt="" aria-hidden="true" style={{ width: 28, height: 28, objectFit: "contain" }} />{todayReward.toLocaleString()}
            </span>
          </span>
          <span style={{
            background: claimed ? "rgba(255,255,255,0.08)" : "#f4d044",
            color: claimed ? "rgba(255,255,255,0.35)" : "#17171a",
            border: "none", width: 88, height: 52, borderRadius: 17, padding: 0, fontSize: 15, fontWeight: 950,
            flexShrink: 0, letterSpacing: "0.02em", whiteSpace: "nowrap", boxShadow: claimed ? "none" : "0 5px 15px rgba(244,208,68,0.16)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>{claimed ? "Claimed" : "Claim"}</span>
        </button>
      </section>
      <DailyCheckinSheet
        open={open}
        onClose={() => setOpen(false)}
        streak={streak}
        dayIndex={dayIndex}
        alreadyClaimedToday={claimed}
        adsgramBlockId={appConfig?.adsgramCheckinBlockId || ""}
        onClaimed={() => {
          setOpen(false);
          queryClient.invalidateQueries({ queryKey: ["/api/daily-checkin/status"] });
          queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
          queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
        }}
      />
    </>
  );
}
