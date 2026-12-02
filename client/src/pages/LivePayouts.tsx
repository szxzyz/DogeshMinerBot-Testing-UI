import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, BarChart3, CircleDollarSign, Clock3, UsersRound } from "lucide-react";
import Layout from "@/components/Layout";
import WithdrawHistorySection from "@/components/WithdrawHistorySection";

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
  hours: number | "all";
  updatedAt: string;
  summary: { payoutCount: number; totalUsd: number; peoplePaid: number; latestAt: string | null; todayPayoutCount: number; todayTotalUsd: number };
  buckets: Array<{ index: number; payoutCount: number; totalUsd: number }>;
  payouts: Payout[];
};
type PayoutTab = "live" | "history";

function getPayoutTab(): PayoutTab {
  return new URLSearchParams(window.location.search).get("tab") === "history" ? "history" : "live";
}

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

const money = (amount: number) => `$${(Number.isFinite(amount) ? amount : 0).toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
const compactHash = (hash: string) => hash.length > 15 ? `${hash.slice(0, 6)}…${hash.slice(-5)}` : hash;

export default function LivePayouts() {
  const [activeTab, setActiveTab] = useState<PayoutTab>(getPayoutTab);
  const [hours, setHours] = useState<"all" | 12 | 48>(12);
  const [sort, setSort] = useState<"newest" | "largest">("newest");
  const [selectedBucket, setSelectedBucket] = useState(0);
  useEffect(() => {
    const syncFromUrl = () => setActiveTab(getPayoutTab());
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);
  const selectTab = (tab: PayoutTab) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.pushState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  };
  const { data, isLoading, isError, dataUpdatedAt } = useQuery<Feed>({
    queryKey: ["/api/public/live-payouts", hours, sort],
    queryFn: async () => {
      const response = await fetch(`/api/public/live-payouts?hours=${hours}&sort=${sort}`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load live payouts");
      return response.json();
    },
    retry: 2,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
    enabled: activeTab === "live",
  });
  const displayedPayouts = data?.payouts ?? [];
  const chartBars = [...(data?.buckets ?? [])].sort((a, b) => a.index - b.index);
  const maxBucket = Math.max(1, ...chartBars.map((bucket) => bucket.totalUsd));
  const activeBucket = chartBars.find((bucket) => bucket.index === selectedBucket) ?? chartBars[0];
  const lastUpdated = dataUpdatedAt ? timeAgo(new Date(dataUpdatedAt).toISOString()) : "—";
  const periodLabel = hours === "all" ? "all time" : `the last ${hours} hours`;
  const chartLabel = (index: number) => hours === "all" ? (index === 0 ? "Today" : `${index}d ago`) : (index === 0 ? "Now" : `${index}h ago`);

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
          <h1 style={{ margin: 0, fontSize: 20, lineHeight: 1, fontWeight: 950, letterSpacing: "-.04em" }}>{activeTab === "live" ? "LIVE PAYOUTS" : "MY HISTORY"}</h1>
        </div>

        <div className="angular-contest-tabs" role="tablist" aria-label="Payout pages" style={{ display: "flex", gap: 3, overflow: "hidden", margin: "0 0 10px", padding: 3, background: "rgba(13,13,26,0.72)", border: "1px solid rgba(216,180,254,0.28)" }}>
          {([['live', 'Live Payout'], ['history', 'My History']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => selectTab(id)} className="angular-contest-tab angular-cut-control" style={{ flex: 1, minWidth: 0, minHeight: 34, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "0 8px", color: activeTab === id ? "#fff" : "rgba(216,180,254,0.8)", background: activeTab === id ? "linear-gradient(90deg, #3d1580, #6b21a8)" : "transparent", border: activeTab === id ? "1px solid rgba(216,180,254,0.38)" : 0, fontSize: 11, fontWeight: 800, whiteSpace: "nowrap", cursor: "pointer" }}>{label}</button>
          ))}
        </div>

        {activeTab === "live" ? <>
        <section className="angular-page-card" aria-label="Payout statistics" style={{ overflow: "hidden", marginBottom: 10, padding: "12px 11px 10px", background: "#111216", border: "1px solid rgba(255,255,255,.07)", boxShadow: "0 8px 22px rgba(0,0,0,.25)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ color: "rgba(255,255,255,.6)", fontSize: 11, fontWeight: 900, letterSpacing: ".18em" }}>PAYOUTS</span>
            <span style={{ color: "rgba(255,255,255,.55)", fontSize: 11 }}>Updated {lastUpdated}</span>
          </div>
          <div style={{ marginTop: 8, fontSize: "clamp(36px, 10.5vw, 46px)", lineHeight: 1, fontWeight: 950, letterSpacing: "-.06em", fontVariantNumeric: "tabular-nums" }}>{money(data?.summary.totalUsd ?? 0)}</div>
          <div style={{ marginTop: 5, color: "rgba(245,242,246,.72)", fontSize: 12, lineHeight: 1.3 }}>sent to {(data?.summary.peoplePaid ?? 0).toLocaleString()} people in {periodLabel}</div>

          <div style={{ display: "flex", gap: 3, padding: 3, marginTop: 10, background: "rgba(13,13,26,0.72)", border: "1px solid rgba(216,180,254,0.28)" }}>
            {(["all", 12, 48] as const).map((value) => <button key={value} type="button" onClick={() => { setHours(value); setSelectedBucket(0); }} aria-pressed={hours === value} className="angular-cut-control" style={{ flex: 1, minWidth: 0, minHeight: 30, padding: "0 5px", border: hours === value ? "1px solid rgba(216,180,254,0.38)" : 0, background: hours === value ? "linear-gradient(90deg, #3d1580, #6b21a8)" : "transparent", color: hours === value ? "#fff" : "rgba(216,180,254,0.8)", fontSize: 11, fontWeight: 800 }}>{value === "all" ? "All-Time" : `${value} hours`}</button>)}
          </div>

          <div aria-label="Payout amount activity" style={{ height: 78, display: "flex", alignItems: "flex-end", gap: 3, marginTop: 10, padding: "0 1px", borderBottom: "1px solid rgba(255,255,255,.22)" }}>
            {chartBars.map((bucket) => {
              const height = bucket.totalUsd ? Math.max(5, (bucket.totalUsd / maxBucket) * 70) : 3;
              const isSelected = bucket.index === (activeBucket?.index ?? 0);
              return <button key={bucket.index} type="button" onClick={() => setSelectedBucket(bucket.index)} aria-label={`${chartLabel(bucket.index)}: ${money(bucket.totalUsd)} from ${bucket.payoutCount} payouts`} aria-pressed={isSelected} title={`${chartLabel(bucket.index)} · ${money(bucket.totalUsd)} · ${bucket.payoutCount} payouts`} style={{ flex: 1, minWidth: 2, height, padding: 0, border: 0, cursor: "pointer", background: isSelected ? "#d8b4fe" : "linear-gradient(180deg, #a855f7, #6b21a8)", opacity: bucket.totalUsd ? 1 : .4, clipPath: "polygon(5px 0, 100% 0, 100% 100%, 0 100%, 0 5px)", boxShadow: isSelected ? "0 0 10px rgba(216,180,254,.4)" : "none" }} />;
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 5, color: "rgba(255,255,255,.48)", fontSize: 10 }}><span>{hours === "all" ? "12d ago" : `${hours}h ago`}</span><span>{hours === "all" ? "6d ago" : `${hours / 2}h ago`}</span><span>Today</span></div>
          <div style={{ marginTop: 8, color: "rgba(255,255,255,.76)", fontSize: 11 }}><strong style={{ color: "#fff" }}>{chartLabel(activeBucket?.index ?? 0)}</strong> &nbsp;{money(activeBucket?.totalUsd ?? 0)} · {(activeBucket?.payoutCount ?? 0).toLocaleString()} payouts</div>
          <div style={{ display: "flex", gap: 14, marginTop: 7, color: "rgba(255,255,255,.68)", fontSize: 11 }}><span>Today: <strong style={{ color: "#fff" }}>{money(data?.summary.todayTotalUsd ?? 0)}</strong></span><span>{(data?.summary.todayPayoutCount ?? 0).toLocaleString()} payouts</span></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 10, paddingTop: 9, borderTop: "1px solid rgba(255,255,255,.12)" }}>
            <div><div style={{ color: "rgba(255,255,255,.56)", fontSize: 10 }}>Payouts</div><strong style={{ display: "block", marginTop: 3, fontSize: 16 }}>{(data?.summary.payoutCount ?? 0).toLocaleString()}</strong></div>
            <div><div style={{ color: "rgba(255,255,255,.56)", fontSize: 10 }}>People paid</div><strong style={{ display: "block", marginTop: 3, fontSize: 16 }}>{(data?.summary.peoplePaid ?? 0).toLocaleString()}</strong></div>
            <div><div style={{ color: "rgba(255,255,255,.56)", fontSize: 10 }}>Last payout</div><strong style={{ display: "block", marginTop: 3, fontSize: 13 }}>{timeAgo(data?.summary.latestAt)}</strong></div>
          </div>
        </section>

        <section className="angular-page-card" aria-label="Latest payouts" style={{ overflow: "hidden", background: "#121318", border: "1px solid rgba(255,255,255,.07)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 10px", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <div><h2 style={{ margin: 0, fontSize: 16, fontWeight: 950 }}>Latest payouts</h2><p style={{ margin: "3px 0 0", color: "rgba(255,255,255,.48)", fontSize: 11 }}>{periodLabel}</p></div>
            <div style={{ display: "flex", padding: 3, gap: 3, background: "rgba(13,13,26,0.72)", border: "1px solid rgba(216,180,254,0.28)" }}>
              {(["newest", "largest"] as const).map((value) => <button key={value} type="button" onClick={() => setSort(value)} aria-pressed={sort === value} className="angular-cut-control" style={{ minWidth: 62, minHeight: 30, padding: "0 8px", border: sort === value ? "1px solid rgba(216,180,254,0.38)" : 0, background: sort === value ? "linear-gradient(90deg, #3d1580, #6b21a8)" : "transparent", color: sort === value ? "#fff" : "rgba(216,180,254,0.8)", fontSize: 11, fontWeight: 800 }}>{value === "newest" ? "Newest" : "Largest"}</button>)}
            </div>
          </div>
          {isLoading ? <div style={{ padding: 22, textAlign: "center", color: "rgba(255,255,255,.5)", fontSize: 12 }}>Loading payout history…</div>
            : isError ? <div style={{ padding: 22, textAlign: "center", color: "#fca5a5", fontSize: 12 }}>Payout history is temporarily unavailable.</div>
            : displayedPayouts.length === 0 ? <div style={{ padding: 22, textAlign: "center", color: "rgba(255,255,255,.5)", fontSize: 12 }}>{sort === "largest" ? "No payouts above $0.20 in this period." : "No completed payouts in this period yet."}</div>
            : displayedPayouts.map((payout, index) => {
              const txUrl = payout.network === "TON"
                ? `https://tonviewer.com/transaction/${encodeURIComponent(payout.transactionHash)}`
                : /^https?:\/\//i.test(payout.transactionHash) ? payout.transactionHash : "";
              return <article key={`${payout.transactionHash}-${index}`} style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 9px", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
                <span aria-hidden="true" style={{ width: 37, height: 37, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: "50%", background: "rgba(26,160,135,.12)", color: "#45d7b3" }}><CircleDollarSign size={20} /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}><strong style={{ color: "#fff", fontSize: 13, fontWeight: 900 }}>{payout.name}</strong><span style={{ color: "rgba(255,255,255,.52)", fontSize: 10 }}>{payout.paymentNumber}</span></div>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5, marginTop: 4, color: "rgba(255,255,255,.55)", fontSize: 10 }}><span>{payout.network === "TON" ? "TON network" : "USDT payout"}</span><span>·</span><span>{payout.amountTon > 0 ? `${payout.amountTon.toFixed(4)} TON` : payout.network === "USDT" ? "USDT" : "TON payout"}</span></div>
                  {txUrl ? <a href={txUrl} target="_blank" rel="noreferrer" aria-label={`View transaction ${payout.transactionHash}`} style={{ display: "inline-flex", alignItems: "center", gap: 2, maxWidth: "100%", marginTop: 4, color: "rgba(199,204,220,.68)", fontSize: 10, textDecoration: "none" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{compactHash(payout.transactionHash)}</span><ArrowUpRight size={11} style={{ flexShrink: 0 }} /></a> : <span style={{ display: "block", marginTop: 4, color: "rgba(199,204,220,.68)", fontSize: 10 }}>{compactHash(payout.transactionHash)}</span>}
                </div>
                <div style={{ flexShrink: 0, textAlign: "right" }}><strong style={{ display: "block", fontSize: 14, fontWeight: 950 }}>{money(payout.amountUsd)}</strong><span style={{ display: "inline-flex", alignItems: "center", gap: 3, marginTop: 4, color: "rgba(255,255,255,.49)", fontSize: 10 }}><Clock3 size={10} />{timeAgo(payout.paidAt)}</span></div>
              </article>;
            })}
        </section>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 5, marginTop: 10, color: "rgba(255,255,255,.35)", fontSize: 10 }}><BarChart3 size={12} /><span>Showing approved TON and USDT payouts</span><UsersRound size={12} /></div>
        </> : <WithdrawHistorySection />}
      </main>
    </Layout>
  );
}
