import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { SpinIcon } from "@/components/BottomNav";

const cardStyle = {
  display: "flex",
  alignItems: "center",
  gap: 11,
  width: "100%",
  minHeight: 78,
  boxSizing: "border-box" as const,
  padding: "8px 10px",
  border: "1px solid rgba(216,180,254,0.16)",
  borderRadius: 18,
  background: "linear-gradient(145deg, #1c1922 0%, #15141a 100%)",
  boxShadow: "0 8px 22px rgba(0,0,0,0.23)",
  color: "#fff",
  textAlign: "left" as const,
  cursor: "pointer",
};

export default function MiniGamesSection() {
  const [, setLocation] = useLocation();
  const { data } = useQuery<any>({
    queryKey: ["/api/spin/status"],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const spins = Number(data?.availableSpins || 0);

  return (
    <section aria-label="Mini games" style={{ marginBottom: 20 }}>
      <h2 style={{ margin: "0 0 3px 4px", color: "#fff", fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: "-0.025em", textTransform: "uppercase" }}>
        Mini games
      </h2>
      <p style={{ margin: "0 0 8px 4px", color: "rgba(255,255,255,0.62)", fontSize: 12, lineHeight: 1.4 }}>
        Play our games and win rewards.
      </p>
      <button
        type="button"
        onClick={() => setLocation("/spin")}
        aria-label={`Open Wheel of Fortune, ${spins} ${spins === 1 ? "spin" : "spins"} available`}
        className="angular-page-card active:scale-[0.99] transition-transform"
        style={cardStyle}
      >
        <span aria-hidden="true" className="angular-cut-control" style={{ width: 44, height: 44, flex: "0 0 44px", display: "grid", placeItems: "center", background: "linear-gradient(145deg, #9657f5, #e143a7)", boxShadow: "0 4px 12px rgba(150,87,245,0.24)" }}>
          <SpinIcon />
        </span>
        <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: 1 }}>
          <span style={{ color: "#fff", fontSize: 15, lineHeight: 1.15, fontWeight: 900, letterSpacing: "-0.02em" }}>Wheel of Fortune</span>
          <span style={{ color: "rgba(230,232,241,0.72)", fontSize: 11, lineHeight: 1.3, fontWeight: 700 }}>
            {data ? `${spins} ${spins === 1 ? "spin" : "spins"} available` : "Loading spin balance…"}
          </span>
        </span>
        <span aria-hidden="true" style={{ color: "rgba(255,255,255,0.48)", fontSize: 22, lineHeight: 1 }}>›</span>
      </button>
    </section>
  );
}
