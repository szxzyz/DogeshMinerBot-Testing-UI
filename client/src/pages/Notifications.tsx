import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, Bell, BellRing, Trophy, Rocket, Dices, Star } from "lucide-react";
import Layout from "@/components/Layout";

// Notification Center: real server notifications (spin wins, booster bonuses,
// level-ups, achievements). Opening the page marks everything read.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "10px 12px 12px" };

function iconFor(type: string) {
  if (type === "spin_win") return <Dices size={18} />;
  if (type === "booster") return <Rocket size={18} />;
  if (type === "level_up") return <Star size={18} />;
  if (type === "achievement") return <Trophy size={18} />;
  return <BellRing size={18} />;
}

export default function Notifications() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data } = useQuery<any>({
    queryKey: ["/api/notifications"],
    queryFn: async () => (await fetch("/api/notifications?limit=50", { credentials: "include" })).json(),
    retry: false, staleTime: 15_000,
  });

  useEffect(() => {
    if (!data?.notifications?.length) return;
    fetch("/api/notifications/read", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then(() => queryClient.invalidateQueries({ queryKey: ["/api/notifications"] }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.unreadCount]);

  const items: any[] = data?.notifications ?? [];

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/account")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <span style={labelStyle}>NOTIFICATIONS</span>
          {data?.unreadCount > 0 && <span className="angular-cut-control" style={{ marginLeft: "auto", fontSize: 11, fontWeight: 900, color: "#fff", background: "#ef4444", padding: "3px 9px" }}>{data.unreadCount} new</span>}
        </header>

        {items.length === 0 ? (
          <section className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: 20, textAlign: "center" }}>
            <span style={{ width: 46, height: 46, margin: "0 auto 10px", borderRadius: 14, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center" }}><Bell size={21} /></span>
            <p style={{ margin: 0, fontSize: 13.5, fontWeight: 850 }}>No notifications yet</p>
            <p style={{ margin: "5px 0 0", color: "#9AA8B6", fontSize: 11.5, lineHeight: 1.5 }}>Spin wins, booster bonuses and level-ups will appear here.</p>
          </section>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {items.map((n: any) => (
              <section key={n.id} className="angular-page-card home-card-surface" style={{ ...cardStyle, marginBottom: 0, display: "flex", gap: 10, alignItems: "flex-start", opacity: n.isRead ? 0.75 : 1 }}>
                <span style={{ width: 38, height: 38, borderRadius: 12, background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center", flexShrink: 0 }}>{iconFor(String(n.type || ""))}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13, fontWeight: 800 }}>{n.title}</span>
                  {n.body && <span style={{ display: "block", fontSize: 11.5, color: "#9AA8B6", fontWeight: 600, marginTop: 2, lineHeight: 1.45 }}>{n.body}</span>}
                  <span style={{ fontSize: 10.5, color: "#9AA8B6", fontWeight: 700 }}>{n.createdAt ? new Date(n.createdAt).toLocaleString() : ""}</span>
                </span>
                {!n.isRead && <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", flexShrink: 0, marginTop: 5 }} />}
              </section>
            ))}
          </div>
        )}
      </main>
    </Layout>
  );
}
