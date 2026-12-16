import { Brain, Calculator, ChevronRight, Grid2X2, Timer } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";

type Game = { id: string; name: string; description: string; icon: typeof Brain; color: string; glow: string; mark: string };
const GAMES: Game[] = [
  { id: "flip-sense", name: "Flip Sense", description: "Find all matching pairs before time runs out.", icon: Brain, color: "#bba7ff", glow: "rgba(143,105,255,.20)", mark: "PAIRS" },
  { id: "sliding-sense", name: "Sliding Sense", description: "Slide every tile into the right order.", icon: Grid2X2, color: "#67e7da", glow: "rgba(34,211,197,.18)", mark: "PUZZLE" },
  { id: "calculate-fast", name: "Calculate Fast", description: "Solve quick-fire sums in a one-minute round.", icon: Calculator, color: "#ffca75", glow: "rgba(251,169,66,.18)", mark: "MATH" },
];

type Status = { played: number; dailyLimit: number; remaining: number; rewardUsd: string };
export default function MiniGamesSection() {
  const [, setLocation] = useLocation();
  const { data, isLoading } = useQuery<Status>({
    queryKey: ["/api/mini-games/status"],
    queryFn: async () => { const response = await apiRequest("GET", "/api/mini-games/status"); if (!response.ok) throw new Error("Could not load game limit"); return response.json(); },
    staleTime: 20_000,
  });
  const remaining = data?.remaining ?? 5;
  return <section aria-label="Mini games" className="arcade-games-section">
    <style>{`
      .arcade-games-section{margin:18px 0 24px;color:#f8f7ff}.arcade-games-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin:0 2px 12px}.arcade-games-heading h2{margin:0;font-size:20px;line-height:1.1;font-weight:950;letter-spacing:-.045em}.arcade-games-heading p{margin:5px 0 0;color:rgba(233,230,244,.58);font-size:11px}.arcade-limit-pill{flex:none;border:1px solid rgba(255,255,255,.09);border-radius:999px;background:#15141b;color:#dcd8e9;padding:7px 9px;font-size:10px;font-weight:800;white-space:nowrap}.arcade-game-list{display:grid;gap:10px}.arcade-game-card{--game-color:#bba7ff;--game-glow:rgba(143,105,255,.2);position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:86px;padding:13px;border:1px solid rgba(255,255,255,.08);border-radius:19px;background:linear-gradient(105deg,var(--game-glow),rgba(20,19,27,.9) 46%),#14131a;color:#fff;text-align:left;cursor:pointer;overflow:hidden;transition:transform .16s,border-color .16s}.arcade-game-card:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--game-color),transparent 58%)}.arcade-game-card:active{transform:scale(.99)}.arcade-game-icon{width:49px;height:49px;flex:none;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--game-color),transparent 66%);border-radius:15px;background:color-mix(in srgb,var(--game-color),#17151f 88%);color:var(--game-color);box-shadow:0 5px 16px var(--game-glow)}.arcade-game-copy{flex:1;min-width:0}.arcade-game-copy strong{display:block;font-size:14px;font-weight:900;letter-spacing:-.02em}.arcade-game-copy small{display:block;margin-top:4px;color:rgba(233,230,244,.56);font-size:10px;line-height:1.35}.arcade-game-meta{display:flex;align-items:center;gap:5px;margin-top:7px;color:var(--game-color);font-size:9px;font-weight:850;letter-spacing:.07em;text-transform:uppercase}.arcade-game-arrow{color:rgba(255,255,255,.62);flex:none}.arcade-rules-strip{display:flex;align-items:center;justify-content:center;gap:6px;margin:11px 2px 0;color:rgba(233,230,244,.48);font-size:10px;text-align:center}.arcade-rules-strip b{color:#e9d5ff}.arcade-game-card:disabled{opacity:.52;cursor:not-allowed;transform:none}
    `}</style>
    <div className="arcade-games-heading">
      <div><h2>Mini games</h2><p>Three quick challenges. One minute per round.</p></div>
      <span className="arcade-limit-pill">{isLoading ? "…" : `${remaining}/5 rounds left`}</span>
    </div>
    <div className="arcade-game-list">
      {GAMES.map(({ id, name, description, icon: Icon, color, glow, mark }) => <button key={id} type="button" className="arcade-game-card" style={{ "--game-color": color, "--game-glow": glow } as React.CSSProperties} disabled={remaining <= 0} onClick={() => setLocation(`/game/${id}`)}>
        <span className="arcade-game-icon"><Icon size={23} strokeWidth={2.2} /></span>
        <span className="arcade-game-copy"><strong>{name}</strong><small>{description}</small><span className="arcade-game-meta"><Timer size={12} /> 1 min <span aria-hidden="true">·</span> {mark}</span></span>
        <ChevronRight className="arcade-game-arrow" size={18} />
      </button>)}
    </div>
    <p className="arcade-rules-strip">Complete a round for <b>$0.001</b> · Optional verified ad doubles it to <b>$0.002</b></p>
  </section>;
}
