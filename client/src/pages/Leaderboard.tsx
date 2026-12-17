import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, Trophy } from "lucide-react";
import Layout from "@/components/Layout";

// Adapted from the reference Leaderboard screens: podium top-3, ranked rows,
// and a sticky YOU bar. Amounts are real USD lifetime earnings from
// GET /api/leaderboard (no country flags — the app stores no per-user country).
const GRAD = "linear-gradient(145deg, #7fdcc4 0%, #4cc3ae 55%, #2fa68f 100%)";

function Avatar({ name, url, size = 44 }: { name: string; url?: string | null; size?: number }) {
  if (url) return <img src={url} alt="" style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />;
  return (
    <span style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", background: "rgba(255,255,255,0.12)", color: "#fff", fontWeight: 800, fontSize: size * 0.4 }}>
      {(name || "U").trim().charAt(0).toUpperCase()}
    </span>
  );
}

export default function Leaderboard() {
  const [, setLocation] = useLocation();
  const { data, isLoading } = useQuery<any>({ queryKey: ["/api/leaderboard"], retry: false, staleTime: 30_000 });
  const top: any[] = data?.top ?? [];
  const podium = [top[1], top[0], top[2]];
  const medals = ["#c7ccd4", "#f5c542", "#e08a4c"];

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-3 pb-32 text-white" style={{ background: "radial-gradient(120% 60% at 50% 0%, #0d2b24 0%, #05110e 60%)" }}>
        <header style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} style={{ width: 38, height: 38, borderRadius: 12, border: "1px solid rgba(255,255,255,0.16)", background: "rgba(255,255,255,0.06)", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer" }}>
            <ArrowLeft size={18} />
          </button>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>Leaderboard</h1>
        </header>

        {isLoading ? (
          <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 13 }}>Loading rankings…</p>
        ) : top.length === 0 ? (
          <section style={{ borderRadius: 24, padding: 28, textAlign: "center", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.09)" }}>
            <Trophy size={28} color="#7fdcc4" style={{ margin: "0 auto 10px" }} />
            <p style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>No ranked earners yet</p>
            <p style={{ margin: "6px 0 0", color: "rgba(255,255,255,0.55)", fontSize: 12 }}>Complete tasks and watch ads to appear here.</p>
          </section>
        ) : (
          <>
            <section style={{ borderRadius: 24, padding: "16px 14px 14px", background: "linear-gradient(160deg, rgba(245,197,66,0.16), rgba(255,255,255,0.04))", border: "1px solid rgba(245,197,66,0.35)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <span style={{ color: "#f5c542", fontSize: 11, fontWeight: 900, letterSpacing: "0.14em" }}>LEADERBOARD</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 800, color: "#7fdcc4", border: "1px solid rgba(127,220,196,0.5)", borderRadius: 999, padding: "3px 10px" }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#34d399" }} /> Live
                </span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr 1fr", gap: 8, alignItems: "end" }}>
                {podium.map((u: any, i: number) => {
                  const place = [2, 1, 3][i];
                  if (!u) return <div key={i} />;
                  return (
                    <div key={u.id} style={{ textAlign: "center" }}>
                      <div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
                        <span style={{ borderRadius: "50%", padding: place === 1 ? 4 : 3, border: `2px solid ${medals[place - 1]}`, display: "inline-flex" }}>
                          <Avatar name={u.name} url={u.profileImageUrl} size={place === 1 ? 56 : 44} />
                        </span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{u.name}{u.isMe ? " (You)" : ""}</div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: medals[place - 1] }}>${Number(u.totalEarned || 0).toFixed(2)}</div>
                      <div style={{ marginTop: 8, height: place === 1 ? 64 : place === 2 ? 44 : 34, borderRadius: "14px 14px 0 0", background: place === 1 ? GRAD : "rgba(255,255,255,0.08)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 900, color: place === 1 ? "#06352a" : "#fff" }}>
                        {place}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section style={{ marginTop: 14, borderRadius: 24, padding: "8px 16px", background: "rgba(255,255,255,0.045)", border: "1px solid rgba(255,255,255,0.09)" }}>
              <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 11, fontWeight: 900, letterSpacing: "0.14em", padding: "10px 0 4px" }}>MORE EARNERS</div>
              {top.slice(3).map((u: any, idx: number) => (
                <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderTop: "1px solid rgba(255,255,255,0.07)", opacity: u.isMe ? 1 : 0.95 }}>
                  <span style={{ width: 26, fontWeight: 900, color: "rgba(255,255,255,0.55)" }}>{idx + 4}</span>
                  <Avatar name={u.name} url={u.profileImageUrl} size={38} />
                  <span style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{u.name}{u.isMe ? " (You)" : ""}</span>
                  <span style={{ textAlign: "right" }}>
                    <span style={{ display: "block", color: "#7fdcc4", fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>${Number(u.totalEarned || 0).toFixed(2)}</span>
                    <span style={{ fontSize: 9, color: "rgba(255,255,255,0.4)", fontWeight: 800 }}>USD EARNED</span>
                  </span>
                </div>
              ))}
            </section>
          </>
        )}

        {data?.me && (
          <div style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 96, width: "min(430px, calc(100% - 24px))", zIndex: 500, borderRadius: 20, padding: "12px 16px", background: GRAD, color: "#06352a", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 14px 34px rgba(0,0,0,0.45)" }}>
            <div>
              <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: "0.16em" }}>YOU</div>
              <div style={{ fontSize: 20, fontWeight: 950 }}>#{data.me.rank}</div>
            </div>
            <div style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 800 }}>
              {data.me.toPass != null && data.me.rank > 1 ? `+$${Number(data.me.toPass).toFixed(4)} to pass #${data.me.rank - 1}` : "Top earner — keep it up"}
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 17, fontWeight: 950 }}>${Number(data.me.totalEarned || 0).toFixed(4)}</div>
              <div style={{ fontSize: 9, fontWeight: 800 }}>USD EARNED</div>
            </div>
          </div>
        )}
      </main>
    </Layout>
  );
}
