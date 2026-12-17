import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Layout from "@/components/Layout";

// News page: headlines from the server-proxied Cointelegraph RSS feed
// (cached 15 min). Links open the publisher's article in a new tab.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "12px", marginBottom: 8 };

export default function News() {
  const [, setLocation] = useLocation();
  const { data, isLoading, isError } = useQuery<any>({
    queryKey: ["/api/market/news"],
    queryFn: async () => {
      const r = await fetch("/api/market/news", { credentials: "include" });
      if (!r.ok) throw new Error("unavailable");
      return r.json();
    },
    retry: 1, staleTime: 5 * 60_000,
  });
  const items: any[] = data?.items ?? [];

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <span style={labelStyle}>CRYPTO NEWS</span>
        </header>

        {isLoading ? (
          <p style={{ color: "#9AA8B6", fontSize: 12 }}>Loading headlines…</p>
        ) : isError ? (
          <section className="angular-page-card home-card-surface" style={{ ...cardStyle, padding: 20, textAlign: "center" }}>
            <p style={{ margin: 0, color: "#9AA8B6", fontSize: 12.5, fontWeight: 600 }}>News is unavailable right now. Please try again later.</p>
          </section>
        ) : (
          <>
            {items.map((n: any, i: number) => (
              <a key={i} href={n.link} target="_blank" rel="noreferrer" className="angular-page-card home-card-surface" style={{ ...cardStyle, display: "block", textDecoration: "none" }}>
                <span style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 800, color: "#fff", lineHeight: 1.4 }}>{n.title}</span>
                    <span style={{ fontSize: 11, color: "#9AA8B6", fontWeight: 700 }}>{n.category || "Cointelegraph"}{n.publishedAt ? ` · ${new Date(n.publishedAt).toLocaleString()}` : ""}</span>
                  </span>
                  <ExternalLink size={15} color="#55A8E8" style={{ flexShrink: 0, marginTop: 2 }} />
                </span>
              </a>
            ))}
            <p style={{ margin: "4px 4px 0", fontSize: 10.5, color: "#9AA8B6", fontWeight: 600 }}>Source: Cointelegraph RSS · headlines open on the publisher's site.</p>
          </>
        )}
      </main>
    </Layout>
  );
}
