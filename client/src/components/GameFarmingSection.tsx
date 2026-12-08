import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, DollarSign, Loader2 } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import { apiRequest } from "@/lib/queryClient";

const CYCLE_SECONDS = 60 * 60;
const CYCLE_REWARD_USD = 0.0015;

function formatCountdown(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function GameFarmingSection() {
  const queryClient = useQueryClient();
  const { data: farm, isLoading } = useQuery<any>({
    queryKey: ["/api/farming/state"],
    retry: false,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isActive = Boolean(farm?.isActive);
  const cycleSeconds = Number(farm?.durationSeconds) > 0 ? Number(farm.durationSeconds) : CYCLE_SECONDS;
  const cycleRewardUSD = Number(farm?.cycleRewardUSD) > 0 ? Number(farm.cycleRewardUSD) : CYCLE_REWARD_USD;
  const startedAtMs = farm?.startedAt ? new Date(farm.startedAt).getTime() : 0;
  const elapsedSeconds = isActive && startedAtMs > 0
    ? Math.min(cycleSeconds, Math.max(0, (now - startedAtMs) / 1000))
    : 0;
  const remainingSeconds = isActive ? Math.max(0, Math.ceil(cycleSeconds - elapsedSeconds)) : cycleSeconds;
  const amount = isActive ? Math.min(cycleRewardUSD, (elapsedSeconds / cycleSeconds) * cycleRewardUSD) : 0;
  const isComplete = isActive && remainingSeconds <= 0;

  const startMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/farming/start", {});
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not start Farming");
      return data;
    },
    onSuccess: () => {
      showNotification("USD farming started. Come back in 1 hour to claim $0.0015.", "success");
      queryClient.invalidateQueries({ queryKey: ["/api/farming/state"] });
    },
    onError: (error: any) => showNotification(error?.message || "Could not start Farming", "error"),
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/farming/claim", {});
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not claim Farming reward");
      return data;
    },
    onSuccess: async (data) => {
      const creditedBalance = Number(data.usdBalance);
      showNotification(`$${Number(data.amount || 0).toFixed(4)} USD claimed from Farming`, "success");
      if (Number.isFinite(creditedBalance)) {
        queryClient.setQueryData(["/api/auth/user"], (current: any) => current ? { ...current, usdBalance: creditedBalance } : current);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/farming/state"] }),
      ]);
    },
    onError: (error: any) => showNotification(error?.message || "Could not claim Farming reward", "error"),
  });

  const pending = startMutation.isPending || claimMutation.isPending;
  const canStart = !isLoading && !isActive && !pending;
  const canClaim = isComplete && !pending;
  const progress = isActive ? Math.min(100, Math.max(0, ((cycleSeconds - remainingSeconds) / cycleSeconds) * 100)) : 0;
  const actionLabel = isLoading ? "Loading" : claimMutation.isPending ? "Claiming" : startMutation.isPending ? "Starting" : isComplete ? "Claim" : isActive ? "Farming" : "Start";
  const actionEnabled = canStart || canClaim;

  return (
    <section style={{ maxWidth: 680, width: "100%", margin: "10px auto 20px" }} aria-label="USD farming">
      <div className="home-card-surface" style={{ borderRadius: 22, padding: "13px 14px 12px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div aria-hidden="true" style={{ width: 40, height: 40, flex: "0 0 40px", display: "grid", placeItems: "center", borderRadius: 12, background: "linear-gradient(145deg, #FFE45C, #F9D601)", color: "#EFEFEF", boxShadow: "0 5px 16px rgba(0,0,0,0.24)" }}>
              <DollarSign size={23} strokeWidth={3} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "#EFEFEF", fontSize: 18, lineHeight: 1.15, fontWeight: 500 }}>USD Farming</div>
              <div style={{ marginTop: 2, color: "rgba(255,255,255,0.68)", fontSize: 12, lineHeight: 1.3 }}>$0.0015 every 1 hour</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => isComplete ? claimMutation.mutate() : startMutation.mutate()}
            disabled={!actionEnabled}
            aria-label={isComplete ? "Claim USD farming reward" : isActive ? "USD farming in progress" : "Start USD farming"}
            className="active:scale-[0.98] transition-transform"
            style={{ minWidth: 82, height: 38, padding: "0 16px", display: "flex", flex: "0 0 auto", alignItems: "center", justifyContent: "center", gap: 7, border: 0, borderRadius: 999, background: actionEnabled ? "#3670FF" : "rgba(54, 112, 255,0.4)", color: "#EFEFEF", opacity: actionEnabled ? 1 : 0.75, cursor: actionEnabled ? "pointer" : "not-allowed", fontSize: 14, fontWeight: 800 }}
          >
            {pending && <Loader2 size={17} className="animate-spin" />}
            {actionLabel}
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10, fontVariantNumeric: "tabular-nums" }}>
          <span className="reward-amount-green" aria-live="off" style={{ fontSize: "clamp(27px, 8vw, 36px)", lineHeight: 1, fontWeight: 850, letterSpacing: "-0.04em" }}>${amount.toFixed(4)}</span>
          <span style={{ color: "#A3A3A3", fontSize: 14, fontWeight: 600 }}>of <span className="reward-amount-green">${cycleRewardUSD.toFixed(4)}</span></span>
        </div>

        <div
          role="progressbar"
          aria-label="USD farming cycle progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          style={{ height: 7, width: "100%", background: "rgba(255,255,255,0.16)", borderRadius: 99, overflow: "hidden", marginBottom: 7 }}
        >
          <div style={{ height: "100%", width: `${progress}%`, minWidth: isActive ? 8 : 0, background: "#F9D601", borderRadius: 99, transition: "width 0.5s linear" }} />
        </div>
        <div style={{ color: "rgba(255,255,255,0.68)", fontSize: 12, lineHeight: 1.3, fontVariantNumeric: "tabular-nums" }}>
          {isActive ? <><Clock size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{isComplete ? "Complete · Ready to claim" : `Full in ${formatCountdown(remainingSeconds)}`}</> : isLoading ? "Loading farming status…" : "Ready to start · 1-hour cycle"}
        </div>
      </div>
    </section>
  );
}
