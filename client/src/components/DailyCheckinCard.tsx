import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Check, ChevronRight } from "lucide-react";
import DailyCheckinSheet from "@/components/DailyCheckinSheet";

const REWARDS = [50, 60, 75, 100, 125, 150, 200];

export default function DailyCheckinCard() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data: status } = useQuery<any>({
    queryKey: ["/api/daily-checkin/status"],
    queryFn: async () => {
      const response = await fetch("/api/daily-checkin/status", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load Daily Bonus");
      return response.json();
    },
    retry: false,
  });
  const { data: appConfig } = useQuery<any>({ queryKey: ["/api/config/app"], staleTime: 5 * 60_000, retry: false });

  const dayIndex = Math.max(0, Math.min(REWARDS.length - 1, Number(status?.dayIndex) || 0));
  const reward = REWARDS[dayIndex];
  const claimed = Boolean(status?.alreadyClaimedToday);
  const streak = Math.max(0, Number(status?.streak) || 0);

  return (
    <>
      <section aria-label="Daily Check-in" style={{ marginBottom: 14 }}>
        <h2 style={{ margin: "0 0 3px 4px", color: "#fff", fontSize: 15, fontWeight: 800 }}>Daily Check-in</h2>
        <p style={{ margin: "0 0 8px 4px", color: "rgba(255,255,255,0.35)", fontSize: 12 }}>Claim your Daily Bonus and keep your streak.</p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={claimed ? "View Daily Bonus" : `Claim Day ${dayIndex + 1} Daily Bonus`}
          style={{
            display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 64,
            boxSizing: "border-box", padding: 12, border: 0, borderRadius: 16,
            background: "linear-gradient(145deg, #1a1c20 0%, #121317 100%)",
            boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", textAlign: "left", cursor: "pointer",
          }}
        >
          <span style={{ width: 38, height: 38, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 11, background: "rgba(59,130,246,0.14)", color: "#60a5fa" }}>
            {claimed ? <Check size={21} strokeWidth={2.5} /> : <CalendarDays size={21} strokeWidth={2.2} />}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", color: "rgba(255,255,255,0.52)", fontSize: 10, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {claimed ? "Today's Bonus" : `Day ${dayIndex + 1} Bonus`}{streak > 0 ? ` · ${streak} day streak` : ""}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 3 }}>
              <span style={{ color: "#fff", fontSize: 20, lineHeight: 1, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{reward}</span>
              <img src="/assets/gems-icon.svg" alt="GEM" style={{ width: 18, height: 18, objectFit: "contain" }} />
              <span style={{ color: "rgba(255,255,255,0.6)", fontSize: 10, fontWeight: 800 }}>GEM</span>
            </span>
          </span>
          <span style={{ flexShrink: 0, color: "rgba(255,255,255,0.55)", fontSize: 10, fontWeight: 900, letterSpacing: "0.04em" }}>{claimed ? "DONE" : "VIEW"}</span>
          <ChevronRight size={16} color="rgba(255,255,255,0.4)" />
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
