import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, Star, Ban, Ticket, PiggyBank, Sparkles } from "lucide-react";
import Layout from "@/components/Layout";
import { showNotification } from "@/components/AppNotification";
import { formatUserReward } from "@/lib/rewardFormat";
import { formatDogs } from "@/lib/currency";

// Bonus Wheel (reference layout): jackpot banner, animated 9-segment wheel,
// credits + SPIN controls and a prize table. The outcome is decided entirely
// server-side (POST /api/bonus/spin); the wheel only animates to the segment
// index the server returns. Amounts are DOGS, capped server-side.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)" };

type Seg = { label: string; type: string; rarity: string; color: string; amountUsd?: number; minUsd?: number; maxUsd?: number };

function segDisplay(s: Seg): string {
  if (s.type === "cash") return formatDogs(s.amountUsd ?? 0);
  if (s.type === "lucky") return `${formatDogs(s.minUsd ?? 0)}–${formatDogs(s.maxUsd ?? 0)}`;
  if (s.type === "extra_spin") return "+1 spin";
  return "No reward";
}

function polar(cx: number, cy: number, r: number, degFromTop: number) {
  const rad = (degFromTop * Math.PI) / 180;
  return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)];
}

function arcPath(cx: number, cy: number, r: number, start: number, end: number) {
  const [x1, y1] = polar(cx, cy, r, start);
  const [x2, y2] = polar(cx, cy, r, end);
  const large = end - start > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
}

