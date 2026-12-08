import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

interface DailyEarningsSummaryProps {
  inviteCommissionPercent: number | null;
}

interface UserStats {
  todayEarnings?: number | string;
}

function formatUSD(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = value.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  const decimalPlaces = rounded.split(".")[1]?.length ?? 0;
  return `$${value.toFixed(Math.max(4, decimalPlaces))}`;
}

export default function DailyEarningsSummary({ inviteCommissionPercent }: DailyEarningsSummaryProps) {
  const { data: stats, isLoading: statsLoading, isError: statsError } = useQuery<UserStats>({
    queryKey: ["/api/user/stats"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/user/stats");
      if (!response.ok) throw new Error("Could not load earnings");
      return response.json();
    },
    staleTime: 30_000,
  });

  const todayEarnings = stats?.todayEarnings == null ? null : Number(stats.todayEarnings);

  return (
    <section
      aria-label="Daily earning summary"
      className="angular-page-card home-card-surface"
      style={{
        marginBottom: 16,
        padding: "12px 14px",
        background: "#15131F",
        color: "#FFFFFF",
        "--section-accent": "#4936D5",
        "--section-glow": "rgba(73,54,213,0.08)",
        "--section-shadow": "rgba(73,54,213,0.06)",
        "--section-border": "rgba(117,101,234,0.20)",
      } as React.CSSProperties}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <h2 style={{ margin: 0, color: "#FFFFFF", fontSize: 15, lineHeight: 1.2, fontWeight: 900 }}>
          Daily earning summary
        </h2>
        <span style={{ color: "#FFC928", fontSize: 12, lineHeight: 1.2, fontWeight: 900, whiteSpace: "nowrap" }}>
          $0.0092 / day
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 5, marginTop: 10 }}>
        {[
          ["Bonus", "$0.0001", "#e35b67"],
          ["Ads", "3 × $0.0001", "#f0a142"],
          ["Sponsored", "$0.0002", "#6e91aa"],
          ["Visits", "43", "#55a0b2"],
        ].map(([label, value, color]) => (
          <div key={label} style={{ minWidth: 0, padding: "7px 5px", borderRadius: 10, background: "#101015", textAlign: "center" }}>
            <div style={{ overflow: "hidden", color: "#A9A5B8", fontSize: 9, lineHeight: 1.15, fontWeight: 750, textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</div>
            <strong style={{ display: "block", marginTop: 4, overflow: "hidden", color, fontSize: 10, lineHeight: 1.15, fontWeight: 900, textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</strong>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 9 }}>
        <span style={{ color: "#A9A5B8", fontSize: 10, lineHeight: 1.25, fontWeight: 700 }}>Earned today</span>
        <strong style={{ color: "#20D987", fontSize: 14, lineHeight: 1.1, fontWeight: 900 }}>
          {statsLoading ? "…" : statsError || todayEarnings === null || !Number.isFinite(todayEarnings) ? "—" : formatUSD(todayEarnings)}
        </strong>
      </div>
      <p style={{ margin: "6px 0 0", color: "#777386", fontSize: 9, lineHeight: 1.35 }}>
        Complete all daily tasks to reach the target. {inviteCommissionPercent !== null ? `Referrals add ${inviteCommissionPercent}% extra.` : ""}
      </p>
    </section>
  );
}
