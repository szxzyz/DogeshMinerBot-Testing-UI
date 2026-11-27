import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { showNotification } from "@/components/AppNotification";
import { Gift, Send, Share2 } from "lucide-react";

function DailyTaskCard({ type, color, title, subtitle, buttonLabel, isClaimed, isBusy = false, onAction }: any) {
  const Icon = type === "updates" ? Send : Share2;
  return <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: "#1E1E26", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: color, color: "#fff", boxShadow: `0 5px 12px ${color}38` }}>
        <Icon size={23} strokeWidth={2.2} aria-hidden="true" />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        <div style={{ color: "rgba(255,255,255,0.48)", fontSize: 11, lineHeight: 1.35, marginTop: 3 }}>{subtitle}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5, color: "#f4ce48", fontSize: 15, lineHeight: 1, fontWeight: 950 }}>
          <img src="/assets/gold.svg" alt="" aria-hidden="true" style={{ width: 18, height: 18, objectFit: "contain" }} />+200
        </div>
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); onAction(); }} disabled={isClaimed || isBusy} className="angular-cut-control" style={{ background: isClaimed ? "rgba(255,255,255,0.12)" : "#f4f3f8", color: isClaimed ? "rgba(255,255,255,0.48)" : "#18181d", border: "none", minWidth: 74, height: 36, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>{isClaimed ? "DONE" : isBusy ? "..." : buttonLabel}</button>
    </div>
  </article>;
}

function StarterTaskCard({ title, subtitle, buttonLabel, goldReward = 0, isCompleted, isClaimed, isBusy = false, onAction, onClaim }: any) {
  return <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: "#1E1E26", border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #3b82f6, #2563eb)", color: "#fff", boxShadow: "0 5px 12px rgba(37,99,235,0.24)" }}><Gift size={23} aria-hidden="true" /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        {subtitle && <div style={{ color: "rgba(255,255,255,0.48)", fontSize: 11, lineHeight: 1.35, marginTop: 3 }}>{subtitle}</div>}
        {goldReward > 0 && <div style={{ display: "flex", alignItems: "center", gap: 4, color: "#f4ce48", fontSize: 15, fontWeight: 950, lineHeight: 1, marginTop: 5 }}><img src="/assets/gold.svg" alt="" aria-hidden="true" style={{ width: 18, height: 18, objectFit: "contain" }} />+{goldReward.toLocaleString()}</div>}
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); isCompleted ? onClaim() : onAction(); }} disabled={isClaimed || isBusy} className="angular-cut-control" style={{ background: isClaimed || isBusy ? "rgba(255,255,255,0.12)" : "#f4f3f8", color: isClaimed || isBusy ? "rgba(255,255,255,0.48)" : "#18181d", border: "none", minWidth: 74, height: 36, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>{isClaimed ? "DONE" : isBusy ? "..." : isCompleted ? "CLAIM" : buttonLabel}</button>
    </div>
  </article>;
}

export default function DailyMissionTasks() {
  const queryClient = useQueryClient();
  const [sharing, setSharing] = useState(false);
  const { data: appConfig } = useQuery<any>({ queryKey: ["/api/config/app"], staleTime: 300000, retry: false });
  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false });
  const { data: missionStatus } = useQuery<any>({ queryKey: ["/api/missions/status"], retry: false });
  const claimMutation = useMutation({
    mutationFn: async ({ type, goalType }: { type: string; goalType?: string }) => {
      const endpoint = type === "ads_goal" ? "/api/missions/ads-goal/claim" : `/api/missions/${type.replace(/_/g, "-")}/claim`;
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goalType }), credentials: "include" });
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error(data.error || "Failed to claim"), { requiresChannelJoin: data.requiresChannelJoin, channelUrl: data.channelUrl });
      return data;
    },
    onSuccess: data => {
      const rewardUsd = Number(data?.rewardUSD ?? data?.usdReward ?? (data?.currency === "USD" ? data?.reward ?? data?.amount : NaN));
      const legacyReward = Number(data?.rewardGold ?? data?.rewardGems ?? 0);
      const reward = Number.isFinite(rewardUsd) ? rewardUsd : legacyReward > 0 ? legacyReward / 100_000 : undefined;
      showNotification(data?.message || "Task claimed", "success", reward && reward > 0 ? reward : undefined);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
    },
    onError: (error: any) => {
      if (error.requiresChannelJoin) {
        showNotification("Join our official channel, then tap Check in again.", "info");
        if (error.channelUrl) {
          const telegram = window.Telegram?.WebApp;
          if (telegram?.openTelegramLink) telegram.openTelegramLink(error.channelUrl);
          else window.open(error.channelUrl, "_blank", "noopener,noreferrer");
        }
        return;
      }
      showNotification(error.message, "error");
    },
  });
  const referralLink = user?.referralCode && appConfig?.botUsername ? `https://t.me/${String(appConfig.botUsername).replace(/^@/, "")}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}` : "";
  const openUpdates = () => {
    const url = appConfig?.updateUrl || appConfig?.channelUrl;
    if (!url) return showNotification("Update link is not configured yet", "info");
    if (window.Telegram?.WebApp) window.Telegram.WebApp.openTelegramLink(url);
    else window.open(url, "_blank");
    setTimeout(() => claimMutation.mutate({ type: "check_for_updates" }), 2000);
  };
  const shareFriends = async () => {
    if (sharing || claimMutation.isPending) return;
    setSharing(true);
    const finishClaim = () => claimMutation.mutate({ type: "share_referral" }, { onSettled: () => setSharing(false) });
    try {
      const response = await fetch("/api/share/prepare-message", { method: "POST", credentials: "include" });
      const data = await response.json();
      if (data.success && window.Telegram?.WebApp?.shareMessage) {
        window.Telegram.WebApp.shareMessage(data.messageId, (sent: boolean) => sent ? finishClaim() : setSharing(false));
      } else {
        const link = data.fallbackUrl || `https://t.me/share/url?url=${encodeURIComponent(data.referralLink)}`;
        if (window.Telegram?.WebApp) window.Telegram.WebApp.openTelegramLink(link);
        else window.open(link, "_blank");
        setTimeout(finishClaim, 3000);
      }
    } catch {
      setSharing(false);
      showNotification("Unable to prepare sharing", "error");
    }
  };

  return <div aria-label="Daily tasks" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "8px 0 4px" }}>
    <DailyTaskCard type="updates" color="#2388ed" title="Check for updates" subtitle="Open our channel: news and fresh promo codes are posted there" buttonLabel="Start" isClaimed={!!missionStatus?.checkForUpdates?.claimed} isBusy={claimMutation.isPending} onAction={openUpdates} />
    <DailyTaskCard type="share" color="#8050e8" title="Share with friends" subtitle="Send your invitation to a friend or a chat" buttonLabel="Start" isClaimed={!!missionStatus?.shareReferral?.claimed} isBusy={sharing || claimMutation.isPending} onAction={shareFriends} />
  </div>;
}