export default function SpinWheel() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const rotationRef = useRef(0);

  const { data, isLoading, refetch } = useQuery<any>({
    queryKey: ["/api/bonus/spin/status"],
    queryFn: async () => (await fetch("/api/bonus/spin/status", { credentials: "include" })).json(),
    retry: false, staleTime: 15_000,
  });

  const segments: Seg[] = data?.segments ?? [];
  const enabled = !!data?.enabled;
  const spinsLeft = Math.max(0, Number(data?.spinsLeft ?? 0));
  const jackpotMax = Math.max(0, Number(data?.jackpotMax ?? 0));
  const arc = segments.length > 0 ? 360 / segments.length : 40;

  const lights = useMemo(() => Array.from({ length: 24 }, (_, i) => polar(150, 150, 145, (i * 360) / 24)), []);

  const doSpin = async () => {
    if (spinning || !enabled || spinsLeft <= 0) return;
    setSpinning(true);
    try {
      const res = await fetch("/api/bonus/spin", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" } });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) throw new Error(result?.message || "Spin failed");
      const idx = Number(result.segmentIndex ?? 0);
      const center = idx * arc + arc / 2;
      const jitter = (Math.random() * 2 - 1) * Math.max(0, arc / 2 - 8);
      const current = rotationRef.current;
      const base = Math.ceil(current / 360) * 360 + 360 * 5;
      const delta = (360 - (center % 360)) % 360;
      const target = base + delta + jitter;
      rotationRef.current = target;
      setRotation(target);
      window.setTimeout(() => {
        setSpinning(false);
        if (result.amountUsd > 0) showNotification(`You won ${formatDogs(result.amountUsd)}`, "success");
        else if (result.type === "extra_spin") showNotification("+1 spin added", "success");
        else showNotification("No reward this spin — try again", "info");
        queryClient.invalidateQueries({ queryKey: ["/api/bonus/spin/status"] });
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
        void refetch();
      }, 4600);
    } catch (e: any) {
      setSpinning(false);
      showNotification(e?.message || "Spin failed", "error");
    }
  };

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 950, letterSpacing: "-0.03em" }}>Bonus Wheel</h1>
        </header>

        {isLoading ? (
          <p style={{ color: "#9AA8B6", fontSize: 12 }}>Loading wheel…</p>
        ) : !enabled ? (
          <section className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: 20, textAlign: "center" }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 850 }}>Bonus wheel is turned off</p>
            <p style={{ margin: "6px 0 0", color: "#9AA8B6", fontSize: 11.5, lineHeight: 1.5 }}>Check back later — when it's enabled, you'll find free spins here.</p>
          </section>
        ) : (
          <>
            {jackpotMax > 0 && (
              <section className="angular-page-card home-card-surface" aria-label="Jackpot" style={{ ...cardStyle, padding: "12px", textAlign: "center", marginBottom: 12 }}>
                <span style={{ color: "#E9B64D", fontSize: 15, fontWeight: 950, letterSpacing: "0.08em" }}>★ JACKPOT</span>
                <span style={{ color: "#9AA8B6", fontSize: 12.5, fontWeight: 700, marginLeft: 8 }}>up to {formatDogs(jackpotMax)}</span>
              </section>
            )}

            <section aria-label="Bonus wheel" style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "4px 0 2px" }}>
              <span aria-hidden="true" style={{ width: 0, height: 0, borderLeft: "13px solid transparent", borderRight: "13px solid transparent", borderTop: "20px solid #f472b6", marginBottom: -6, zIndex: 2, filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.45))" }} />
              <svg viewBox="0 0 300 300" style={{ width: "min(330px, 92vw)", height: "auto", display: "block" }} role="img" aria-label="Prize wheel">
                <circle cx="150" cy="150" r="147" fill="#0b1220" stroke="#326B9C" strokeWidth="2" />
                {lights.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r="3" fill="#fde68a" opacity="0.9" />
                ))}
                <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: "150px 150px", transition: "transform 4.5s cubic-bezier(.12,.8,.16,1)" }}>
                  {segments.map((s, i) => {
                    const start = i * arc;
                    const end = start + arc;
                    const [tx, ty] = polar(150, 150, 108, start + arc / 2);
                    return (
                      <g key={i}>
                        <path d={arcPath(150, 150, 138, start, end)} fill={s.color} stroke="#0b1220" strokeWidth="2" />
                        <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="900" fill="#0b1220" transform={`rotate(${start + arc / 2} ${tx} ${ty})`}>
                          {s.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="150" cy="150" r="27" fill="#0b1220" stroke="#326B9C" strokeWidth="2" />
                  <text x="150" y="152" textAnchor="middle" dominantBaseline="middle" fontSize="24" fill="#E9B64D">★</text>
                </g>
              </svg>
            </section>

            <div style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: 10, marginTop: 14, alignItems: "stretch" }}>
              <section className="angular-page-card home-card-surface" aria-label="Spins left" style={{ ...cardStyle, padding: "10px 12px", textAlign: "center" }}>
                <div style={{ ...labelStyle, color: "#E9B64D" }}>CREDITS</div>
                <div style={{ fontSize: 26, fontWeight: 950, color: "#E9B64D", lineHeight: 1.1 }}>{spinsLeft}<span style={{ fontSize: 11, marginLeft: 5 }}>READY</span></div>
              </section>
              <button type="button" onClick={doSpin} disabled={spinning || spinsLeft <= 0} className="angular-cut-control" style={{ minHeight: 54, border: 0, cursor: spinning || spinsLeft <= 0 ? "default" : "pointer", background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff", fontSize: 19, fontWeight: 950, letterSpacing: "0.06em", opacity: spinning || spinsLeft <= 0 ? 0.55 : 1 }}>
                {spinning ? "SPINNING…" : spinsLeft <= 0 ? "NO SPINS LEFT" : "SPIN!"}
              </button>
            </div>

            <div style={{ ...labelStyle, margin: "18px 4px 10px" }}>PRIZE TABLE</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              {segments.map((s, i) => {
                const rarityColor = s.rarity === "LEGENDARY" ? "#E9B64D" : s.rarity === "EPIC" ? "#c084fc" : s.rarity === "RARE" ? "#38bdf8" : "#9AA8B6";
                return (
                  <section key={i} className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: "12px 6px 0", textAlign: "center", overflow: "hidden" }}>
                    <span style={{ width: 38, height: 38, margin: "0 auto", borderRadius: 12, background: s.color, color: "#0b1220", display: "grid", placeItems: "center" }}>
                      {s.type === "extra_spin" ? <Ticket size={19} /> : s.type === "miss" ? <Ban size={19} /> : s.type === "lucky" ? <Sparkles size={19} /> : <PiggyBank size={19} />}
                    </span>
                    <div style={{ fontSize: 12.5, fontWeight: 900, marginTop: 8, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{segDisplay(s)}</div>
                    <div style={{ marginTop: 8, marginLeft: -6, marginRight: -6, background: rarityColor, color: "#17212C", fontSize: 9, fontWeight: 950, letterSpacing: "0.1em", padding: "4px 0" }}>{s.rarity}</div>
                  </section>
                );
              })}
            </div>
            <p style={{ margin: "12px 4px 0", fontSize: 11, color: "#9AA8B6", fontWeight: 600, lineHeight: 1.5, display: "flex", alignItems: "center", gap: 5 }}>
              <Star size={12} color="#E9B64D" /> Winnings are credited in DOGS when the wheel stops. Daily free spins refresh at the UTC reset.
            </p>
          </>
        )}
      </main>
    </Layout>
  );
}
