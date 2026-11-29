import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { showNotification } from "@/components/AppNotification";
import { Gift, Send, Share2, Users } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";
import { CLOVER_ACTION_BACKGROUND, CLOVER_CARD_BACKGROUND, CLOVER_ICON_BACKGROUND } from "@/lib/cardTheme";

function DailyTaskCard({ type, title, buttonLabel, reward, isClaimed, isCompleted = true, isBusy = false, onAction }: any) {
  const Icon = type === "updates" ? Send : type === "share" ? Share2 : Users;
  const label = isClaimed ? "DONE" : isBusy ? "..." : type === "invite" && isCompleted ? "CLAIM" : buttonLabel;
  return <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: CLOVER_CARD_BACKGROUND, border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(79,70,229,0.14)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: CLOVER_ICON_BACKGROUND, color: "#fff", boxShadow: "0 5px 12px rgba(99,102,241,0.28)" }}>
        <Icon size={23} strokeWidth={2.2} aria-hidden="true" />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        <div className="card-reward-amount" style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5, color: "#f4ce48" }}>${formatUserReward(reward)}</div>
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); onAction(); }} disabled={isClaimed || isBusy || (type === "invite" && isCompleted === false && buttonLabel === "CLAIM")} className="angular-cut-control" style={{ background: isClaimed || isBusy ? "rgba(255,255,255,0.12)" : CLOVER_ACTION_BACKGROUND, color: isClaimed || isBusy ? "rgba(255,255,255,0.48)" : "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap", boxShadow: isClaimed || isBusy ? "none" : "0 5px 14px rgba(99,102,241,0.24)" }}>{label}</button>
    </div>
  </article>;
}
function StarterTaskCard({ title, subtitle, buttonLabel, usdReward = 0, isCompleted, isClaimed, isBusy = false, onAction, onClaim }: any) {
  return <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: CLOVER_CARD_BACKGROUND, border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(79,70,229,0.14)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: CLOVER_ICON_BACKGROUND, color: "#fff", boxShadow: "0 5px 12px rgba(99,102,241,0.28)" }}><Gift size={23} aria-hidden="true" /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        {subtitle && <div style={{ color: "rgba(255,255,255,0.48)", fontSize: 11, lineHeight: 1.35, marginTop: 3 }}>{subtitle}</div>}
        {usdReward > 0 && <div className="card-reward-amount" style={{ display: "flex", alignItems: "center", gap: 4, color: "#f4ce48", marginTop: 5 }}>${formatUserReward(usdReward)}</div>}
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); isCompleted ? onClaim() : onAction(); }} disabled={isClaimed || isBusy} className="angular-cut-control" style={{ background: isClaimed || isBusy ? "rgba(255,255,255,0.12)" : CLOVER_ACTION_BACKGROUND, color: isClaimed || isBusy ? "rgba(255,255,255,0.48)" : "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap", boxShadow: isClaimed || isBusy ? "none" : "0 5px 14px rgba(99,102,241,0.24)" }}>{isClaimed ? "DONE" : isBusy ? "..." : isCompleted ? "CLAIM" : buttonLabel}</button>
    </div>
  </article>;
}
export default function DailyMissionTasks() {
  const queryClient = useQueryClient();
  const [busyTaskTypes, setBusyTaskTypes] = useState<Set<string>>(() => new Set());
  const [updatesOpened, setUpdatesOpened] = useState(false);
  const setTaskBusy = (type: string, busy: boolean) => setBusyTaskTypes(previous => {
    const next = new Set(previous);
    if (busy) next.add(type);
    else next.delete(type);
    return next;
  });
  const { data: appConfig } = useQuery<any>({ queryKey: ["/api/config/app"], staleTime: 300000, retry: false });
  const { data: missionStatus } = useQuery<any>({ queryKey: ["/api/missions/status"], retry: false, refetchInterval: 30000 });
  const claimMutation = useMutation({
    mutationFn: async ({ type, goalType }: { type: string; goalType?: string }) => {
      const response = await fetch(`/api/missions/${type.replace(/_/g, "-")}/claim`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goalType }), credentials: "include" });
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error(data.error || "Failed to claim"), { requiresChannelJoin: data.requiresChannelJoin, channelUrl: data.channelUrl });
      return data;
    },
    onSuccess: data => {
      const reward = Number(data?.rewardUSD ?? data?.usdReward ?? data?.reward ?? data?.amount);
      showNotification(data?.message || "Task claimed", "success", reward > 0 ? reward : undefined);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
    },
    onMutate: ({ type }) => setTaskBusy(type, true),
    onSettled: (_data, _error, variables) => setTaskBusy(variables.type, false),
    onError: (error: any) => {
      if (error.requiresChannelJoin) {
        showNotification("Join the update channel, then tap Verify again.", "info");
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
  const openUpdates = () => {
    if (updatesOpened) {
      claimMutation.mutate({ type: "check_for_updates" });
      return;
    }
    const url = appConfig?.updateUrl || appConfig?.channelUrl;
    if (!url) return showNotification("Update link is not configured yet", "info");
    try {
      const telegram = window.Telegram?.WebApp;
      if (telegram?.openTelegramLink) telegram.openTelegramLink(url);
      else if (!window.open(url, "_blank")) window.location.assign(url);
      setUpdatesOpened(true);
    } catch {
      window.location.assign(url);
      setUpdatesOpened(true);
    }
  };
  const shareFriends = async (claimType: "share_referral" | "invite_friend") => {
    if (busyTaskTypes.has(claimType)) return;
    setTaskBusy(claimType, true);
    try {
      const response = await fetch("/api/share/prepare-message", { method: "POST", credentials: "include" });
      const data = await response.json();
      const finishClaim = () => claimMutation.mutate({ type: claimType });
      const finishInvite = () => setTaskBusy(claimType, false);
      if (data.success && window.Telegram?.WebApp?.shareMessage) {
        window.Telegram.WebApp.shareMessage(data.messageId, (sent: boolean) => sent ? (claimType === "invite_friend" ? finishInvite() : finishClaim()) : setTaskBusy(claimType, false));
      } else {
        const link = data.fallbackUrl || `https://t.me/share/url?url=${encodeURIComponent(data.referralLink || "")}`;
        if (window.Telegram?.WebApp) window.Telegram.WebApp.openTelegramLink(link);
        else window.open(link, "_blank");
        if (claimType === "share_referral") setTimeout(finishClaim, 3000);
        else setTaskBusy(claimType, false);
      }
    } catch {
      setTaskBusy(claimType, false);
      showNotification("Unable to prepare sharing", "error");
    }
  };
  const invite = () => {
    if (missionStatus?.inviteFriend?.completed) claimMutation.mutate({ type: "invite_friend" });
    else void shareFriends("invite_friend");
  };
  return <div aria-label="Daily quests" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 0 4px" }}>
    <DailyTaskCard type="invite" title="Invite 1 friend" buttonLabel={missionStatus?.inviteFriend?.completed ? "CLAIM" : "INVITE"} reward={0.02} isCompleted={!!missionStatus?.inviteFriend?.completed} isClaimed={!!missionStatus?.inviteFriend?.claimed} isBusy={busyTaskTypes.has("invite_friend")} onAction={invite} />
    <DailyTaskCard type="share" color="#8050e8" title="Share with friends" buttonLabel="Share" reward={0.001} isClaimed={!!missionStatus?.shareReferral?.claimed} isBusy={busyTaskTypes.has("share_referral")} onAction={() => void shareFriends("share_referral")} />
    <DailyTaskCard type="updates" color="#2388ed" title="Check for updates" buttonLabel={updatesOpened ? "VERIFY" : "START"} reward={0.001} isClaimed={!!missionStatus?.checkForUpdates?.claimed} isBusy={busyTaskTypes.has("check_for_updates")} onAction={openUpdates} />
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
    {tasks.map((task: any) => { const configuredReward = Number(task.rewardAmount) || 0; const usdReward = configuredReward > 1 ? configuredReward / 100_000 : configuredReward; return <StarterTaskCard key={task.id} title={task.title} subtitle={task.subtitle} buttonLabel="CLAIM" usdReward={usdReward} isCompleted={!task.claimed} isClaimed={task.claimed} onAction={() => { if (task.link) window.Telegram?.WebApp?.openTelegramLink ? window.Telegram.WebApp.openTelegramLink(task.link) : window.open(task.link, "_blank"); }} onClaim={() => starterClaim.mutate(task.id)} />; })}
  </section>;
}
