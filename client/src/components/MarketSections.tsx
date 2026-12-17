import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Activity, ChevronRight, Globe } from "lucide-react";

// Live market sections (S9): data comes only from the server proxies
// (/api/market/*, cached CoinGecko + api.kaspa.org + Cointelegraph RSS).
// On upstream failure the cards say "unavailable" — values are never faked.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "10px 12px 12px", marginBottom: 10 };
const ACTIVE_CHIP: React.CSSProperties = { background: "linear-gradient(90deg, #25527C, #326B9C)", color: "#fff" };

function useMarketPrices() {
  return useQuery<any>({
    queryKey: ["/api/market/prices"],
    queryFn: async () => {
      const r = await fetch("/api/market/prices", { credentials: "include" });
      if (!r.ok) throw new Error("unavailable");
      return r.json();
    },
    retry: 1, staleTime: 60_000,
  });
}

function Sparkline({ points, height = 64 }: { points: Array<[number, number]>; height?: number }) {
  const d = useMemo(() => {
    if (!points || points.length < 2) return "";
    const step = Math.max(1, Math.floor(points.length / 60));
    const sampled = points.filter((_, i) => i % step === 0 || i === points.length - 1);
    const min = Math.min(...sampled.map(p => p[1]));
    const max = Math.max(...sampled.map(p => p[1]));
    const range = max - min || 1;
    return sampled.map((p, i) => `${(i / (sampled.length - 1)) * 300},${height - 4 - ((p[1] - min) / range) * (height - 10)}`).join(" ");
  }, [points, height]);
  if (!d) return null;
  return (
    <svg viewBox={`0 0 300 ${height}`} preserveAspectRatio="none" style={{ width: "100%", height, display: "block" }} aria-hidden="true">
      <polyline points={`${d} 300,${height} 0,${height}`} fill="rgba(32,217,135,0.12)" stroke="none" />
      <polyline points={d} fill="none" stroke="#20D987" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function LiveMarketCard() {
  const [range, setRange] = useState("1D");
  const pricesQ = useMarketPrices();
  const chartQ = useQuery<any>({
    queryKey: ["/api/market/chart", range],
    queryFn: async () => {
      const r = await fetch(`/api/market/chart?range=${range}`, { credentials: "include" });
      if (!r.ok) throw new Error("unavailable");
      return r.json();
    },
    retry: 1, staleTime: 60_000,
  });

  const kaspa = (pricesQ.data?.coins ?? []).find((c: any) => c.id === "kaspa");
  const points: Array<[number, number]> = chartQ.data?.points ?? [];
  const first = points[0]?.[1];
  const last = points[points.length - 1]?.[1];
  const change = first && last ? ((last - first) / first) * 100 : kaspa?.change24h;

  return (
    <section className="angular-page-card home-card-surface" aria-label="Live market" style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ ...labelStyle, display: "inline-flex", alignItems: "center", gap: 6 }}><Activity size={14} color="#55A8E8" /> LIVE MARKET · KAS/USD</span>
        <span style={{ fontSize: 10.5, color: "#9AA8B6", fontWeight: 700 }}>Past {range}</span>
      </div>
      {pricesQ.isError || chartQ.isError ? (
        <p style={{ margin: "12px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>Market data unavailable right now.</p>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 8 }}>
            <strong style={{ fontSize: 28, fontWeight: 950, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }}>
              {kaspa ? `$${Number(kaspa.priceUsd).toLocaleString(undefined, { maximumFractionDigits: 4 })}` : "—"}
            </strong>
            {change != null && Number.isFinite(change) && (
              <span className="angular-cut-control" style={{ fontSize: 11.5, fontWeight: 900, color: change >= 0 ? "#20D987" : "#f87171", background: change >= 0 ? "rgba(32,217,135,0.1)" : "rgba(248,113,113,0.1)", padding: "4px 10px" }}>
                {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(2)}%
              </span>
            )}
          </div>
          <div style={{ marginTop: 8 }}>
            <Sparkline points={points} />
          </div>
          <div className="filter-button-group" style={{ display: "flex", gap: 4, marginTop: 10 }}>
            {["1D", "7D", "30D", "90D"].map(r => (
              <button key={r} type="button" onClick={() => setRange(r)} aria-pressed={range === r} className="angular-cut-control" style={{ flex: 1, minHeight: 32, border: 0, cursor: "pointer", fontSize: 11.5, fontWeight: 850, ...(range === r ? ACTIVE_CHIP : { background: "#1E2A36", color: "rgba(255,255,255,0.68)" }) }}>{r}</button>
            ))}
          </div>
          {points.length >= 2 && (
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 10.5, fontWeight: 700, color: "#9AA8B6" }}>
              <span>LOW ${Math.min(...points.map(p => p[1])).toFixed(4)}</span>
              <span>HIGH ${Math.max(...points.map(p => p[1])).toFixed(4)}</span>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function MarketCapCard() {
  const pricesQ = useMarketPrices();
  const coins: any[] = pricesQ.data?.coins ?? [];
  const ordered = [...coins].sort((a, b) => {
    if (a.id === "kaspa") return -1;
    if (b.id === "kaspa") return 1;
    return (a.rank ?? 9999) - (b.rank ?? 9999);
  });

  return (
    <section className="angular-page-card home-card-surface" aria-label="Market cap" style={cardStyle}>
      <span style={labelStyle}>MARKET CAP</span>
      {pricesQ.isError ? (
        <p style={{ margin: "10px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>Market data unavailable right now.</p>
      ) : (
        <div style={{ marginTop: 6 }}>
          {ordered.map((c: any, i: number) => (
            <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none" }}>
              <span style={{ width: 26, fontWeight: 900, color: "#9AA8B6", fontSize: 12 }}>{c.rank ?? "—"}</span>
              <span style={{ width: 34, height: 34, borderRadius: "50%", background: "#1E2A36", color: "#55A8E8", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 950, flexShrink: 0 }}>{String(c.symbol || "?").slice(0, 3)}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 850 }}>{c.name}</span>
                <span style={{ fontSize: 10.5, color: "#9AA8B6", fontWeight: 700 }}>{c.symbol}</span>
              </span>
              <span style={{ textAlign: "right" }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>${Number(c.priceUsd).toLocaleString(undefined, { maximumFractionDigits: c.priceUsd < 1 ? 4 : 2 })}</span>
                <span style={{ fontSize: 10.5, fontWeight: 850, color: (c.change24h ?? 0) >= 0 ? "#20D987" : "#f87171" }}>{(c.change24h ?? 0) >= 0 ? "▲" : "▼"} {Math.abs(c.change24h ?? 0).toFixed(2)}%</span>
              </span>
            </div>
          ))}
          {coins.length === 0 && !pricesQ.isLoading && <p style={{ margin: "8px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>Loading prices…</p>}
        </div>
      )}
    </section>
  );
}

export function KaspaNetworkCard() {
  const { data, isError, isLoading } = useQuery<any>({
    queryKey: ["/api/market/kaspa"],
    queryFn: async () => {
      const r = await fetch("/api/market/kaspa", { credentials: "include" });
      if (!r.ok) throw new Error("unavailable");
      return r.json();
    },
    retry: 1, staleTime: 60_000,
  });

  return (
    <section className="angular-page-card home-card-surface" aria-label="Kaspa network" style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ ...labelStyle, display: "inline-flex", alignItems: "center", gap: 6 }}><Globe size={14} color="#55A8E8" /> KASPA NETWORK</span>
        <span className="angular-cut-control" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 10.5, fontWeight: 850, color: "#20D987", background: "rgba(32,217,135,0.1)", padding: "3px 9px" }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#20D987" }} /> {isError ? "Unavailable" : "Live"}
        </span>
      </div>
      {isLoading ? (
        <p style={{ margin: "10px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>Loading network stats…</p>
      ) : isError ? (
        <p style={{ margin: "10px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>Network data unavailable right now.</p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 12 }}>
          <NetStat label="NET HASH" value={data?.hashrateThs ? `${(Number(data.hashrateThs) / 1000).toFixed(1)} PH/s` : "—"} />
          <NetStat label="BLOCK REWARD" value={data?.blockReward != null ? `${Number(data.blockReward).toFixed(4)} KAS` : "—"} />
          <NetStat label="MARKET CAP" value={data?.marketCapUsd != null ? `$${Math.round(Number(data.marketCapUsd)).toLocaleString()}` : "—"} />
        </div>
      )}
      <p style={{ margin: "10px 0 0", fontSize: 10.5, color: "#9AA8B6", fontWeight: 600 }}>Source: api.kaspa.org · difficulty/next-cut endpoints are not published by the public API, so they are not shown.</p>
    </section>
  );
}

export function NewsPreviewCard() {
  const [, setLocation] = useLocation();
  const { data, isError } = useQuery<any>({
    queryKey: ["/api/market/news"],
    queryFn: async () => {
      const r = await fetch("/api/market/news", { credentials: "include" });
      if (!r.ok) throw new Error("unavailable");
      return r.json();
    },
    retry: 1, staleTime: 5 * 60_000,
  });
  const items: any[] = (data?.items ?? []).slice(0, 3);

  return (
    <section className="angular-page-card home-card-surface" aria-label="Crypto news" style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={labelStyle}>CRYPTO NEWS</span>
        <button type="button" onClick={() => setLocation("/news")} style={{ border: "none", background: "none", color: "#55A8E8", fontSize: 11.5, fontWeight: 850, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 2 }}>See all <ChevronRight size={13} /></button>
      </div>
      {isError ? (
        <p style={{ margin: "10px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>News unavailable right now.</p>
      ) : items.length === 0 ? (
        <p style={{ margin: "10px 0 2px", color: "#9AA8B6", fontSize: 12, fontWeight: 600 }}>Loading headlines…</p>
      ) : (
        <div style={{ marginTop: 4 }}>
          {items.map((n: any, i: number) => (
            <a key={i} href={n.link} target="_blank" rel="noreferrer" style={{ display: "block", padding: "10px 0", borderTop: i ? "1px solid rgba(255,255,255,0.07)" : "none", textDecoration: "none" }}>
              <span style={{ display: "block", fontSize: 13, fontWeight: 750, color: "#fff", lineHeight: 1.4 }}>{n.title}</span>
              <span style={{ fontSize: 10.5, color: "#9AA8B6", fontWeight: 700 }}>{n.category || "Cointelegraph"}{n.publishedAt ? ` · ${new Date(n.publishedAt).toLocaleString()}` : ""}</span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function NetStat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 9.5, letterSpacing: "0.12em", fontWeight: 850, color: "#9AA8B6" }}>{label}</div>
      <div style={{ fontSize: 14.5, fontWeight: 950, marginTop: 3, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</div>
    </div>
  );
}

export default function MarketHomeCards() {
  return (
    <div>
      <LiveMarketCard />
      <MarketCapCard />
      <KaspaNetworkCard />
      <NewsPreviewCard />
    </div>
  );
}
