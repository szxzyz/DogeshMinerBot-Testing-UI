import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Loader2 } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import MiningFactory from "@/components/MiningFactory";
import { accruedDogs, hourlyDogs, remainingSeconds, sessionDogs, MINING_SESSION_SECONDS } from "../../../shared/miningCalc";
import { formatDogs } from "@/lib/currency";
import { buildWorkers, activeWorkerCount } from "@/game/workers";

// Home mining hero: 3D factory scene with live mining statistics and the
// animated Axionet core token. 1 GH = 0.42 DOGS/hour, 4-hour sessions. All
// values come from the existing /api/mining/state and /api/auth/user data;
// the displayed accrued amount ticks locally and the server recomputes the
// exact amount on claim.
function fmt2(v: number) {
  return Number.isFinite(v) ? v.toFixed(2) : "0.00";
}

// Mining rate is shown with 2 decimals, e.g. "+0.25/h".
function fmtRate(v: number) {
  return Number.isFinite(v) ? v.toFixed(2) : "0.00";
}

function fmtDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export default function DogsMiningCard() {
  const queryClient = useQueryClient();
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false });
  const { data: state, isLoading } = useQuery<any>({
    queryKey: ["/api/mining/state"],
    retry: false,
    staleTime: 10_000,
    refetchInterval: 20_000,
  });
  const { data: xpStatus } = useQuery<any>({
    queryKey: ["/api/xp/status"],
    retry: false,
    staleTime: 60_000,
  });
  // Sum of real mining rewards from the existing earnings feed (last 100 rows).
  const { data: earningsData } = useQuery<any>({
    queryKey: ["/api/earnings", "home-mining-total"],
    queryFn: async () => {
      const r = await fetch("/api/earnings?category=all&limit=100", { credentials: "include" });
      return r.ok ? r.json() : null;
    },
    retry: false,
    staleTime: 60_000,
  });
  const [now, setNow] = useState(() => Date.now());
  const [tokenTapped, setTokenTapped] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  const tapTimers = useRef<number[]>([]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => () => { tapTimers.current.forEach((id) => window.clearTimeout(id)); }, []);

  // Same tap feedback as the old Mine page token: bounce + burst on tap.
  const tapToken = () => {
    setTokenTapped(true);
    setShowBurst(true);
    tapTimers.current.push(window.setTimeout(() => setTokenTapped(false), 520));
    tapTimers.current.push(window.setTimeout(() => setShowBurst(false), 700));
  };

  const balance = Math.max(0, Number(user?.gramBalance ?? 0) || 0);
  const power = Math.max(0, Number(state?.powerGh ?? 1));
  const perHour = Math.max(0, Number(state?.perHourDogs ?? hourlyDogs(power)));
  const startedAtMs = state?.startedAt ? new Date(state.startedAt).getTime() : 0;
  const elapsed = startedAtMs ? Math.max(0, (now - startedAtMs) / 1000) : 0;
  const accrued = startedAtMs ? accruedDogs(power, elapsed) : 0;
  const remaining = startedAtMs ? remainingSeconds(elapsed) : MINING_SESSION_SECONDS;
  const isActive = !!state?.isActive;
  const isComplete = isActive && remaining <= 0;
  const bonusAvailable = !!state?.bonusAvailable;

  const level = xpStatus?.enabled ? Math.max(1, Number(xpStatus.level) || 1) : 1;
  const workers = buildWorkers(power, level, isActive);
  const crewCount = activeWorkerCount(workers);

  const earningRows: any[] = earningsData?.earnings ?? (Array.isArray(earningsData) ? earningsData : []);
  const miningRows = earningRows.filter((e: any) => String(e?.source || "") === "mining");
  const totalMined = miningRows.reduce((sum: number, e: any) => sum + Math.max(0, Number(e.amount || 0)), 0);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/mining/state"] });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    queryClient.invalidateQueries({ queryKey: ["/api/earnings", "home-mining-total"] });
  };

  const startMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/mining/start", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Could not start mining");
      return d;
    },
    onSuccess: () => { showNotification("Mining started — rewards accrue hourly", "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Could not start mining", "error"),
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/mining/claim", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Could not claim mining reward");
      return d;
    },
    onSuccess: (d: any) => { showNotification(`+${fmt2(Number(d.amountDogs || 0))} DOGS claimed`, "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Could not claim mining reward", "error"),
  });

  const bonusMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/mining/daily-bonus", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Daily bonus unavailable");
      return d;
    },
    onSuccess: (d: any) => { showNotification(`+${fmt2(Number(d.bonusGh ?? 0.5))} GH added to your mining power`, "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Daily bonus unavailable", "error"),
  });

  const pending = startMutation.isPending || claimMutation.isPending;
  const actionDisabled = isLoading || pending;

  return (
    <section aria-label="DOGS mining" className="game-hero">
      <div className="game-hero__top">
        <div style={{ minWidth: 0 }}>
          <div className="game-hero__balance-label">TOTAL BALANCE</div>
          <div className="game-hero__balance">{formatDogs(balance)}</div>
        </div>
        <div className="game-hero__status">
          <div className="game-hero__miner">
            Miner: <span style={{ color: isActive ? "#20D987" : "#fff" }}>{isActive ? "ON" : "OFF"}</span>
          </div>
          <div className="game-hero__rate">+{fmtRate(perHour)}/h</div>
        </div>
      </div>

      <style>{`
        @keyframes axnFloat { 0%,100% { transform: translateY(0) rotate(-1deg) scale(1); } 50% { transform: translateY(-7px) rotate(1deg) scale(1.025); } }
        @keyframes axnGlow { 0%,100% { filter: drop-shadow(0 0 10px rgba(37,99,235,.78)) drop-shadow(0 0 24px rgba(37,99,235,.35)); } 50% { filter: drop-shadow(0 0 18px rgba(147,197,253,1)) drop-shadow(0 0 40px rgba(37,99,235,.68)); } }
        @keyframes axnTap { 0% { transform: scale(1); } 35% { transform: scale(.9) rotate(-4deg); } 70% { transform: scale(1.1) rotate(4deg); } 100% { transform: scale(1); } }
        .axn-token { animation: axnFloat 3.2s ease-in-out infinite, axnGlow 2.1s ease-in-out infinite; transition: transform .18s ease; }
        .axn-token.tapped { animation: axnTap .52s cubic-bezier(.2,.8,.25,1), axnGlow .52s ease-in-out; }
        @keyframes axnPoint { 0% { opacity: 1; transform: translate(-50%,-50%) translate(0,0) scale(.25); } 55% { opacity: 1; transform: translate(-50%,-50%) translate(var(--x),var(--y)) scale(1); } 100% { opacity: 0; transform: translate(-50%,-50%) translate(calc(var(--x) * 1.35),calc(var(--y) * 1.35)) scale(.15); } }
        .axn-point { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; border-radius: 999px; background: #93c5fd; box-shadow: 0 0 10px #60a5fa, 0 0 20px rgba(37,99,235,.85); animation: axnPoint .68s cubic-bezier(.2,.8,.25,1) forwards; pointer-events: none; }
      `}</style>

      <MiningFactory active={isActive} workerCount={crewCount}>
        <div
          onPointerDown={tapToken}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") tapToken(); }}
          role="button"
          tabIndex={0}
          aria-label="Tap Axionet mining token"
          style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", width: "100%", cursor: "pointer", background: "transparent", border: 0 }}
        >
          <img
            className={tokenTapped ? "axn-token tapped" : "axn-token"}
            src="/assets/axionet-mining.webp"
            alt="Axionet mining core"
            width={150}
            height={150}
            style={{ display: "block", width: "min(132px, 40vw)", height: "auto", maxWidth: 150, objectFit: "contain", margin: "0 auto", background: "transparent", border: 0, boxShadow: "none" }}
          />
          {showBurst && <div aria-hidden="true">{([["-56px", "-42px"], ["0px", "-68px"], ["56px", "-42px"], ["68px", "8px"], ["-68px", "8px"], ["-42px", "54px"], ["42px", "54px"]] as const).map(([x, y]) => <span key={`${x}-${y}`} className="axn-point" style={{ "--x": x, "--y": y } as React.CSSProperties} />)}</div>}
        </div>
      </MiningFactory>

      {isActive ? (
        <div style={{ textAlign: "center" }}>
          <div aria-live="off" style={{ fontSize: 17, fontWeight: 950, color: "#20D987", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
            +{fmt2(accrued)} DOGS accrued
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "#8ea0b3", marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
            {isComplete ? "Session complete — claim your DOGS" : `Time left ${fmtDuration(remaining)}`}
          </div>
        </div>
      ) : (
        <div style={{ textAlign: "center", fontSize: 13, fontWeight: 700, color: "#8ea0b3" }}>
          {isLoading ? "Loading mining status…" : "Tap to start your 4 hours session"}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
        <button
          type="button"
          onClick={() => (isActive ? claimMutation.mutate() : startMutation.mutate())}
          disabled={actionDisabled}
          aria-label={isActive ? "Claim mining reward" : "Start mining session"}
          className="game-btn"
          style={{ minWidth: 214 }}
        >
          {(startMutation.isPending || claimMutation.isPending) && <Loader2 size={17} className="animate-spin" />}
          {isLoading ? "Loading" : claimMutation.isPending ? "Claiming…" : startMutation.isPending ? "Starting…" : isActive ? `Claim ${fmt2(accrued)} DOGS` : "Start Mining"}
        </button>
      </div>

      <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
        <button
          type="button"
          onClick={() => bonusMutation.mutate()}
          disabled={!bonusAvailable || bonusMutation.isPending || isLoading}
          className="game-chip game-chip--amber"
          style={{ border: 0, minHeight: 32, padding: "0 12px", cursor: bonusAvailable ? "pointer" : "default", opacity: bonusAvailable ? 1 : 0.7 }}
        >
          <Gift size={14} /> {bonusMutation.isPending ? "Claiming…" : bonusAvailable ? "+0.50 GH daily bonus" : "Daily bonus in 24h"}
        </button>
      </div>

      {/* Live mining statistics (all values from existing backend data) */}
      <div className="game-grid-2" style={{ marginTop: 14 }}>
        <div className="game-stat">
          <div className="game-stat__label">TOTAL HASHRATE</div>
          <div className="game-stat__value game-stat__value--cyan">{fmt2(power)} GH</div>
          <div className="game-stat__sub">{crewCount} worker{crewCount === 1 ? "" : "s"} on shift</div>
        </div>
        <div className="game-stat">
          <div className="game-stat__label">EARNING RATE</div>
          <div className="game-stat__value game-stat__value--amber">+{fmtRate(perHour)}/h</div>
          <div className="game-stat__sub">+{fmt2(sessionDogs(power))} DOGS per 4h session</div>
        </div>
        <div className="game-stat">
          <div className="game-stat__label">TOTAL MINED</div>
          <div className="game-stat__value game-stat__value--green">{fmt2(totalMined)} DOGS</div>
          <div className="game-stat__sub">From recent mining rewards</div>
        </div>
        <div className="game-stat">
          <div className="game-stat__label">PRODUCTION</div>
          <div className="game-stat__value">{isActive ? `${fmt2(accrued)} DOGS` : "Standby"}</div>
          <div className="game-stat__sub">{isActive ? (isComplete ? "Session complete" : `Timer ${fmtDuration(remaining)}`) : "Start a 4h session"}</div>
        </div>
      </div>
    </section>
  );
}
