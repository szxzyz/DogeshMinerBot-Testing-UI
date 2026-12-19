import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, UserPlus, Users } from "lucide-react";
import Layout from "@/components/Layout";
import { WorkerAvatar } from "@/components/MiningFactory";
import { buildWorkers, activeWorkerCount } from "@/game/workers";
import { formatDogs } from "@/lib/currency";

// Recruit / worker management UI. Worker stats are derived from the user's
// real mining power (see game/workers.ts) with the existing miningCalc
// helpers — no new earning formula. Worker upgrades and direct recruitment
// are honest Phase 2 placeholders; the real "+1 GH per active friend" invite
// flow links to /affiliates.

function fmt2(v: number) {
  return Number.isFinite(v) ? v.toFixed(2) : "0.00";
}

export default function Recruit() {
  const [, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: state, isLoading } = useQuery<any>({ queryKey: ["/api/mining/state"], retry: false, staleTime: 15_000 });
  const { data: xpStatus } = useQuery<any>({ queryKey: ["/api/xp/status"], retry: false, staleTime: 60_000 });

  const power = Math.max(0, Number(state?.powerGh ?? 0) || 0);
  const perHour = Math.max(0, Number(state?.perHourDogs ?? 0) || 0);
  const perSession = Math.max(0, Number(state?.perSessionDogs ?? 0) || 0);
  const level = xpStatus?.enabled ? Math.max(1, Number(xpStatus.level) || 1) : 1;
  const workers = buildWorkers(power, level, !!state?.isActive);
  const crew = activeWorkerCount(workers);
  const locked = workers.length - crew;
  const balance = Math.max(0, Number(user?.gramBalance ?? 0) || 0);

  return (
    <Layout>
      <main className="game-page">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/")} className="game-btn game-btn--ghost" style={{ width: 42, minHeight: 42, padding: 0, borderRadius: 14 }}>
            <ArrowLeft size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="game-kicker">RECRUIT</div>
            <h1 className="game-h1" style={{ fontSize: 24 }}>Worker <span>Crew</span></h1>
          </div>
        </header>

        {/* Total worker hashrate (real backend values) */}
        <section className="game-panel game-panel--amber" aria-label="Total worker hashrate" style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 10 }}>
            <div>
              <div className="game-kicker">TOTAL WORKER HASHRATE</div>
              <div style={{ fontSize: 30, lineHeight: 1.05, fontWeight: 950, letterSpacing: "-0.04em", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
                {fmt2(power)} <span style={{ fontSize: 15, color: "#8ea0b3" }}>GH</span>
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 15, fontWeight: 950, color: "#ffd166", fontVariantNumeric: "tabular-nums" }}>+{fmt2(perHour)}/h</div>
              <div style={{ fontSize: 10.5, fontWeight: 750, color: "#8ea0b3", marginTop: 2 }}>+{fmt2(perSession)} DOGS / 4h</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
            <span className="game-chip game-chip--green"><Users size={12} /> {crew} active</span>
            <span className="game-chip game-chip--dim">{locked} locked slot{locked === 1 ? "" : "s"}</span>
            <span className="game-chip game-chip--amber">{state?.isActive ? "Shift running" : "Shift paused"}</span>
          </div>
        </section>

        {/* Worker collection */}
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "0 2px 8px" }}>
          <h2 className="game-kicker" style={{ margin: 0 }}>WORKER COLLECTION</h2>
          <span style={{ fontSize: 10.5, fontWeight: 800, color: "#8ea0b3" }}>{fmt2(balance)} DOGS balance</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
          {isLoading && <p className="game-sub" style={{ textAlign: "center" }}>Loading crew…</p>}
          {!isLoading && workers.map((worker) => {
            const isLocked = worker.status === "locked";
            return (
              <article key={worker.id} className={`game-worker${isLocked ? " game-worker--locked" : ""}`} aria-label={`${worker.name} — ${isLocked ? "locked" : worker.status}`}>
                <span className="game-worker__avatar"><WorkerAvatar hue={worker.hue} locked={isLocked} /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="game-worker__name">{worker.name}</span>
                    <span className="game-chip game-chip--dim" style={{ padding: "2px 6px", fontSize: 9 }}>LV {worker.level}</span>
                  </div>
                  <div className="game-worker__role">{worker.role}</div>
                  {isLocked ? (
                    <div className="game-worker__meta"><span className="game-chip game-chip--dim">Locked · Phase 2</span></div>
                  ) : (
                    <div className="game-worker__meta">
                      <span className="game-chip">{fmt2(worker.hashrateGh)} GH</span>
                      <span className="game-chip game-chip--amber">+{fmt2(worker.perHourDogs)}/h</span>
                      <span className={`game-chip ${worker.status === "working" ? "game-chip--green" : "game-chip--dim"}`}>{worker.status === "working" ? "Working" : "Standby"}</span>
                    </div>
                  )}
                </div>
                <button type="button" className="game-worker__action" disabled aria-label={isLocked ? `${worker.name} locked` : `Upgrade ${worker.name} — Phase 2`}>
                  {isLocked ? "Locked" : "Upgrade"}
                </button>
              </article>
            );
          })}
        </div>

        {/* Recruit actions */}
        <section className="game-panel game-panel--cyan" aria-label="Recruit workers" style={{ marginBottom: 12 }}>
          <div className="game-kicker" style={{ color: "#7fe3ff" }}>RECRUIT MORE WORKERS</div>
          <p className="game-sub" style={{ marginTop: 4 }}>
            Each active friend adds +1 GH to your mining power and joins your crew. Direct hiring with DOGS opens in Phase 2 — no worker purchases are active yet.
          </p>
          <button type="button" onClick={() => setLocation("/affiliates")} className="game-btn" style={{ width: "100%", marginTop: 10 }}>
            <UserPlus size={17} /> Invite a friend
          </button>
        </section>
      </main>
    </Layout>
  );
}
