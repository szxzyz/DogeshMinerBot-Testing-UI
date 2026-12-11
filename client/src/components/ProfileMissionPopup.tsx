import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { showNotification } from "@/components/AppNotification";
import { CopyActionIcon } from "@/components/TaskRewardIcons";

type ProfileMissionMode = "name_tag" | "referral_bio";
type Props = {
  mode: ProfileMissionMode;
  open: boolean;
  checking: boolean;
  missing: boolean;
  referralLink: string;
  onClose: () => void;
  onCheck: () => void;
};

export default function ProfileMissionPopup({ mode, open, checking, missing, referralLink, onClose, onCheck }: Props) {
  const isBio = mode === "referral_bio";
  const { data: botInfo } = useQuery<{ username?: string }>({ queryKey: ["/api/bot-info"], staleTime: 5 * 60_000, retry: false });
  const botTag = botInfo?.username ? `@${botInfo.username.replace(/^@/, "")}` : "";
  const copyValue = isBio ? referralLink : botTag;
  const copyTag = async () => {
    try {
      if (!copyValue) throw new Error("Referral link is not ready yet");
      await navigator.clipboard.writeText(copyValue);
      showNotification(isBio ? "Referral link copied" : "Bot username copied", "success");
    } catch {
      showNotification(isBio ? "Could not copy the referral link" : "Could not copy the bot username. Please try again.", "error");
    }
  };
  if (!open) return null;

  const instructions = isBio
    ? ["Copy your invite link", "Paste it into your bio: Telegram → Settings → Edit profile → Bio", "Come back and tap Check — your bio must be visible to everyone"]
    : ["Copy the text above", "Add it to your first or last name: Telegram → Settings → Edit name", "Come back to Daily Check-in and tap Check"];

  return createPortal(<div role="dialog" aria-modal="true" aria-labelledby={`${mode}-title`} className="fixed inset-0 z-[950] flex items-end justify-center" style={{ position: "fixed", inset: 0, alignItems: "flex-end", justifyContent: "center" }}>
    <button type="button" aria-label={`Close ${isBio ? "bio link" : "name tag"} instructions`} onClick={onClose} className="absolute inset-0 border-0 bg-black/65" />
    <section className="relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 text-white shadow-[0_-12px_40px_rgba(0,0,0,.48)]" style={{ background: "var(--dashboard-earnings-card-bg)" }}>
      <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20" />
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border-0 bg-white/10 text-white/75"><X size={19} /></button>
      <h2 id={`${mode}-title`} className="m-0 pr-12 text-[22px] font-black tracking-tight">{isBio ? "Your link in bio" : "Name tag"}</h2>
      <p className="mb-3 mt-2 text-[13px] leading-[1.4] text-white/65">{isBio ? <>Put your invite link in your Telegram bio. It pays <strong className="text-white">$0.0010</strong> every day while it is there.</> : <>Add <strong className="text-white">{botTag || "the current bot username"}</strong> to your Telegram first or last name to claim Daily Check-in. Your name is checked when you claim.</>}</p>
      {missing && <p role="alert" className="mb-3 mt-0 text-[13px] leading-[1.4] text-[#ff625f]">{isBio ? "Your link is not in your bio yet. Copy it here and paste it into Telegram → Settings → Edit profile → Bio. Come back and tap Check; your bio must be visible to everyone." : `${botTag || "The current bot username"} isn’t in your name yet. Add it in Telegram → Settings → Edit name, then tap Check again.`}</p>}
      <div className={`mb-3 rounded-2xl bg-white/[0.06] px-3 py-2.5 ${isBio ? "" : "flex items-center justify-between gap-2"}`}>
        <div className={`break-all text-[15px] font-bold ${isBio ? "mb-2 leading-[1.35]" : ""}`}>{copyValue || (isBio ? "Loading referral link…" : "Loading bot username…")}</div>
        <button type="button" onClick={() => void copyTag()} disabled={!copyValue} className={`flex h-9 items-center justify-center gap-1.5 rounded-full border-0 bg-[#4936D5] px-3 text-[12px] font-extrabold text-white disabled:opacity-50 ${isBio ? "w-full" : "shrink-0"}`}><CopyActionIcon size={20} />{isBio ? "Copy link" : "Copy"}</button>
      </div>
      <div className="mb-3 rounded-2xl bg-white/[0.045] px-3">
        {instructions.map((step, index) => <div key={step} className="flex items-center gap-3 py-2.5" style={{ borderBottom: index < 2 ? "1px solid rgba(255,255,255,0.1)" : "none" }}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#4936D5]/20 text-[14px] font-black text-[#7565EA]">{index + 1}</span>
          <span className="text-[13px] leading-[1.35] text-white/85">{step}</span>
        </div>)}
      </div>
      {isBio && <p className="mb-3 mt-0 px-1 text-[12px] leading-[1.4] text-white/50">The link is checked live when you tap Check. You do not need to reopen the app.</p>}
      <button type="button" onClick={onCheck} disabled={checking} className="flex min-h-[48px] w-full items-center justify-center rounded-full border-0 bg-[#4936D5] text-[15px] font-black text-white disabled:bg-white/15 disabled:text-white/45">{checking ? "Checking…" : "Check"}</button>
    </section>
  </div>, document.body);
}
