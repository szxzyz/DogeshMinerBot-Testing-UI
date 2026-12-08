import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

interface DailyEarningsSummaryProps {
  inviteCommissionPercent: number | null;
}

interface AppSettings {
  adsgramEnabled?: boolean;
  adsgramAdLimit?: number | string;
  adsgramRewardPerAd?: number | string;
  monetagEnabled?: boolean;
  monetagAdLimit?: number | string;
  monetagRewardPerAd?: number | string;
  gigapubEnabled?: boolean;
  gigapubAdLimit?: number | string;
  gigapubRewardPerAd?: number | string;
  usladsEnabled?: boolean;
  usladsAdLimit?: number | string;
  usladsRewardPerAd?: number | string;
}

interface UserStats {
  todayEarnings?: number | string;
}

const AD_PROVIDERS = ["adsgram", "monetag", "gigapub", "uslads"] as const;

function getConfiguredAdPotential(settings: AppSettings): number | null {
  let total = 0;

  for (const provider of AD_PROVIDERS) {
    if (settings[`${provider}Enabled` as keyof AppSettings] === false) continue;

    const limit = Number(settings[`${provider}AdLimit` as keyof AppSettings]);
    const reward = Number(settings[`${provider}RewardPerAd` as keyof AppSettings]);
    if (!Number.isFinite(limit) || limit < 0 || !Number.isFinite(reward) || reward < 0) return null;
    total += limit * reward;
  }

  return total;
}

function formatUSD(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = value.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  const decimalPlaces = rounded.split(".")[1]?.length ?? 0;
  return `$${value.toFixed(Math.max(4, decimalPlaces))}`;
}

export default function DailyEarningsSummary({ inviteCommissionPercent }: DailyEarningsSummaryProps) {
  const { data: settings, isLoading: settingsLoading, isError: settingsError } = useQuery<AppSettings>({
    queryKey: ["/api/app-settings"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/app-settings");
      if (!response.ok) throw new Error("Could not load app settings");
      return response.json();
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const { data: stats, isLoading: statsLoading, isError: statsError } = useQuery<UserStats>({
    queryKey: ["/api/user/stats"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/user/stats");
      if (!response.ok) throw new Error("Could not load earnings");
      return response.json();
    },
    staleTime: 30_000,
  });

  const adPotential = settings ? getConfiguredAdPotential(settings) : null;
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
        {inviteCommissionPercent !== null && (
          <span style={{ color: "#FFC928", fontSize: 11, lineHeight: 1.2, fontWeight: 800, whiteSpace: "nowrap" }}>
            Referral {inviteCommissionPercent}%
          </span>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
        <div style={{ minWidth: 0, padding: "9px 10px", borderRadius: 12, background: "#101015" }}>
          <div style={{ color: "#A9A5B8", fontSize: 11, lineHeight: 1.2, fontWeight: 700 }}>Ad potential today</div>
          <strong style={{ display: "block", marginTop: 4, color: "#7565EA", fontSize: 18, lineHeight: 1.1, fontWeight: 900 }}>
            {settingsLoading ? "…" : settingsError || adPotential === null ? "—" : formatUSD(adPotential)}
          </strong>
        </div>
        <div style={{ minWidth: 0, padding: "9px 10px", borderRadius: 12, background: "#101015" }}>
          <div style={{ color: "#A9A5B8", fontSize: 11, lineHeight: 1.2, fontWeight: 700 }}>Earned today</div>
          <strong style={{ display: "block", marginTop: 4, color: "#20D987", fontSize: 18, lineHeight: 1.1, fontWeight: 900 }}>
            {statsLoading ? "…" : statsError || todayEarnings === null || !Number.isFinite(todayEarnings) ? "—" : formatUSD(todayEarnings)}
          </strong>
        </div>
      </div>

      <p style={{ margin: "7px 0 0", color: "#777386", fontSize: 10, lineHeight: 1.35 }}>
        Ad potential uses current admin-set rewards and daily limits; earned amount is your actual app total.
      </p>
    </section>
  );
}
