import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { showNotification } from "@/components/AppNotification";
import { Copy, Gift, Send, Share2, Users, X } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";

function DailyTaskCard({ type, title, buttonLabel, reward, isClaimed, isCompleted = true, isBusy = false, onAction }: any) {
  const Icon = type === "updates" ? Send : type === "share" ? Share2 : Users;
  const label = isClaimed ? "DONE" : isBusy ? "..." : type === "invite" && isCompleted ? "CLAIM" : buttonLabel;
  return <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: "#1E1E26", border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #4285f4, #5b4be7)", color: "#fff", boxShadow: "0 4px 12px rgba(66,133,244,0.22)" }}>
        {type === "name_tag" ? <span aria-hidden="true" style={{ fontSize: 23, lineHeight: 1 }}>🏷️</span> : <Icon size={23} strokeWidth={2.2} aria-hidden="true" />}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        <div className="card-reward-amount" style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5, color: "#f4ce48" }}>${formatUserReward(reward)}</div>
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); onAction(); }} disabled={isClaimed || isBusy || (type === "invite" && isCompleted === false && buttonLabel === "CLAIM")} className="angular-cut-control" style={{ background: isClaimed || isBusy ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #168cff, #2878df)", color: isClaimed || isBusy ? "rgba(255,255,255,0.48)" : "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>{label}</button>
    </div>
  </article>;
}
function NameTagPopup({ open, checking, missingTag, onClose, onCheck }: { open: boolean; checking: boolean; missingTag: boolean; onClose: () => void; onCheck: () => void }) {
  const copyTag = async () => {
    try {
      await navigator.clipboard.writeText("@SwagBuxBot");
      showNotification("Copied @SwagBuxBot", "success");
    } catch {
      showNotification("Could not copy. Please enter @SwagBuxBot manually.", "error");
    }
  };
  if (!open) return null;
  return <div role="dialog" aria-modal="true" aria-labelledby="name-tag-title" className="fixed inset-0 z-[950] flex items-end justify-center">
    <button type="button" aria-label="Close name tag instructions" onClick={onClose} className="absolute inset-0 border-0 bg-black/65" />
    <section className="relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#242427] px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 text-white shadow-[0_-12px_40px_rgba(0,0,0,.48)]">
      <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20" />
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border-0 bg-white/10 text-white/75"><X size={19} /></button>
      <h2 id="name-tag-title" className="m-0 pr-12 text-[22px] font-black tracking-tight">Name tag</h2>
      <p className="mb-3 mt-2 text-[13px] leading-[1.4] text-white/65">Put <strong className="text-white">@SwagBuxBot</strong> in your Telegram first or last name to earn <strong className="text-white">$0.0010</strong> each day.</p>
      {missingTag && <p role="alert" className="mb-3 mt-0 text-[13px] leading-[1.4] text-[#ff625f]">@SwagBuxBot isn’t in your name yet. Add it in Telegram → Settings → Edit name, reopen the app, then tap Check.</p>}
      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-white/[0.06] px-3 py-2.5">
        <span className="text-[17px] font-bold">@SwagBuxBot</span>
        <button type="button" onClick={() => void copyTag()} className="flex h-9 items-center gap-1.5 rounded-full border-0 bg-[#168cff] px-3 text-[12px] font-extrabold text-white"><Copy size={14} />Copy</button>
      </div>
      <div className="mb-3 rounded-2xl bg-white/[0.045] px-3">
        {["Copy the text above", "Add it to your first or last name: Telegram → Settings → Edit name", "Reopen the app and tap Check"].map((step, index) => <div key={step} className="flex items-center gap-3 py-2.5" style={{ borderBottom: index < 2 ? "1px solid rgba(255,255,255,0.1)" : "none" }}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-500/20 text-[14px] font-black text-blue-400">{index + 1}</span>
          <span className="text-[13px] leading-[1.35] text-white/85">{step}</span>
        </div>)}
      </div>
      <button type="button" onClick={onCheck} disabled={checking} className="flex min-h-[48px] w-full items-center justify-center rounded-full border-0 bg-[#168cff] text-[15px] font-black text-white disabled:bg-white/15 disabled:text-white/45">{checking ? "Checking…" : "Check"}</button>
    </section>
  </div>;
}
function StarterTaskCard({ title, subtitle, buttonLabel, usdReward = 0, isCompleted, isClaimed, isBusy = false, onAction, onClaim }: any) {
  return <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: "#1E1E26", border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #3b82f6, #2563eb)", color: "#fff", boxShadow: "0 5px 12px rgba(37,99,235,0.24)" }}><Gift size={23} aria-hidden="true" /></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        {subtitle && <div style={{ color: "rgba(255,255,255,0.48)", fontSize: 11, lineHeight: 1.35, marginTop: 3 }}>{subtitle}</div>}
        {usdReward > 0 && <div className="card-reward-amount" style={{ display: "flex", alignItems: "center", gap: 4, color: "#f4ce48", marginTop: 5 }}>${formatUserReward(usdReward)}</div>}
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); isCompleted ? onClaim() : onAction(); }} disabled={isClaimed || isBusy} className="angular-cut-control" style={{ background: isClaimed || isBusy ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #168cff, #2878df)", color: isClaimed || isBusy ? "rgba(255,255,255,0.48)" : "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>{isClaimed ? "DONE" : isBusy ? "..." : isCompleted ? "CLAIM" : buttonLabel}</button>
    </div>
  </article>;
}
export default function DailyMissionTasks() {
  const queryClient = useQueryClient();
  const [busyTaskTypes, setBusyTaskTypes] = useState<Set<string>>(() => new Set());
  const [updatesOpened, setUpdatesOpened] = useState(false);
  const [nameTagOpen, setNameTagOpen] = useState(false);
  const [nameTagMissing, setNameTagMissing] = useState(false);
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
      if (!response.ok) throw Object.assign(new Error(data.error || "Failed to claim"), { requiresChannelJoin: data.requiresChannelJoin, channelUrl: data.channelUrl, requiresNameTag: data.requiresNameTag });
      return data;
    },
    onSuccess: (data, variables) => {
      const reward = Number(data?.rewardUSD ?? data?.usdReward ?? data?.reward ?? data?.amount);
      showNotification(data?.message || "Task claimed", "success", reward > 0 ? reward : undefined);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
      if (variables.type === "name_tag") setNameTagOpen(false);
    },
    onMutate: ({ type }) => setTaskBusy(type, true),
    onSettled: (_data, _error, variables) => setTaskBusy(variables.type, false),
    onError: (error: any) => {
      if (error.requiresNameTag) {
        setNameTagMissing(true);
        setNameTagOpen(true);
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
  const checkNameTag = () => {
    setNameTagMissing(false);
    claimMutation.mutate({ type: "name_tag" });
  };
  return <>
  <div aria-label="Daily quests" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 0 4px" }}>
    <DailyTaskCard type="share" title="Share with friends" buttonLabel="Share" reward={0.001} isClaimed={!!missionStatus?.shareReferral?.claimed} isBusy={busyTaskTypes.has("share_referral")} onAction={() => void shareFriends("share_referral")} />
    <DailyTaskCard type="updates" title="Check for updates" buttonLabel={updatesOpened ? "VERIFY" : "START"} reward={0.001} isClaimed={!!missionStatus?.checkForUpdates?.claimed} isBusy={busyTaskTypes.has("check_for_updates")} onAction={openUpdates} />
    <DailyTaskCard type="name_tag" title="Name tag @SwagBuxBot" buttonLabel="Check" reward={0.001} isClaimed={!!missionStatus?.nameTag?.claimed} isBusy={busyTaskTypes.has("name_tag")} onAction={checkNameTag} />
  </div>
  <NameTagPopup open={nameTagOpen} checking={busyTaskTypes.has("name_tag")} missingTag={nameTagMissing} onClose={() => setNameTagOpen(false)} onCheck={checkNameTag} />
  </>;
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
