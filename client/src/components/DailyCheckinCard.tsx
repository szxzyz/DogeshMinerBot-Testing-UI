import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import DailyCheckinSheet from "@/components/DailyCheckinSheet";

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
  const claimed = Boolean(status?.alreadyClaimedToday);
  const streak = Math.max(0, Number(status?.streak) || 0);

  return (
    <>
      <section aria-label="Daily Check-in" style={{ marginBottom: 14 }}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={claimed}
          aria-label={claimed ? "Daily check-in completed" : "Open daily check-in"}
          style={{
            display: "flex", alignItems: "center", gap: 14, width: "100%", minHeight: 70,
            boxSizing: "border-box", padding: 16, border: 0, borderRadius: 16,
            background: "linear-gradient(145deg, #1a1c20 0%, #121317 100%)",
            boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", textAlign: "left", cursor: claimed ? "not-allowed" : "pointer",
          }}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
            <polyline points="9 16 11 18 15 14" />
          </svg>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ color: "#fff", fontSize: 15, fontWeight: 800 }}>Daily Check-In</span>
            <span style={{ color: "rgba(255,255,255,0.45)", fontSize: 11, fontWeight: 600, lineHeight: 1.25 }}>
              Day {dayNumber} of 7 - {claimed ? "Claimed today" : "The reward is waiting"}
            </span>
          </span>
          <span style={{
            background: claimed ? "rgba(255,255,255,0.06)" : "linear-gradient(135deg, #2563eb, #3b82f6)",
            color: claimed ? "rgba(255,255,255,0.3)" : "#fff",
            border: "none", width: 92, height: 38, borderRadius: 12, padding: 0, fontSize: 12, fontWeight: 800,
            flexShrink: 0, letterSpacing: "0.03em", whiteSpace: "nowrap", boxShadow: claimed ? "none" : "0 2px 12px rgba(37,99,235,0.4)",
            display: "flex", alignItems: "center", justifyContent: "center", textTransform: "lowercase",
          }}>{claimed ? "claimed" : "claim"}</span>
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