export function StarterTasksSection({ hideTitle = false }: { hideTitle?: boolean }) {
  const queryClient = useQueryClient();
  const { data } = useQuery<any>({ queryKey: ["/api/starter-tasks"], retry: false });
  const starterClaim = useMutation({ mutationFn: async (id: string) => { const response = await fetch(`/api/starter-tasks/${id}/claim`, { method: "POST", credentials: "include" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Failed to claim"); return data; }, onSuccess: data => { const rewardUsd = Number(data?.rewardUSD ?? data?.usdReward ?? (data?.currency === "USD" ? data?.reward ?? data?.amount : NaN)); const legacyReward = Number(data?.rewardGold ?? data?.rewardGems ?? 0); const reward = Number.isFinite(rewardUsd) ? rewardUsd : legacyReward > 0 ? legacyReward / 100_000 : undefined; showNotification(data?.message || "Task claimed", "success", reward && reward > 0 ? reward : undefined); queryClient.invalidateQueries({ queryKey: ["/api/starter-tasks"] }); queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }); }, onError: (error: Error) => showNotification(error.message, "error") });
  const tasks = data?.tasks || [];
  if (!tasks.length) return null;
  return <section style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
    {!hideTitle && <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, letterSpacing: "0.02em" }}>SPECIAL TASKS</div>}
    {tasks.map((task: any) => <StarterTaskCard key={task.id} title={task.title} subtitle={task.subtitle} buttonLabel="CLAIM" goldReward={Number(task.rewardAmount) || 0} isCompleted={!task.claimed} isClaimed={task.claimed} onAction={() => { if (task.link) window.Telegram?.WebApp?.openTelegramLink ? window.Telegram.WebApp.openTelegramLink(task.link) : window.open(task.link, "_blank"); }} onClaim={() => starterClaim.mutate(task.id)} />)}
  </section>;
}
