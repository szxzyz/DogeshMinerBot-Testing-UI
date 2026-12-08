interface DailyEarningsSummaryProps {
  inviteCommissionPercent: number | null;
}

// Display-only values from the reference mockup. Daily visits remain a placeholder
// until their completion and reward logic is provided.
const summaryRows = [
  { icon: "🎁", label: "Daily Bonus", progress: "$0.0000 / $0.0001" },
  { icon: "▶️", label: "Reward ads (0/3)", progress: "$0.0000 / $0.0003" },
  { icon: "📋", label: "Sponsored tasks (0/1)", progress: "$0.0000 / $0.0002" },
  { icon: "🔗", label: "Daily visits (0/43)", progress: "$0.0000 / $0.0086" },
];

export default function DailyEarningsSummary({ inviteCommissionPercent }: DailyEarningsSummaryProps) {
  return (
    <section
      aria-label="Complete all tasks"
      className="angular-page-card home-card-surface"
      style={{
        marginBottom: 16,
        padding: "16px 14px",
        background: "#15131F",
        color: "#FFFFFF",
        "--section-accent": "#4936D5",
        "--section-glow": "rgba(73,54,213,0.08)",
        "--section-shadow": "rgba(73,54,213,0.06)",
        "--section-border": "rgba(117,101,234,0.20)",
      } as React.CSSProperties}
    >
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "start", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ display: "flex", alignItems: "center", gap: 7, margin: 0, color: "#FFFFFF", fontSize: 18, lineHeight: 1.15, fontWeight: 900 }}>
            <span aria-hidden="true">💰</span>
            Complete all tasks
          </h2>
          <p style={{ margin: "5px 0 0", color: "#A9A5B8", fontSize: 13, lineHeight: 1.35 }}>
            Bonus + 3 ads + 1 sponsored + 43 channel visits
          </p>
        </div>
        <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
          <strong style={{ display: "block", color: "#7565EA", fontSize: "clamp(28px, 8vw, 36px)", lineHeight: 1, fontWeight: 950 }}>$0.0092</strong>
          <span style={{ color: "#777386", fontSize: 11, fontWeight: 700 }}>per day</span>
        </div>
      </div>

      <div aria-hidden="true" style={{ height: 8, margin: "12px 0 8px", overflow: "hidden", borderRadius: 999, background: "rgba(255,255,255,0.12)" }}>
        <div style={{ width: "0%", height: "100%", borderRadius: 999, background: "#FFC928" }} />
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, color: "#A9A5B8", fontSize: 12, lineHeight: 1.3, fontWeight: 750 }}>
        <span>Earned today <strong style={{ color: "#20D987" }}>$0.0000</strong></span>
        <strong style={{ color: "#FFC928", whiteSpace: "nowrap" }}>$0.0092 left</strong>
      </div>

      <div style={{ display: "grid", gap: 10, marginTop: 15 }}>
        {summaryRows.map((row) => (
          <div key={row.label} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: 8, color: "#FFFFFF", fontSize: 13, lineHeight: 1.25, fontWeight: 750 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 0 }}>
              <span aria-hidden="true" style={{ flex: "0 0 auto", fontSize: 15 }}>{row.icon}</span>
              <span>{row.label}</span>
            </span>
            <span style={{ color: "#A9A5B8", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>{row.progress}</span>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 14, paddingTop: 11, borderTop: "1px dashed rgba(169,165,184,0.24)", color: "#A9A5B8", fontSize: 12, lineHeight: 1.5 }}>
        <p style={{ margin: 0 }}>Do this every day: ≈ <strong style={{ color: "#FFFFFF" }}>$0.0644</strong> per week · ≈ <strong style={{ color: "#FFFFFF" }}>$0.2760</strong> per month.</p>
        <p style={{ margin: 0 }}>Plus <strong style={{ color: "#FFFFFF" }}>$0.0086</strong> one-time for joining 43 more channels.</p>
        <p style={{ margin: 0 }}>Invite friends to earn an extra <strong style={{ color: "#FFFFFF" }}>{inviteCommissionPercent === null ? "—" : `${inviteCommissionPercent}%`}</strong> of what they earn.</p>
      </div>

      <div style={{ marginTop: 12, padding: "10px 11px", borderRadius: 14, border: "1px solid rgba(255,201,40,0.22)", background: "rgba(255,201,40,0.10)", color: "#FFD84D", fontSize: 12, lineHeight: 1.4, fontWeight: 800 }}>
        <div>🏆 Finish all of these to count today as a full contest day:</div>
        <div style={{ marginTop: 3 }}>🎁 Bonus × · ▶️ Ads 0/3 · 🔗 Visits 0/43</div>
      </div>
    </section>
  );
}
