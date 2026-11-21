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
          className="angular-page-card active:scale-[0.99] transition-transform"
          style={{
            display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 86,
            boxSizing: "border-box", padding: "12px 13px", border: 0, borderRadius: 20,
            background: "var(--giveaway-card-surface)",
            boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", textAlign: "left", cursor: claimed ? "not-allowed" : "pointer",
          }}
        >
          <img src="/assets/gift.svg" alt="" aria-hidden="true" style={{ width: 56, height: 56, objectFit: "contain", flexShrink: 0, filter: "drop-shadow(0 5px 8px rgba(0,0,0,0.2))" }} />
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
            <span style={{ color: "#fff", fontSize: 18, lineHeight: 1, fontWeight: 950, letterSpacing: "-0.035em" }}>DAILY BONUS</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#f4ce48", fontSize: 18, lineHeight: 1, fontWeight: 950, fontVariantNumeric: "tabular-nums" }}>
              <img src="/assets/gold.svg" alt="" aria-hidden="true" style={{ width: 22, height: 22, objectFit: "contain" }} />{todayReward.toLocaleString()}
            </span>
          </span>
          <span className="angular-cut-control" style={{
            background: claimed ? "rgba(255,255,255,0.08)" : "#f4d044",
            color: claimed ? "rgba(255,255,255,0.35)" : "#17171a",
            border: "none", width: 72, height: 42, borderRadius: 13, padding: 0, fontSize: 14, fontWeight: 950,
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
