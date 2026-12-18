import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ChevronRight, Rocket } from "lucide-react";

// Compact Farm extras. The Today / Overview / How-to-earn / Activity sections
// were removed on request; only the Boosters shortcut remains (shown only
// when boosters are enabled).
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "10px 12px 12px", marginBottom: 10 };

export function BoosterEntryCard() {
  const [, setLocation] = useLocation();
  const { data } = useQuery<any>({
    queryKey: ["/api/boosters/status"],
    queryFn: async () => (await fetch("/api/boosters/status", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  if (!data?.enabled) return null;
  const selected = (data.boosts ?? []).find((b: any) => b.selected);
  return (
    <button type="button" onClick={() => setLocation("/boosters")} className="angular-page-card home-card-surface" aria-label="Open boosters" style={{ ...cardStyle, width: "100%", textAlign: "left", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 10 }}>
      <span style={{ width: 42, height: 42, borderRadius: 13, background: "#1E2A36", color: "#E9B64D", display: "grid", placeItems: "center", flexShrink: 0 }}><Rocket size={20} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13.5, fontWeight: 850 }}>Boosters</span>
        <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 600 }}>
          {selected ? `${selected.label}: ${selected.progress}/${selected.adsRequired} ads banked` : "Watch ads to bank a fixed DOGS bonus"}
        </span>
      </span>
      <ChevronRight size={17} color="#9AA8B6" />
    </button>
  );
}
