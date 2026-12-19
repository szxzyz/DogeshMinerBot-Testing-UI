import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Gift } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import { formatUserReward } from "@/lib/rewardFormat";
import { formatDogs } from "@/lib/currency";
import { accruedDogs, remainingSeconds, MINING_SESSION_SECONDS } from "../../../shared/miningCalc";

// Full-width mining layout (reference Axionet style, no card/box):
//   Total balance / DOGS balance / Miner ON-OFF + live rate / centered token
//   image / session hint / Start Mining button.
// Rate = GH × 0.42 (server value), session = 4 hours. Claiming stays on the
// server's secure conditional-reset endpoint; nothing is credited client-side.
function fmtDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export default function HomeMiningSection() {
  const queryClient = useQueryClient();
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false, staleTime: 15_000 });
  const { data: state, isLoading } = useQuery<any>({
    queryKey: ["/api/mining/state"],
    retry: false,
    staleTime: 10_000,
    refetchInterval: 20_000,
  });
  const [now, setNow] = useState(() => Date.now());
  const [tokenTapped, setTokenTapped] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const balance = Math.max(0, Number(user?.gramBalance ?? 0));
  const power = Math.max(0, Number(state?.powerGh ?? 1));
  const perHour = Math.max(0, Number(state?.perHourDogs ?? 0));
  const startedAtMs = state?.startedAt ? new Date(state.startedAt).getTime() : 0;
  const elapsed = startedAtMs ? Math.max(0, (now - startedAtMs) / 1000) : 0;
  const accrued = startedAtMs ? accruedDogs(power, elapsed) : 0;
  const remaining = startedAtMs ? remainingSeconds(elapsed) : MINING_SESSION_SECONDS;
  const isActive = !!state?.isActive;
  const isComplete = isActive && remaining <= 0;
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
    onSuccess: () => { showNotification("Mining started", "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Could not start mining", "error"),
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/mining/claim", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Could not claim mining reward");
      return d;
    },
    onSuccess: (d: any) => { showNotification(`+${formatDogs(d.amountDogs || 0)} claimed`, "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Could not claim mining reward", "error"),
  });

  const bonusMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/mining/daily-bonus", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Daily bonus unavailable");
      return d;
    },
    onSuccess: () => { showNotification("+0.50 GH added to your mining power", "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Daily bonus unavailable", "error"),
  });

  const busy = startMutation.isPending || claimMutation.isPending;
  const action = () => {
    if (isComplete) claimMutation.mutate();
    else if (!isActive) startMutation.mutate();
  };
  // Same tap feedback as the old Mine card: float + glow while idle, a quick
  // squash on tap and a burst of light points. Tapping the token also starts
  // the session when none is running.
  const tapToken = () => {
    setTokenTapped(true);
    setShowBurst(true);
    window.setTimeout(() => setTokenTapped(false), 520);
    window.setTimeout(() => setShowBurst(false), 700);
    if (!isActive) startMutation.mutate();
  };
  const burstPoints: Array<[string, string]> = [["-56px", "-42px"], ["0px", "-68px"], ["56px", "-42px"], ["68px", "8px"], ["-68px", "8px"], ["-42px", "54px"], ["42px", "54px"]];

  return (
    <section aria-label="DOGS mining" style={{ margin: "6px 0 18px" }}>
      <div style={{ fontSize: 12, fontWeight: 650, color: "#9AA8B6" }}>Total balance</div>
      <div style={{ fontSize: "clamp(38px, 12vw, 50px)", fontWeight: 950, letterSpacing: "-0.055em", lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>
        {formatUserReward(balance)} <span style={{ fontSize: 16, letterSpacing: 0, color: "#9AA8B6" }}>DOGS</span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 850 }}>
          Miner:
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: isActive ? "#20D987" : "#9AA8B6" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: isActive ? "#20D987" : "#9AA8B6" }} />
            {isActive ? "ON" : "OFF"}
          </span>
        </span>
        <span className="reward-amount-green" style={{ fontSize: 14, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>
          +{Number(perHour).toFixed(4)} DOGS/h
        </span>
      </div>

      <style>{`
        @keyframes axnFloat { 0%,100% { transform: translateY(0) rotate(-1.5deg) scale(1); } 50% { transform: translateY(-9px) rotate(1.5deg) scale(1.04); } }
        @keyframes axnGlow { 0%,100% { filter: drop-shadow(0 0 12px rgba(37,99,235,.85)) drop-shadow(0 0 26px rgba(37,99,235,.4)); } 50% { filter: drop-shadow(0 0 20px rgba(147,197,253,1)) drop-shadow(0 0 44px rgba(37,99,235,.75)); } }
        @keyframes axnTap { 0% { transform: scale(1); } 35% { transform: scale(.88) rotate(-5deg); } 70% { transform: scale(1.12) rotate(5deg); } 100% { transform: scale(1); } }
        .axn-token { animation: axnFloat 3.2s ease-in-out infinite, axnGlow 2.1s ease-in-out infinite; transition: transform .18s ease; will-change: transform, filter; }
        .axn-token.tapped { animation: axnTap .52s cubic-bezier(.2,.8,.25,1), axnGlow .52s ease-in-out; }
        @keyframes axnPoint { 0% { opacity: 1; transform: translate(-50%,-50%) translate(0,0) scale(.25); } 55% { opacity: 1; transform: translate(-50%,-50%) translate(var(--x),var(--y)) scale(1); } 100% { opacity: 0; transform: translate(-50%,-50%) translate(calc(var(--x) * 1.35),calc(var(--y) * 1.35)) scale(.15); } }
        .axn-point { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; border-radius: 999px; background: #93c5fd; box-shadow: 0 0 10px #60a5fa, 0 0 20px rgba(37,99,235,.85); animation: axnPoint .68s cubic-bezier(.2,.8,.25,1) forwards; pointer-events: none; }
      `}</style>
      <div style={{ display: "flex", justifyContent: "center", margin: "16px 0 12px" }}>
        <button
          type="button"
          onClick={tapToken}
          aria-label={isActive ? "Mining session" : "Tap to start mining"}
          style={{ position: "relative", border: "none", background: "none", padding: 0, cursor: isActive ? "default" : "pointer", WebkitTapHighlightColor: "transparent" }}
        >
          <img
            className={tokenTapped ? "axn-token tapped" : "axn-token"}
            src="/assets/axionet-mining.webp"
            alt="DOGS mining token"
            style={{ width: 122, height: 122, objectFit: "contain", display: "block" }}
          />
          {showBurst && (
            <span aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
              {burstPoints.map(([x, y]) => (
                <span key={`${x}-${y}`} className="axn-point" style={{ "--x": x, "--y": y } as React.CSSProperties} />
              ))}
            </span>
          )}
        </button>
      </div>

      <div style={{ textAlign: "center", fontSize: 12.5, fontWeight: 650, color: "#9AA8B6", minHeight: 34 }}>
        {isLoading ? "Loading mining status…"
          : isActive
            ? <>{fmtDuration(remaining)} left · <span style={{ color: "#20D987", fontWeight: 900 }}>{formatDogs(accrued)}</span> mined</>
            : "Tap to start your 4 hours session"}
      </div>

      <button
        type="button"
        onClick={action}
        disabled={busy || (isActive && !isComplete)}
        style={{ width: "100%", height: 50, marginTop: 6, border: "none", borderRadius: 14, background: isActive && !isComplete ? "#1E2A36" : "linear-gradient(90deg, #25527C, #326B9C)", color: isActive && !isComplete ? "rgba(255,255,255,0.6)" : "#fff", fontSize: 15, fontWeight: 950, letterSpacing: "0.03em", cursor: busy || (isActive && !isComplete) ? "default" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: isActive && !isComplete ? "none" : "0 8px 20px rgba(37,99,235,0.28)" }}
      >
        {busy && <Loader2 size={18} className="animate-spin" />}
        {claimMutation.isPending ? "Claiming…"
          : startMutation.isPending ? "Starting…"
          : isActive ? (isComplete ? `Claim ${formatDogs(state?.perSessionDogs ?? 0)}` : `Mining · ${fmtDuration(remaining)} left`)
          : "Start Mining"}
      </button>

      {bonusAvailable && (
        <button
          type="button"
          onClick={() => bonusMutation.mutate()}
          disabled={bonusMutation.isPending}
          style={{ width: "100%", height: 38, marginTop: 8, border: "none", background: "none", color: "#E9B64D", fontSize: 12, fontWeight: 850, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer", opacity: bonusMutation.isPending ? 0.6 : 1 }}
        >
          <Gift size={14} /> {bonusMutation.isPending ? "Claiming…" : "Daily bonus · +0.5 GH"}
        </button>
      )}
    </section>
  );
}
