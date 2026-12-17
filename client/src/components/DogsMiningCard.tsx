import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Pickaxe, Loader2, Gift } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import { accruedDogs, remainingSeconds, MINING_SESSION_SECONDS } from "../../../shared/miningCalc";

// DOGS Mining card (replaces the DOGS farming card on Home).
// 1 GH = 0.42 DOGS/hour, 6-hour sessions. The displayed accrued amount ticks
// locally from the server-provided start time and power; the server recomputes
// and credits the exact amount on claim.
function fmt(v: number) {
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
  const { data: state, isLoading } = useQuery<any>({
    queryKey: ["/api/mining/state"],
    retry: false,
    staleTime: 10_000,
    refetchInterval: 20_000,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const power = Math.max(0, Number(state?.powerGh ?? 1));
  const perHour = Math.max(0, Number(state?.perHourDogs ?? 0));
  const perSession = Math.max(0, Number(state?.perSessionDogs ?? 0));
  const startedAtMs = state?.startedAt ? new Date(state.startedAt).getTime() : 0;
  const elapsed = startedAtMs ? Math.max(0, (now - startedAtMs) / 1000) : 0;
  const accrued = startedAtMs ? accruedDogs(power, elapsed) : 0;
  const remaining = startedAtMs ? remainingSeconds(elapsed) : MINING_SESSION_SECONDS;
  const progress = startedAtMs ? Math.min(100, (Math.min(elapsed, MINING_SESSION_SECONDS) / MINING_SESSION_SECONDS) * 100) : 0;
  const isActive = !!state?.isActive;
  const bonusAvailable = !!state?.bonusAvailable;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/mining/state"] });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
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
    onSuccess: (d: any) => { showNotification(`+${fmt(Number(d.amountDogs || 0))} DOGS claimed`, "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Could not claim mining reward", "error"),
  });

  const bonusMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/mining/daily-bonus", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Daily bonus unavailable");
      return d;
    },
    onSuccess: (d: any) => { showNotification(`+${fmt(Number(d.bonusGh || 0.5))} GH added to your mining power`, "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Daily bonus unavailable", "error"),
  });

  const pending = startMutation.isPending || claimMutation.isPending;

  return (
    <section style={{ maxWidth: 680, width: "100%", margin: "10px auto 20px" }} aria-label="DOGS mining">
      <div className="home-card-surface" style={{ borderRadius: 22, padding: "13px 14px 12px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div aria-hidden="true" style={{ width: 40, height: 40, flex: "0 0 40px", display: "grid", placeItems: "center", borderRadius: 12, background: "linear-gradient(145deg, #ffd84a, #f2a900)", color: "#fff", boxShadow: "0 5px 16px rgba(0,0,0,0.24)" }}>
              <Pickaxe size={22} strokeWidth={2.4} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "#f7f7f7", fontSize: 18, lineHeight: 1.15, fontWeight: 800 }}>DOGS Mining</div>
              <div style={{ marginTop: 2, color: "rgba(255,255,255,0.68)", fontSize: 12, lineHeight: 1.3 }}>
                {fmt(power)} GH · {fmt(perHour)} DOGS/hr · {fmt(perSession)} per session
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => isActive ? claimMutation.mutate() : startMutation.mutate()}
            disabled={isLoading || pending}
            aria-label={isActive ? "Claim mining reward" : "Start mining session"}
            className="active:scale-[0.98] transition-transform"
            style={{ minWidth: 92, height: 38, padding: "0 16px", display: "flex", flex: "0 0 auto", alignItems: "center", justifyContent: "center", gap: 7, border: 0, borderRadius: 999, background: "#087ff5", color: "#fff", opacity: isLoading || pending ? 0.6 : 1, cursor: isLoading || pending ? "not-allowed" : "pointer", fontSize: 14, fontWeight: 800 }}
          >
            {pending && <Loader2 size={17} className="animate-spin" />}
            {isLoading ? "Loading" : claimMutation.isPending ? "Claiming" : startMutation.isPending ? "Starting" : isActive ? `Claim ${fmt(accrued)}` : "Start"}
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10, fontVariantNumeric: "tabular-nums" }}>
          <span className="reward-amount-green" aria-live="off" style={{ fontSize: "clamp(27px, 8vw, 36px)", lineHeight: 1, fontWeight: 850, letterSpacing: "-0.04em" }}>{fmt(accrued)} DOGS</span>
          <span style={{ color: "#9b9ba0", fontSize: 14, fontWeight: 600 }}>of <span className="reward-amount-green">{fmt(perSession)} DOGS</span></span>
        </div>

        <div
          role="progressbar"
          aria-label="Mining session progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          style={{ height: 7, width: "100%", background: "rgba(255,255,255,0.16)", borderRadius: 99, overflow: "hidden", marginBottom: 7 }}
        >
          <div style={{ height: "100%", width: `${progress}%`, minWidth: isActive ? 8 : 0, background: "#ffc52e", borderRadius: 99, transition: "width 0.5s linear" }} />
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ color: "rgba(255,255,255,0.68)", fontSize: 12, lineHeight: 1.3, fontVariantNumeric: "tabular-nums" }}>
            {isActive ? <><Clock size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{remaining <= 0 ? "Session complete · Ready to claim" : `Time left ${fmtDuration(remaining)}`}</> : isLoading ? "Loading mining status…" : "Ready to start · 6-hour session"}
          </span>
          <button
            type="button"
            onClick={() => bonusMutation.mutate()}
            disabled={!bonusAvailable || bonusMutation.isPending || isLoading}
            className="angular-cut-control"
            style={{ minHeight: 32, padding: "0 12px", border: 0, background: bonusAvailable ? "linear-gradient(90deg, #25527C, #326B9C)" : "#1E2A36", color: "#fff", fontSize: 11.5, fontWeight: 900, display: "inline-flex", alignItems: "center", gap: 6, cursor: bonusAvailable ? "pointer" : "default", opacity: bonusAvailable ? 1 : 0.65, flexShrink: 0 }}
          >
            <Gift size={14} /> {bonusMutation.isPending ? "Claiming…" : bonusAvailable ? "+0.50 GH bonus" : "Bonus in 24h"}
          </button>
        </div>
      </div>
    </section>
  );
}
