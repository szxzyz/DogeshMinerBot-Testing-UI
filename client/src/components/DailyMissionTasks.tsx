import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { showNotification } from "@/components/AppNotification";
import { Gift } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";
import ProfileMissionPopup from "@/components/ProfileMissionPopup";
import { BioLinkIcon, InviteFriendsIcon, ShareFriendsIcon, UpdatesIcon } from "@/components/TaskRewardIcons";

function DailyTaskCard({ type, title, buttonLabel, reward, isClaimed, isCompleted = true, isBusy = false, onAction, grouped = false }: any) {
  const Icon = type === "updates" ? UpdatesIcon : type === "share" ? ShareFriendsIcon : type === "referral_bio" ? BioLinkIcon : InviteFriendsIcon;
  const label = isClaimed ? "DONE" : isBusy ? "..." : type === "invite" && isCompleted ? "CLAIM" : buttonLabel;
  return <article className="angular-page-card daily-quest-card" style={{ width: "100%", boxSizing: "border-box", padding: grouped ? "10px 0" : "11px 12px", background: grouped ? "transparent" : "#15131F", border: "none", borderBottom: grouped ? "1px solid rgba(255,255,255,0.10)" : "none", borderRadius: grouped ? 0 : 18, boxShadow: "none" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0 }}>
        <Icon size={42} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        <div className="card-reward-amount" style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5, color: "#FFC928" }}>${formatUserReward(reward)}</div>
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); onAction(); }} disabled={isClaimed || isBusy || (type === "invite" && isCompleted === false && buttonLabel === "CLAIM")} className="angular-cut-control" style={{ background: isClaimed || isBusy ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #4936D5, #5B48E8)", color: isClaimed || isBusy ? "rgba(255,255,255,0.48)" : "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>{label}</button>
    </div>
  </article>;
}

function StarterTaskCard({ title, subtitle, buttonLabel, usdReward = 0, isCompleted, isClaimed, isBusy = false, onAction, onClaim, grouped = false }: any) {
  return <article className="angular-page-card daily-quest-card" style={{ width: "100%", boxSizing: "border-box", padding: grouped ? "10px 0" : "11px 12px", background: grouped ? "transparent" : "#15131F", border: "none", borderBottom: grouped ? "1px solid rgba(255,255,255,0.10)" : "none", borderRadius: grouped ? 0 : 18, boxShadow: "none" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #4936D5, #5B48E8)", color: "#fff", boxShadow: "0 5px 12px rgba(37,99,235,0.24)" }}><Gift size={23} aria-hidden="true" /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        {subtitle && <div style={{ color: "rgba(255,255,255,0.48)", fontSize: 11, lineHeight: 1.35, marginTop: 3 }}>{subtitle}</div>}
        {usdReward > 0 && <div className="card-reward-amount" style={{ display: "flex", alignItems: "center", gap: 4, color: "#FFC928", marginTop: 5 }}>${formatUserReward(usdReward)}</div>}
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); isCompleted ? onClaim() : onAction(); }} disabled={isClaimed || isBusy} className="angular-cut-control" style={{ background: isClaimed || isBusy ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #4936D5, #5B48E8)", color: isClaimed || isBusy ? "rgba(255,255,255,0.48)" : "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>{isClaimed ? "DONE" : isBusy ? "..." : isCompleted ? "CLAIM" : buttonLabel}</button>
    </div>
  </article>;
}

export default function DailyMissionTasks({ grouped = false }: { grouped?: boolean }) {
  const queryClient = useQueryClient();
  const [busyTaskTypes, setBusyTaskTypes] = useState<Set<string>>(() => new Set());
  const [updatesOpened, setUpdatesOpened] = useState(false);
  const [referralBioOpen, setReferralBioOpen] = useState(false);
  const [referralBioMissing, setReferralBioMissing] = useState(false);
  const [referralLinkForBio, setReferralLinkForBio] = useState("");
  const setTaskBusy = (type: string, busy: boolean) => setBusyTaskTypes(previous => {
    const next = new Set(previous);
    if (busy) next.add(type);
    else next.delete(type);
    return next;
  });
  const { data: missionStatus } = useQuery<any>({ queryKey: ["/api/missions/status"], retry: false, refetchInterval: 30000 });
  const { data: appConfig } = useQuery<any>({ queryKey: ["/api/config/app"], retry: false, staleTime: 300000 });
  const claimMutation = useMutation({
    mutationFn: async ({ type, goalType }: { type: string; goalType?: string }) => {
      const response = await fetch(`/api/missions/${type.replace(/_/g, "-")}/claim`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goalType }), credentials: "include" });
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error(data.error || "Failed to claim"), { requiresChannelJoin: data.requiresChannelJoin, channelUrl: data.channelUrl, requiresReferralBio: data.requiresReferralBio, referralLink: data.referralLink });
      return data;
    },
    onSuccess: (data, variables) => {
      const reward = Number(data?.rewardUSD ?? data?.usdReward ?? data?.reward ?? data?.amount);
      showNotification(data?.message || "Task claimed", "success", reward > 0 ? reward : undefined);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
      if (variables.type === "referral_bio") setReferralBioOpen(false);
    },
    onMutate: ({ type }) => setTaskBusy(type, true),
    onSettled: (_data, _error, variables) => setTaskBusy(variables.type, false),
    onError: (error: any) => {
      if (error.requiresReferralBio) {
        setReferralLinkForBio(error.referralLink || "");
        setReferralBioMissing(true);
        setReferralBioOpen(true);
        return;
      }
      if (error.requiresChannelJoin) {
        showNotification("Join the update channel, then tap Verify again.", "info");
        setUpdatesOpened(true);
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
    if (!updatesOpened) {
      setUpdatesOpened(true);
      const channelUrl = appConfig?.updateMissionChannelUrl || "https://t.me/SwagBux_channel";
      const telegram = window.Telegram?.WebApp;
      if (telegram?.openTelegramLink) telegram.openTelegramLink(channelUrl);
      else window.open(channelUrl, "_blank", "noopener,noreferrer");
      return;
    }
    claimMutation.mutate({ type: "check_for_updates" });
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
        let callbackReceived = false;
        let claimStarted = false;
        const claimOnce = () => { if (claimStarted) return; claimStarted = true; finishClaim(); };
        const fallbackTimer = window.setTimeout(() => {
          if (callbackReceived) return;
          if (claimType === "share_referral") claimOnce();
          else finishInvite();
        }, 15000);
        window.Telegram.WebApp.shareMessage(data.messageId, (sent: boolean) => {
          callbackReceived = true;
          window.clearTimeout(fallbackTimer);
          if (claimType === "invite_friend") finishInvite();
          else if (sent) claimOnce();
          else { setTaskBusy(claimType, false); showNotification("Share cancelled. Send the invite to claim this reward.", "info"); }
        });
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
  const checkReferralBio = () => {
    setReferralBioMissing(false);
    claimMutation.mutate({ type: "referral_bio" });
  };

  return <>
    <div aria-label="Daily quests" style={{ display: "flex", flexDirection: "column", gap: grouped ? 0 : 12, padding: grouped ? 0 : "0 0 4px" }}>
      <DailyTaskCard grouped={grouped} type="share" title="Share with friends" buttonLabel="Share" reward={0.001} isClaimed={!!missionStatus?.shareReferral?.claimed} isBusy={busyTaskTypes.has("share_referral")} onAction={() => void shareFriends("share_referral")} />
      <DailyTaskCard grouped={grouped} type="updates" title="Check for updates" buttonLabel={updatesOpened ? "VERIFY" : "START"} reward={0.001} isClaimed={!!missionStatus?.checkForUpdates?.claimed} isBusy={busyTaskTypes.has("check_for_updates")} onAction={openUpdates} />
      <DailyTaskCard grouped={grouped} type="referral_bio" title="Your link in bio" buttonLabel="Check" reward={0.001} isClaimed={!!missionStatus?.referralBio?.claimed} isBusy={busyTaskTypes.has("referral_bio")} onAction={checkReferralBio} />
    </div>
    <ProfileMissionPopup mode="referral_bio" open={referralBioOpen} checking={busyTaskTypes.has("referral_bio")} missing={referralBioMissing} referralLink={referralLinkForBio} onClose={() => setReferralBioOpen(false)} onCheck={checkReferralBio} />
  </>;
}

export function StarterTasksSection({ hideTitle = false, grouped = false }: { hideTitle?: boolean; grouped?: boolean }) {
  const queryClient = useQueryClient();
  const { data } = useQuery<any>({ queryKey: ["/api/starter-tasks"], retry: false });
  const starterClaim = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/starter-tasks/${id}/claim`, { method: "POST", credentials: "include" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to claim");
      return data;
    },
    onSuccess: data => {
      const rewardUsd = Number(data?.rewardUSD ?? data?.usdReward ?? (data?.currency === "USD" ? data?.reward ?? data?.amount : NaN));
      const legacyReward = Number(data?.rewardGold ?? data?.rewardGems ?? 0);
      const reward = Number.isFinite(rewardUsd) ? rewardUsd : legacyReward > 0 ? legacyReward / 100_000 : undefined;
      showNotification(data?.message || "Task claimed", "success", reward && reward > 0 ? reward : undefined);
      queryClient.invalidateQueries({ queryKey: ["/api/starter-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    },
    onError: (error: Error) => showNotification(error.message, "error"),
  });
  const tasks = data?.tasks || [];
  if (!tasks.length) return null;
  return <section style={{ width: "100%", display: "flex", flexDirection: "column", gap: grouped ? 0 : 10 }}>
    {!hideTitle && <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, letterSpacing: "0.02em" }}>SPECIAL TASKS</div>}
    {tasks.map((task: any) => {
      const configuredReward = Number(task.rewardAmount) || 0;
      const usdReward = configuredReward > 1 ? configuredReward / 100_000 : configuredReward;
      return <StarterTaskCard
        key={task.id}
        title={task.title}
        subtitle={task.subtitle}
        buttonLabel="CLAIM"
        usdReward={usdReward}
        isCompleted={!task.claimed}
        isClaimed={task.claimed}
        grouped={grouped}
        onAction={() => {
          if (task.link) window.Telegram?.WebApp?.openTelegramLink ? window.Telegram.WebApp.openTelegramLink(task.link) : window.open(task.link, "_blank");
        }}
        onClaim={() => starterClaim.mutate(task.id)}
      />;
    })}
  </section>;
}
