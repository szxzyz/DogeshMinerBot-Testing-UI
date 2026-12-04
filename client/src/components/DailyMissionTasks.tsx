import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { showNotification } from "@/components/AppNotification";
import { Copy, Gift, Link2, Send, Share2, Tag, Users, X } from "lucide-react";
import { formatUserReward } from "@/lib/rewardFormat";

function DailyTaskCard({ type, title, buttonLabel, reward, isClaimed, isCompleted = true, isBusy = false, onAction }: any) {
  const Icon = type === "updates" ? Send : type === "share" ? Share2 : type === "name_tag" ? Tag : type === "referral_bio" ? Link2 : Users;
  const label = isClaimed ? "DONE" : isBusy ? "..." : type === "invite" && isCompleted ? "CLAIM" : buttonLabel;
  return <article className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", background: "#1E1E26", border: "none", borderRadius: 18, boxShadow: "0 5px 14px rgba(0,0,0,0.16)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div className="angular-cut-control" style={{ width: 44, height: 44, display: "grid", placeItems: "center", flexShrink: 0, borderRadius: 15, background: "linear-gradient(145deg, #4285f4, #5b4be7)", color: "#fff", boxShadow: "0 4px 12px rgba(66,133,244,0.22)" }}>
        <Icon size={23} strokeWidth={2.2} aria-hidden="true" />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>{title}</div>
        <div className="card-reward-amount" style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5, color: "#f4ce48" }}>${formatUserReward(reward)}</div>
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); onAction(); }} disabled={isClaimed || isBusy || (type === "invite" && isCompleted === false && buttonLabel === "CLAIM")} className="angular-cut-control" style={{ background: isClaimed || isBusy ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #168cff, #2878df)", color: isClaimed || isBusy ? "rgba(255,255,255,0.48)" : "#fff", border: "none", minWidth: 92, height: 38, padding: "0 10px", borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: isClaimed || isBusy ? "not-allowed" : "pointer", flexShrink: 0, whiteSpace: "nowrap" }}>{label}</button>
    </div>
  </article>;
}
function ProfileMissionPopup({ mode, open, checking, missing, referralLink, onClose, onCheck }: { mode: "name_tag" | "referral_bio"; open: boolean; checking: boolean; missing: boolean; referralLink: string; onClose: () => void; onCheck: () => void }) {
  const isBio = mode === "referral_bio";
  const copyValue = isBio ? referralLink : "@SwagBuxBot";
  const copyTag = async () => {
    try {
      if (!copyValue) throw new Error("Referral link is not ready yet");
      await navigator.clipboard.writeText(copyValue);
      showNotification(isBio ? "Referral link copied" : "Copied @SwagBuxBot", "success");
    } catch {
      showNotification("Could not copy. Please enter @SwagBuxBot manually.", "error");
    }
  };
  if (!open) return null;
  return <div role="dialog" aria-modal="true" aria-labelledby={`${mode}-title`} className="fixed inset-0 z-[950] flex items-end justify-center">
    <button type="button" aria-label={`Close ${isBio ? "bio link" : "name tag"} instructions`} onClick={onClose} className="absolute inset-0 border-0 bg-black/65" />
    <section className="relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#242427] px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 text-white shadow-[0_-12px_40px_rgba(0,0,0,.48)]">
      <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20" />
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border-0 bg-white/10 text-white/75"><X size={19} /></button>
      <h2 id={`${mode}-title`} className="m-0 pr-12 text-[22px] font-black tracking-tight">{isBio ? "Your link in bio" : "Name tag"}</h2>
      <p className="mb-3 mt-2 text-[13px] leading-[1.4] text-white/65">{isBio ? <>Put your invite link in your Telegram bio. It pays <strong className="text-white">$0.0010</strong> every day while it is there.</> : <>Put <strong className="text-white">@SwagBuxBot</strong> in your Telegram name. It pays <strong className="text-white">$0.0010</strong> every day while it is there.</>}</p>
      {missing && <p role="alert" className="mb-3 mt-0 text-[13px] leading-[1.4] text-[#ff625f]">{isBio ? "Your link is not in your bio yet. Copy it here and paste it into Telegram → Settings → Edit profile → Bio. Come back and tap Check; your bio must be visible to everyone." : "@SwagBuxBot isn’t in your name yet. Add it in Telegram → Settings → Edit name, then come back and tap Check."}</p>}
      <div className={`mb-3 rounded-2xl bg-white/[0.06] px-3 py-2.5 ${isBio ? "" : "flex items-center justify-between gap-2"}`}>
        <div className={`break-all text-[15px] font-bold ${isBio ? "mb-2 leading-[1.35]" : ""}`}>{copyValue || "Loading referral link…"}</div>
        <button type="button" onClick={() => void copyTag()} disabled={!copyValue} className={`flex h-9 items-center justify-center gap-1.5 rounded-full border-0 bg-[#168cff] px-3 text-[12px] font-extrabold text-white disabled:opacity-50 ${isBio ? "w-full" : "shrink-0"}`}><Copy size={14} />{isBio ? "Copy link" : "Copy"}</button>
      </div>
      <div className="mb-3 rounded-2xl bg-white/[0.045] px-3">
        {(isBio ? ["Copy your invite link", "Paste it into your bio: Telegram → Settings → Edit profile → Bio", "Come back and tap Check — your bio must be visible to everyone"] : ["Copy the text above", "Add it to your first or last name: Telegram → Settings → Edit name", "Come back and tap Check"]).map((step, index) => <div key={step} className="flex items-center gap-3 py-2.5" style={{ borderBottom: index < 2 ? "1px solid rgba(255,255,255,0.1)" : "none" }}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-500/20 text-[14px] font-black text-blue-400">{index + 1}</span>
          <span className="text-[13px] leading-[1.35] text-white/85">{step}</span>
        </div>)}
      </div>
      {isBio && <p className="mb-3 mt-0 px-1 text-[12px] leading-[1.4] text-white/50">The link is checked live when you tap Check. You do not need to reopen the app.</p>}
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
      if (!response.ok) throw Object.assign(new Error(data.error || "Failed to claim"), { requiresChannelJoin: data.requiresChannelJoin, channelUrl: data.channelUrl, requiresNameTag: data.requiresNameTag, requiresReferralBio: data.requiresReferralBio, referralLink: data.referralLink });
      return data;
    },
    onSuccess: (data, variables) => {
      const reward = Number(data?.rewardUSD ?? data?.usdReward ?? data?.reward ?? data?.amount);
      showNotification(data?.message || "Task claimed", "success", reward > 0 ? reward : undefined);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
      if (variables.type === "name_tag") setNameTagOpen(false);
      if (variables.type === "referral_bio") setReferralBioOpen(false);
    },
    onMutate: ({ type }) => setTaskBusy(type, true),
    onSettled: (_data, _error, variables) => setTaskBusy(variables.type, false),
    onError: (error: any) => {
      if (error.requiresNameTag) {
        setNameTagMissing(true);
        setNameTagOpen(true);
        return;
      }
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
  const checkNameTag = () => {
    setNameTagMissing(false);
    claimMutation.mutate({ type: "name_tag" });
  };
  const checkReferralBio = () => {
    setReferralBioMissing(false);
    claimMutation.mutate({ type: "referral_bio" });
  };
  return <>
  <div aria-label="Daily quests" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 0 4px" }}>
    <DailyTaskCard type="share" title="Share with friends" buttonLabel="Share" reward={0.001} isClaimed={!!missionStatus?.shareReferral?.claimed} isBusy={busyTaskTypes.has("share_referral")} onAction={() => void shareFriends("share_referral")} />
    <DailyTaskCard type="updates" title="Check for updates" buttonLabel={updatesOpened ? "VERIFY" : "START"} reward={0.001} isClaimed={!!missionStatus?.checkForUpdates?.claimed} isBusy={busyTaskTypes.has("check_for_updates")} onAction={openUpdates} />
    <DailyTaskCard type="name_tag" title="Name tag" buttonLabel="Check" reward={0.001} isClaimed={!!missionStatus?.nameTag?.claimed} isBusy={busyTaskTypes.has("name_tag")} onAction={checkNameTag} />
    <DailyTaskCard type="referral_bio" title="Your link in bio" buttonLabel="Check" reward={0.001} isClaimed={!!missionStatus?.referralBio?.claimed} isBusy={busyTaskTypes.has("referral_bio")} onAction={checkReferralBio} />
  </div>
  <ProfileMissionPopup mode="name_tag" open={nameTagOpen} checking={busyTaskTypes.has("name_tag")} missing={nameTagMissing} referralLink="" onClose={() => setNameTagOpen(false)} onCheck={checkNameTag} />
  <ProfileMissionPopup mode="referral_bio" open={referralBioOpen} checking={busyTaskTypes.has("referral_bio")} missing={referralBioMissing} referralLink={referralLinkForBio} onClose={() => setReferralBioOpen(false)} onCheck={checkReferralBio} />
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
