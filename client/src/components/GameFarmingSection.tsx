import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, DollarSign, Loader2 } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import { apiRequest } from "@/lib/queryClient";

const CYCLE_SECONDS = 8 * 60 * 60;
const CYCLE_REWARD_USD = 0.01;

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
  const [amount, setAmount] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(CYCLE_SECONDS);

  useEffect(() => {
    setAmount(Number(farm?.minedUSD ?? 0));
    setRemainingSeconds(Number(farm?.remainingSeconds ?? CYCLE_SECONDS));
  }, [farm]);

  const isActive = Boolean(farm?.isActive);
  const isComplete = isActive && remainingSeconds <= 0;

  useEffect(() => {
    if (!isActive) return;
    const countdownTimer = window.setInterval(() => {
      setRemainingSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    const amountTimer = window.setInterval(() => {
      setAmount((current) => Math.min(CYCLE_REWARD_USD, current + CYCLE_REWARD_USD / CYCLE_SECONDS / 10));
    }, 100);
    return () => {
      window.clearInterval(countdownTimer);
      window.clearInterval(amountTimer);
    };
  }, [isActive]);

  const startMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/farming/start", {});
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not start Farming");
      return data;
    },
    onSuccess: () => {
      showNotification("USD farming started. Come back in 8 hours to claim $0.01.", "success");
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
    onSuccess: (data) => {
      showNotification(`$${Number(data.amount || 0).toFixed(2)} USD claimed from Farming`, "success");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/farming/state"] });
    },
    onError: (error: any) => showNotification(error?.message || "Could not claim Farming reward", "error"),
  });

  const pending = startMutation.isPending || claimMutation.isPending;
  const canStart = !isLoading && !isActive && !pending;
  const canClaim = isComplete && !pending;
  const progress = isActive ? Math.min(100, Math.max(0, ((CYCLE_SECONDS - remainingSeconds) / CYCLE_SECONDS) * 100)) : 0;
  const actionLabel = isLoading ? "Loading" : claimMutation.isPending ? "Claiming" : startMutation.isPending ? "Starting" : isComplete ? "Claim" : isActive ? "Farming" : "Start";
  const actionEnabled = canStart || canClaim;

  return (
    <section style={{ maxWidth: 680, width: "100%", margin: "10px auto 20px" }} aria-label="USD farming">
      <div className="home-card-surface" style={{ borderRadius: 22, padding: "13px 14px 12px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div aria-hidden="true" style={{ width: 40, height: 40, flex: "0 0 40px", display: "grid", placeItems: "center", borderRadius: 12, background: "linear-gradient(145deg, #ffd84a, #f2a900)", color: "#fff", boxShadow: "0 5px 16px rgba(0,0,0,0.24)" }}>
              <DollarSign size={23} strokeWidth={3} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "#f7f7f7", fontSize: 18, lineHeight: 1.15, fontWeight: 500 }}>USD Farming</div>
              <div style={{ marginTop: 2, color: "rgba(255,255,255,0.68)", fontSize: 12, lineHeight: 1.3 }}>$0.01 every 8 hours</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => isComplete ? claimMutation.mutate() : startMutation.mutate()}
            disabled={!actionEnabled}
            aria-label={isComplete ? "Claim USD farming reward" : isActive ? "USD farming in progress" : "Start USD farming"}
            className="active:scale-[0.98] transition-transform"
            style={{ minWidth: 82, height: 38, padding: "0 16px", display: "flex", flex: "0 0 auto", alignItems: "center", justifyContent: "center", gap: 7, border: 0, borderRadius: 999, background: actionEnabled ? "#087ff5" : "rgba(8,127,245,0.4)", color: "#fff", opacity: actionEnabled ? 1 : 0.75, cursor: actionEnabled ? "pointer" : "not-allowed", fontSize: 14, fontWeight: 800 }}
          >
            {pending && <Loader2 size={17} className="animate-spin" />}
            {actionLabel}
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10, fontVariantNumeric: "tabular-nums" }}>
          <span aria-live="off" style={{ color: "#fff", fontSize: "clamp(27px, 8vw, 36px)", lineHeight: 1, fontWeight: 850, letterSpacing: "-0.04em" }}>${amount.toFixed(8)}</span>
          <span style={{ color: "#9b9ba0", fontSize: 14, fontWeight: 600 }}>of $0.01</span>
        </div>

        <div
          role="progressbar"
          aria-label="USD farming cycle progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          style={{ height: 7, width: "100%", background: "rgba(255,255,255,0.16)", borderRadius: 99, overflow: "hidden", marginBottom: 7 }}
        >
          <div style={{ height: "100%", width: `${progress}%`, minWidth: isActive ? 8 : 0, background: "#ffc52e", borderRadius: 99, transition: "width 0.5s linear" }} />
        </div>
        <div style={{ color: "rgba(255,255,255,0.68)", fontSize: 12, lineHeight: 1.3, fontVariantNumeric: "tabular-nums" }}>
          {isActive ? <><Clock size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{isComplete ? "Complete · Ready to claim" : `Full in ${formatCountdown(remainingSeconds)}`}</> : isLoading ? "Loading farming status…" : "Ready to start · 8-hour cycle"}
        </div>
      </div>
    </section>
  );
}
