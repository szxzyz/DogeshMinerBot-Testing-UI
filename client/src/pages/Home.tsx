import { ArrowRight, Compass, UsersRound } from "lucide-react";
import { useLocation } from "wouter";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";

export default function Home() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const displayName = user?.firstName || user?.username || user?.telegramUsername;

  return (
    <Layout>
      <main className="max-w-md mx-auto px-4 pt-4 pb-24 text-white">
        <section style={{ padding: 22, borderRadius: 24, background: "#1E1E26", border: "1px solid rgba(255,255,255,0.08)" }}>
          <p style={{ margin: "0 0 8px", color: "rgba(255,255,255,0.45)", fontSize: 11, fontWeight: 800, letterSpacing: "0.14em" }}>HOME</p>
          <h1 style={{ margin: 0, color: "#fff", fontSize: 26, lineHeight: 1.15, fontWeight: 900 }}>
            {displayName ? `Welcome back, ${displayName}` : "Welcome back"}
          </h1>
          <p style={{ margin: "8px 0 0", color: "rgba(255,255,255,0.52)", fontSize: 14, lineHeight: 1.5 }}>
            Choose a section below to continue.
          </p>
        </section>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
          <button type="button" onClick={() => setLocation("/mission")} style={{ width: "100%", display: "flex", alignItems: "center", gap: 13, padding: 16, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, background: "#1E1E26", color: "#fff", textAlign: "left", cursor: "pointer" }}>
            <Compass size={23} aria-hidden="true" />
            <span style={{ flex: 1, fontSize: 15, fontWeight: 800 }}>Mission</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setLocation("/affiliates")} style={{ width: "100%", display: "flex", alignItems: "center", gap: 13, padding: 16, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, background: "#1E1E26", color: "#fff", textAlign: "left", cursor: "pointer" }}>
            <UsersRound size={23} aria-hidden="true" />
            <span style={{ flex: 1, fontSize: 15, fontWeight: 800 }}>Friends</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </main>
    </Layout>
  );
}
