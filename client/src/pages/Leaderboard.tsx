import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, Trophy } from "lucide-react";
import Layout from "@/components/Layout";
import { formatDogs } from "@/lib/currency";

// Reference Leaderboard features (podium top-3, ranked rows, YOU bar), styled
// with the app's Balance Dashboard design language (angular-page-card
// surfaces, #17212C, amber #E9B64D accents). Amounts are real DOGS lifetime
// earnings from GET /api/leaderboard; no country flags (not stored per user).
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)" };
const rankColors = ["#E9B64D", "#c7ccd4", "#e08a4c"];

function Avatar({ name, url, size = 44 }: { name: string; url?: string | null; size?: number }) {
  if (url) return <img src={url} alt="" style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />;
  return (
    <span style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", background: "#1E2A36", color: "#fff", fontWeight: 800, fontSize: size * 0.4 }}>
      {(name || "U").trim().charAt(0).toUpperCase()}
    </span>
  );
}

export default function Leaderboard() {
  const [, setLocation] = useLocation();
  const { data, isLoading } = useQuery<any>({ queryKey: ["/api/leaderboard"], retry: false, staleTime: 30_000 });
  const top: any[] = data?.top ?? [];
  const podium = [top[1], top[0], top[2]];

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-32 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <span style={labelStyle}>LEADERBOARD</span>
          <span className="angular-cut-control" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 800, color: "#20D987", background: "rgba(32,217,135,0.1)", padding: "4px 10px" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#20D987" }} /> Live
          </span>
        </header>

        {isLoading ? (
          <p style={{ color: "#9AA8B6", fontSize: 12 }}>Loading rankings…</p>
        ) : top.length === 0 ? (
          <section className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: 20, textAlign: "center" }}>
            <Trophy size={26} color="#E9B64D" style={{ margin: "0 auto 10px" }} />
            <p style={{ margin: 0, fontSize: 14, fontWeight: 850 }}>No ranked earners yet</p>
            <p style={{ margin: "6px 0 0", color: "#9AA8B6", fontSize: 11, lineHeight: 1.4 }}>Complete tasks and watch ads to appear here.</p>
          </section>
        ) : (
          <>
            <section className="angular-page-card home-card-surface" aria-label="Top three earners" style={{ ...cardStyle, padding: "12px 12px 10px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr 1fr", gap: 8, alignItems: "end" }}>
                {podium.map((u: any, i: number) => {
                  const place = [2, 1, 3][i];
                  if (!u) return <div key={i} />;
                  return (
                    <div key={u.id} style={{ textAlign: "center", minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
                        <span style={{ borderRadius: "50%", padding: place === 1 ? 3 : 2, border: `2px solid ${rankColors[place - 1]}`, display: "inline-flex" }}>
                          <Avatar name={u.name} url={u.profileImageUrl} size={place === 1 ? 52 : 42} />
                        </span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{u.name}{u.isMe ? " (You)" : ""}</div>
                      <div style={{ fontSize: 13, fontWeight: 950, color: rankColors[place - 1], fontVariantNumeric: "tabular-nums" }}>{formatDogs(u.totalEarned || 0)}</div>
                      <div style={{ marginTop: 8, height: place === 1 ? 56 : place === 2 ? 40 : 30, borderRadius: 14, background: place === 1 ? "#E9B64D" : "#1E2A36", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, fontWeight: 950, color: place === 1 ? "#17212C" : "#fff" }}>
                        {place}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="angular-page-card home-card-surface" aria-label="More earners" style={{ ...cardStyle, marginTop: 10, padding: "10px 12px 6px" }}>
              <div style={{ ...labelStyle, marginBottom: 4 }}>MORE EARNERS</div>
              {top.slice(3).map((u: any, idx: number) => (
                <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 0", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
                  <span style={{ width: 24, fontWeight: 900, color: "#9AA8B6", fontSize: 13 }}>{idx + 4}</span>
                  <Avatar name={u.name} url={u.profileImageUrl} size={38} />
                  <span style={{ flex: 1, minWidth: 0, fontWeight: 750, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{u.name}{u.isMe ? " (You)" : ""}</span>
                  <span style={{ textAlign: "right" }}>
                    <span className="card-reward-amount" style={{ display: "block" }}>{formatDogs(u.totalEarned || 0)}</span>
                    <span style={{ fontSize: 9, color: "#9AA8B6", fontWeight: 800, letterSpacing: "0.08em" }}>USD EARNED</span>
                  </span>
                </div>
              ))}
            </section>
          </>
        )}

        {data?.me && (
          <div className="angular-page-card home-card-surface" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 92, width: "min(430px, calc(100% - 24px))", zIndex: 500, padding: "10px 14px", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 12px 30px rgba(0,0,0,0.5)" }}>
            <div>
              <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: "0.16em", color: "#9AA8B6" }}>YOU</div>
              <div style={{ fontSize: 19, fontWeight: 950, color: "#E9B64D" }}>#{data.me.rank}</div>
            </div>
            <div style={{ flex: 1, minWidth: 0, fontSize: 11.5, fontWeight: 700, color: "#9AA8B6" }}>
              {data.me.toPass != null && data.me.rank > 1 ? `+${formatDogs(data.me.toPass)} to pass #${data.me.rank - 1}` : "Top earner — keep it up"}
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 16, fontWeight: 950, fontVariantNumeric: "tabular-nums" }}>{formatDogs(data.me.totalEarned || 0)}</div>
              <div style={{ fontSize: 9, fontWeight: 800, color: "#9AA8B6", letterSpacing: "0.08em" }}>USD EARNED</div>
            </div>
          </div>
        )}
      </main>
    </Layout>
  );
}
