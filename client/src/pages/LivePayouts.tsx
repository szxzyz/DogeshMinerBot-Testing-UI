import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, BarChart3, CircleDollarSign, Clock3, UsersRound } from "lucide-react";
import { useLocation } from "wouter";
import Layout from "@/components/Layout";

type Payout = {
  paymentNumber: string;
  name: string;
  amountUsd: number;
  amountTon: number;
  network: string;
  transactionHash: string;
  paidAt: string | null;
};
type Feed = {
  hours: number;
  updatedAt: string;
  summary: { payoutCount: number; totalUsd: number; peoplePaid: number; latestAt: string | null };
  buckets: Array<{ index: number; payoutCount: number; totalUsd: number }>;
  payouts: Payout[];
};

function timeAgo(value?: string | null) {
  if (!value) return "—";
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  if (!Number.isFinite(elapsed)) return "—";
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds} sec${seconds === 1 ? "" : "s"} ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? "" : "s"} ago`;
}

const money = (amount: number) => `$${(Number.isFinite(amount) ? amount : 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
const compactHash = (hash: string) => hash.length > 15 ? `${hash.slice(0, 6)}…${hash.slice(-5)}` : hash;

export default function LivePayouts() {
  const [, setLocation] = useLocation();
  const [hours, setHours] = useState<12 | 24 | 48>(24);
  const [sort, setSort] = useState<"newest" | "largest">("newest");
  const { data, isLoading, isError, dataUpdatedAt } = useQuery<Feed>({
    queryKey: ["/api/public/live-payouts", hours, sort],
    queryFn: async () => {
      const response = await fetch(`/api/public/live-payouts?hours=${hours}&sort=${sort}`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load live payouts");
      return response.json();
    },
    retry: false,
    refetchInterval: 30_000,
  });
  const displayedPayouts = data?.payouts ?? [];
  const chartBars = [...(data?.buckets ?? [])].sort((a, b) => b.index - a.index);
  const maxBucket = Math.max(1, ...chartBars.map((bucket) => bucket.payoutCount));
  const latestBucket = data?.buckets?.[0];
  const lastUpdated = dataUpdatedAt ? timeAgo(new Date(dataUpdatedAt).toISOString()) : "—";

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-3 pb-28 text-white">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <button type="button" onClick={() => setLocation("/")} aria-label="Back to Home" className="angular-cut-control" style={{ width: 38, height: 38, display: "grid", placeItems: "center", border: "1px solid rgba(255,255,255,.1)", background: "#17181e", color: "#fff" }}><ArrowLeft size={18} /></button>
          <h1 style={{ margin: 0, fontSize: 20, lineHeight: 1, fontWeight: 950, letterSpacing: "-.04em" }}>LIVE PAYOUTS</h1>
        </div>

        <section className="angular-page-card" aria-label="Payout statistics" style={{ overflow: "hidden", marginBottom: 12, padding: "15px 13px 13px", background: "radial-gradient(circle at 8% 15%, rgba(255,255,255,.055) 1px, transparent 1.5px) 0 0 / 26px 26px, linear-gradient(155deg, #3b241b 0%, #21171a 28%, #111016 62%, #190c14 100%)", border: "1px solid rgba(255,255,255,.07)", boxShadow: "0 12px 30px rgba(240,89,77,.12)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ color: "rgba(255,255,255,.6)", fontSize: 11, fontWeight: 900, letterSpacing: ".18em" }}>PAYOUTS</span>
            <span style={{ color: "rgba(255,255,255,.55)", fontSize: 11 }}>Updated {lastUpdated}</span>
          </div>
          <div style={{ marginTop: 10, fontSize: "clamp(38px, 11vw, 50px)", lineHeight: 1, fontWeight: 950, letterSpacing: "-.06em", fontVariantNumeric: "tabular-nums" }}>{money(data?.summary.totalUsd ?? 0)}</div>
          <div style={{ marginTop: 7, color: "rgba(245,242,246,.72)", fontSize: 13, lineHeight: 1.35 }}>sent to {(data?.summary.peoplePaid ?? 0).toLocaleString()} people in the last {hours} hours</div>

          <div style={{ display: "flex", gap: 3, padding: 3, marginTop: 14, background: "rgba(255,255,255,.075)", border: "1px solid rgba(255,255,255,.1)" }}>
            {([12, 24, 48] as const).map((value) => <button key={value} type="button" onClick={() => setHours(value)} aria-pressed={hours === value} className="angular-cut-control" style={{ flex: 1, height: 39, border: 0, background: hours === value ? "#f4f3f6" : "transparent", color: hours === value ? "#17171c" : "rgba(255,255,255,.72)", fontSize: 13, fontWeight: 900 }}>{value} h</button>)}
          </div>

          <div aria-label="Payout activity" style={{ height: 78, display: "flex", alignItems: "flex-end", gap: 3, marginTop: 14, padding: "0 1px", borderBottom: "1px solid rgba(255,255,255,.22)" }}>
            {chartBars.map((bucket) => {
              const height = bucket.payoutCount ? Math.max(4, (bucket.payoutCount / maxBucket) * 72) : 3;
              return <div key={bucket.index} title={`${bucket.payoutCount} payouts · ${money(bucket.totalUsd)}`} style={{ flex: 1, minWidth: 2, height, background: bucket.index === 0 ? "#fff" : "linear-gradient(180deg, #aa6740, #74412f)", opacity: bucket.payoutCount ? 1 : .4, clipPath: "polygon(5px 0, 100% 0, 100% 100%, 0 100%, 0 5px)", boxShadow: bucket.index === 0 ? "0 0 10px rgba(255,255,255,.35)" : "none" }} />;
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 5, color: "rgba(255,255,255,.48)", fontSize: 10 }}><span>{hours}h ago</span><span>{hours / 2}h ago</span><span>now</span></div>
          <div style={{ marginTop: 10, color: "rgba(255,255,255,.76)", fontSize: 12 }}><strong style={{ color: "#fff" }}>{hours / 12}h window · now</strong> &nbsp;{(latestBucket?.payoutCount ?? 0).toLocaleString()} payouts · {money(latestBucket?.totalUsd ?? 0)}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 14, paddingTop: 11, borderTop: "1px solid rgba(255,255,255,.12)" }}>
            <div><div style={{ color: "rgba(255,255,255,.56)", fontSize: 10 }}>Payouts</div><strong style={{ display: "block", marginTop: 3, fontSize: 16 }}>{(data?.summary.payoutCount ?? 0).toLocaleString()}</strong></div>
            <div><div style={{ color: "rgba(255,255,255,.56)", fontSize: 10 }}>People paid</div><strong style={{ display: "block", marginTop: 3, fontSize: 16 }}>{(data?.summary.peoplePaid ?? 0).toLocaleString()}</strong></div>
            <div><div style={{ color: "rgba(255,255,255,.56)", fontSize: 10 }}>Last payout</div><strong style={{ display: "block", marginTop: 3, fontSize: 13 }}>{timeAgo(data?.summary.latestAt)}</strong></div>
          </div>
        </section>

        <section className="angular-page-card" aria-label="Latest payouts" style={{ overflow: "hidden", background: "#121318", border: "1px solid rgba(255,255,255,.07)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "12px 11px", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <div><h2 style={{ margin: 0, fontSize: 16, fontWeight: 950 }}>Latest payouts</h2><p style={{ margin: "3px 0 0", color: "rgba(255,255,255,.48)", fontSize: 11 }}>in the last {hours} hours</p></div>
            <div style={{ display: "flex", padding: 3, gap: 2, background: "#20212a" }}>
              {(["newest", "largest"] as const).map((value) => <button key={value} type="button" onClick={() => setSort(value)} aria-pressed={sort === value} className="angular-cut-control" style={{ minWidth: 62, height: 34, padding: "0 8px", border: 0, background: sort === value ? "#101116" : "transparent", color: sort === value ? "#fff" : "rgba(255,255,255,.62)", fontSize: 11, fontWeight: 850 }}>{value === "newest" ? "Newest" : "Largest"}</button>)}
            </div>
          </div>
          {isLoading ? <div style={{ padding: 22, textAlign: "center", color: "rgba(255,255,255,.5)", fontSize: 12 }}>Loading payout history…</div>
            : isError ? <div style={{ padding: 22, textAlign: "center", color: "#fca5a5", fontSize: 12 }}>Payout history is temporarily unavailable.</div>
            : displayedPayouts.length === 0 ? <div style={{ padding: 22, textAlign: "center", color: "rgba(255,255,255,.5)", fontSize: 12 }}>{sort === "largest" ? "No payouts above $0.20 in this period." : "No completed payouts in this period yet."}</div>
            : displayedPayouts.map((payout, index) => {
              const txUrl = `https://tonviewer.com/transaction/${encodeURIComponent(payout.transactionHash)}`;
              return <article key={`${payout.transactionHash}-${index}`} style={{ display: "flex", alignItems: "center", gap: 9, padding: "11px 10px", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
                <span aria-hidden="true" style={{ width: 37, height: 37, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: "50%", background: "rgba(26,160,135,.12)", color: "#45d7b3" }}><CircleDollarSign size={20} /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}><strong style={{ color: "#fff", fontSize: 13, fontWeight: 900 }}>{payout.name}</strong><span style={{ color: "rgba(255,255,255,.52)", fontSize: 10 }}>{payout.paymentNumber}</span></div>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5, marginTop: 4, color: "rgba(255,255,255,.55)", fontSize: 10 }}><span>{payout.network} network</span><span>·</span><span>{payout.amountTon > 0 ? `${payout.amountTon.toFixed(4)} TON` : "TON payout"}</span></div>
                  <a href={txUrl} target="_blank" rel="noreferrer" aria-label={`View transaction ${payout.transactionHash}`} style={{ display: "inline-flex", alignItems: "center", gap: 2, maxWidth: "100%", marginTop: 4, color: "rgba(199,204,220,.68)", fontSize: 10, textDecoration: "none" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{compactHash(payout.transactionHash)}</span><ArrowUpRight size={11} style={{ flexShrink: 0 }} /></a>
                </div>
                <div style={{ flexShrink: 0, textAlign: "right" }}><strong style={{ display: "block", fontSize: 14, fontWeight: 950 }}>{money(payout.amountUsd)}</strong><span style={{ display: "inline-flex", alignItems: "center", gap: 3, marginTop: 4, color: "rgba(255,255,255,.49)", fontSize: 10 }}><Clock3 size={10} />{timeAgo(payout.paidAt)}</span></div>
              </article>;
            })}
        </section>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 5, marginTop: 10, color: "rgba(255,255,255,.35)", fontSize: 10 }}><BarChart3 size={12} /><span>Showing approved, on-chain TON payouts</span><UsersRound size={12} /></div>
      </main>
    </Layout>
  );
}
