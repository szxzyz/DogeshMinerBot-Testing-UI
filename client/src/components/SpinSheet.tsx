import { useEffect, useMemo, useRef, useState } from "react";
import { X, Loader2, Users, Clock3 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { showNotification } from "@/components/AppNotification";

type Prize = { type: string; amount: number; label: string; oddsPercent: number };
type SpinStatus = {
  freeSpinAvailable: boolean;
  referralSpins: number;
  activeFriends: number;
  cooldownHours: number;
  nextFreeSpinAt: string | null;
  prizes: Prize[];
};

type Props = { open: boolean; onClose: () => void; status?: SpinStatus };
const CARD_WIDTH = 142;
const CARD_GAP = 12;
const ANIMATION_MS = 2400;

function formatMoney(type: string, amount: number) {
  const value = amount.toFixed(10).replace(/\.?0+$/, "");
  if (type === "USD") return `$${value}`;
  return `${value} TON`;
}

function formatRemaining(nextFreeSpinAt: string | null) {
  if (!nextFreeSpinAt) return "Ready now";
  const remaining = Math.max(0, new Date(nextFreeSpinAt).getTime() - Date.now());
  const totalMinutes = Math.ceil(remaining / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export default function SpinSheet({ open, onClose, status }: Props) {
  const queryClient = useQueryClient();
  const viewportRef = useRef<HTMLDivElement>(null);
  const animationTimerRef = useRef<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(() => formatRemaining(status?.nextFreeSpinAt ?? null));
  const [trackOffset, setTrackOffset] = useState(0);
  const [trackTransition, setTrackTransition] = useState("none");
  const prizes = status?.prizes ?? [];
  const canSpin = Boolean(status?.freeSpinAvailable || Number(status?.referralSpins || 0) > 0);

  const description = useMemo(() => {
    const friendText = status?.activeFriends === 1 ? "friend" : "friends";
    return `One free spin every 4 hours. Each ${friendText} you bring makes it 0.3% faster. USD or, with luck, $TON.`;
  }, [status?.activeFriends]);

  const centerOffset = (index: number) => {
    const viewportWidth = viewportRef.current?.clientWidth ?? 320;
    return viewportWidth / 2 - (index * (CARD_WIDTH + CARD_GAP) + CARD_WIDTH / 2);
  };

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setRemaining(formatRemaining(status?.nextFreeSpinAt ?? null)), 30_000);
    setRemaining(formatRemaining(status?.nextFreeSpinAt ?? null));
    return () => window.clearInterval(timer);
  }, [open, status?.nextFreeSpinAt]);

  useEffect(() => {
    if (!open || !prizes.length) return;
    const reset = () => {
      setTrackTransition("none");
      setTrackOffset(centerOffset(prizes.length * 2));
    };
    window.requestAnimationFrame(reset);
    return () => {
      if (animationTimerRef.current) window.clearTimeout(animationTimerRef.current);
    };
  }, [open, prizes.length]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  const spin = async () => {
    if (busy || !canSpin || !prizes.length) return;
    setBusy(true);
    try {
      const requestId = crypto.randomUUID();
      const response = await apiRequest("POST", "/api/spin/use", { requestId });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error || "Spin failed");

      const prizeIndex = Number.isInteger(result.prizeIndex) && result.prizeIndex >= 0 ? result.prizeIndex : 0;
      const targetIndex = prizes.length * 3 + prizeIndex;
      const finalOffset = centerOffset(targetIndex);
      // Run through multiple reward cards from left to right, then ease into
      // the server-selected reward under the center marker.
      const travelDistance = Math.max(1_200, (CARD_WIDTH + CARD_GAP) * prizes.length * 2 + 520);
      setTrackTransition("none");
      setTrackOffset(finalOffset - travelDistance);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setTrackTransition(`transform ${ANIMATION_MS}ms cubic-bezier(.08,.78,.14,1)`);
          setTrackOffset(finalOffset);
        });
      });

      animationTimerRef.current = window.setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["/api/spin/status"] });
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
        showNotification("Spin reward credited", "success", result.reward?.label);
        setBusy(false);
        onClose();
      }, ANIMATION_MS + 180);
    } catch (error: any) {
      showNotification(error?.message || "Spin failed", "error");
      queryClient.invalidateQueries({ queryKey: ["/api/spin/status"] });
      setBusy(false);
    }
  };

  if (!open) return null;
  const repeatedPrizes = Array.from({ length: 5 }, (_, loop) => prizes.map((prize, index) => ({ prize, index, loop })) ).flat();

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="spin-sheet-title" className="fixed inset-0 z-[900] flex items-end justify-center">
      <button type="button" aria-label="Close spin" onClick={() => !busy && onClose()} className="absolute inset-0 bg-black/65" />
      <section className="relative w-full max-w-md rounded-t-[24px] bg-[#242427] px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 text-white shadow-[0_-12px_40px_rgba(0,0,0,.48)]">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20" />
        <button type="button" onClick={() => !busy && onClose()} disabled={busy} aria-label="Close" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border-0 bg-white/10 text-white/75 disabled:opacity-30"><X size={20} /></button>
        <h2 id="spin-sheet-title" className="m-0 pr-12 text-[23px] font-black tracking-tight">Spin</h2>
        <p className="mb-3 mt-2 max-w-[320px] text-[13px] leading-[1.35] text-white/65">{description}</p>

        <div className="mb-3 flex items-center gap-2 text-[11px] font-bold text-white/55">
          <Clock3 size={14} />
          <span>{status?.freeSpinAvailable ? "Free spin ready" : `Next free spin in ${remaining}`}</span>
          {Number(status?.referralSpins || 0) > 0 && <><span className="text-white/25">·</span><Users size={15} /><span>{status?.referralSpins} invite spin{status?.referralSpins === 1 ? "" : "s"}</span></>}
        </div>

        <div ref={viewportRef} className="relative -mx-4 mb-4 w-[calc(100%+32px)] overflow-hidden py-1">
          <div className="pointer-events-none absolute left-0 top-0 z-30 h-full w-16 bg-gradient-to-r from-[#242427] via-[#242427]/80 to-transparent backdrop-blur-[3px]" />
          <div className="pointer-events-none absolute right-0 top-0 z-30 h-full w-16 bg-gradient-to-l from-[#242427] via-[#242427]/80 to-transparent backdrop-blur-[3px]" />
          <div className="pointer-events-none absolute left-1/2 top-0 z-40 h-full w-[2px] -translate-x-1/2 bg-[#168cff] shadow-[0_0_12px_rgba(22,140,255,.75)]" />
          <div className="pointer-events-none absolute left-1/2 top-[-1px] z-20 -translate-x-1/2" style={{ width: 0, height: 0, borderLeft: "9px solid transparent", borderRight: "9px solid transparent", borderTop: "13px solid #168cff" }} />
          <div className="pointer-events-none absolute bottom-[-1px] left-1/2 z-20 -translate-x-1/2" style={{ width: 0, height: 0, borderLeft: "9px solid transparent", borderRight: "9px solid transparent", borderBottom: "13px solid #168cff" }} />
          <div className="flex" style={{ gap: CARD_GAP, transform: `translate3d(${trackOffset}px,0,0)`, transition: trackTransition, willChange: "transform", paddingTop: 4, paddingBottom: 4 }}>
            {repeatedPrizes.map(({ prize, index, loop }) => <div key={`${loop}-${prize.label}-${index}`} className="flex h-[120px] w-[142px] shrink-0 flex-col items-center justify-center rounded-2xl border text-center" style={{ borderColor: "rgba(255,255,255,.08)", background: prize.type === "TON" ? "#24333d" : "#343438" }}>
              <span className="mb-2 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-[11px] font-black text-white/90">{prize.type === "TON" ? "$TON" : "USD"}</span>
              <span className="text-[18px] font-black leading-none">{formatMoney(prize.type, prize.amount)}</span>
              <span className="mt-1 text-[10px] font-semibold text-white/55">{prize.oddsPercent}% chance</span>
            </div>)}
          </div>
        </div>

        <button type="button" onClick={() => void spin()} disabled={busy || !canSpin} className="flex min-h-[48px] w-full items-center justify-center rounded-full border-0 bg-[#168cff] text-[16px] font-black text-white shadow-[0_7px_18px_rgba(22,140,255,.28)] disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/45 disabled:shadow-none">
          {busy ? <><Loader2 size={22} className="mr-2 animate-spin" />Spinning…</> : canSpin ? "Spin" : status?.nextFreeSpinAt ? `Next spin in ${remaining}` : "Spin unavailable"}
        </button>
      </section>
    </div>
  );
}
