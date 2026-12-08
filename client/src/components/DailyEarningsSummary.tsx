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
  const adTarget = settingsLoading || settingsError || adPotential === null ? "—" : formatUSD(adPotential);

  return (
    <section aria-label="Complete all tasks earning summary" className="angular-page-card home-card-surface" style={{ marginBottom: 16, padding: "13px 14px", background: "#242424", color: "#EFEFEF", "--section-accent": "#3670FF", "--section-glow": "rgba(54, 112, 255,0.08)", "--section-shadow": "rgba(54, 112, 255,0.06)", "--section-border": "rgba(107, 148, 255,0.20)" } as React.CSSProperties}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, color: "#EFEFEF", fontSize: 16, lineHeight: 1.15, fontWeight: 900 }}>💰 Complete all tasks</h2>
          <p style={{ margin: "5px 0 0", color: "#A3A3A3", fontSize: 10, lineHeight: 1.3 }}>Earn from the rewards currently available in the app</p>
        </div>
        <div style={{ flex: "0 0 auto", textAlign: "right" }}>
          <strong style={{ display: "block", color: "#F9D601", fontSize: 15, lineHeight: 1 }}>{adTarget}</strong>
          <span style={{ color: "#8A8A8A", fontSize: 9 }}>ad potential today</span>
        </div>
      </div>

      <div style={{ height: 6, margin: "12px 0 8px", overflow: "hidden", borderRadius: 999, background: "#1E1E1E" }}>
        <span style={{ display: "block", width: "0%", height: "100%", borderRadius: 999, background: "linear-gradient(90deg, #3670FF, #6B94FF)" }} />
      </div>

      <div style={{ display: "grid", gap: 0 }}>
        {[
          ["🎁", "Daily Bonus", "Daily check-in", "$0.0050", "#F9D601"],
          ["▶️", "Reward ads", "Uses current ad settings", adTarget, "#6B94FF"],
          ["📋", "Sponsored tasks", "Game / social rewards vary", "Variable", "#A3A3A3"],
          ["🔗", "Daily visits", "Rules not configured yet", "—", "#A3A3A3"],
        ].map(([icon, title, detail, reward, color]) => (
          <div key={title} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 39, borderTop: "1px solid rgba(255,255,255,.07)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
              <span style={{ width: 22, textAlign: "center", fontSize: 15 }}>{icon}</span>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: "block", color: "#EFEFEF", fontSize: 11, lineHeight: 1.15 }}>{title}</strong>
                <span style={{ display: "block", overflow: "hidden", color: "#8A8A8A", fontSize: 9, lineHeight: 1.15, textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{detail}</span>
              </div>
            </div>
            <strong style={{ flex: "0 0 auto", color, fontSize: 10, lineHeight: 1.15, fontWeight: 900 }}>{reward}</strong>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 9, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,.07)" }}>
        <span style={{ color: "#A3A3A3", fontSize: 10, fontWeight: 700 }}>Earned today</span>
        <strong style={{ color: "#F9D601", fontSize: 14, lineHeight: 1.1, fontWeight: 900 }}>{statsLoading ? "…" : statsError || todayEarnings === null || !Number.isFinite(todayEarnings) ? "—" : formatUSD(todayEarnings)}</strong>
      </div>
      {inviteCommissionPercent !== null && <p style={{ margin: "6px 0 0", color: "#8A8A8A", fontSize: 9, lineHeight: 1.3 }}>Referrals add {inviteCommissionPercent}% extra.</p>}
    </section>
  );
}
