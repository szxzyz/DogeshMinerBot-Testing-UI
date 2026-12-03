import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, DollarSign, Loader2 } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import { apiRequest } from "@/lib/queryClient";

const CYCLE_SECONDS = 8 * 60 * 60;
const CYCLE_REWARD_USD = 0.001;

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
    const timer = window.setInterval(() => {
      setRemainingSeconds((seconds) => Math.max(0, seconds - 1));
      setAmount((current) => Math.min(CYCLE_REWARD_USD, current + CYCLE_REWARD_USD / CYCLE_SECONDS));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActive]);

  const startMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/farming/start", {});
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not start Farming");
      return data;
    },
    onSuccess: () => {
      showNotification("USD farming started. Come back in 8 hours to claim $0.001.", "success");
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
      showNotification(`$${Number(data.amount || 0).toFixed(3)} USD claimed from Farming`, "success");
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
    <section style={{ maxWidth: 680, width: "100%", margin: "18px auto 0" }} aria-labelledby="farming-title">
      <h2 id="farming-title" style={{ margin: "0 0 10px", color: "#fff", fontSize: 16, lineHeight: 1.2, fontWeight: 900 }}>Farming</h2>
      <div style={{ background: "#141414", borderRadius: 28, padding: "22px 20px 20px", boxShadow: "0 8px 24px rgba(0,0,0,0.24)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
            <div aria-hidden="true" style={{ width: 56, height: 56, flex: "0 0 56px", display: "grid", placeItems: "center", borderRadius: 16, background: "linear-gradient(145deg, #ffd84a, #f2a900)", color: "#fff", boxShadow: "0 5px 16px rgba(0,0,0,0.24)" }}>
              <DollarSign size={30} strokeWidth={3} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "#f7f7f7", fontSize: 23, lineHeight: 1.15, fontWeight: 500 }}>USD Farming</div>
              <div style={{ marginTop: 4, color: "#98989d", fontSize: 14, lineHeight: 1.3 }}>$0.001 every 8 hours</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => isComplete ? claimMutation.mutate() : startMutation.mutate()}
            disabled={!actionEnabled}
            aria-label={isComplete ? "Claim USD farming reward" : isActive ? "USD farming in progress" : "Start USD farming"}
            className="active:scale-[0.98] transition-transform"
            style={{ minWidth: 102, height: 48, padding: "0 20px", display: "flex", flex: "0 0 auto", alignItems: "center", justifyContent: "center", gap: 7, border: 0, borderRadius: 999, background: actionEnabled ? "#087ff5" : "rgba(8,127,245,0.4)", color: "#fff", opacity: actionEnabled ? 1 : 0.75, cursor: actionEnabled ? "pointer" : "not-allowed", fontSize: 17, fontWeight: 800 }}
          >
            {pending && <Loader2 size={17} className="animate-spin" />}
            {actionLabel}
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 17, fontVariantNumeric: "tabular-nums" }}>
          <span aria-live="off" style={{ color: "#fff", fontSize: "clamp(32px, 10vw, 48px)", lineHeight: 1, fontWeight: 850, letterSpacing: "-0.04em" }}>${amount.toFixed(6)}</span>
          <span style={{ color: "#9b9ba0", fontSize: 17, fontWeight: 600 }}>of $0.001</span>
        </div>

        <div
          role="progressbar"
          aria-label="USD farming cycle progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          style={{ height: 10, width: "100%", background: "#343438", borderRadius: 99, overflow: "hidden", marginBottom: 10 }}
        >
          <div style={{ height: "100%", width: `${progress}%`, minWidth: isActive ? 8 : 0, background: "#ffc52e", borderRadius: 99, transition: "width 0.5s linear" }} />
        </div>
        <div style={{ color: "#9b9ba0", fontSize: 15, lineHeight: 1.35, fontVariantNumeric: "tabular-nums" }}>
          {isActive ? <><Clock size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{isComplete ? "Complete · Ready to claim" : `Full in ${formatCountdown(remainingSeconds)}`}</> : isLoading ? "Loading farming status…" : "Ready to start · 8-hour cycle"}
        </div>
      </div>
    </section>
  );
}
