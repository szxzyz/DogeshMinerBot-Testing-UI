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

type Props = {
  open: boolean;
  onClose: () => void;
  status?: SpinStatus;
};

function formatMoney(type: string, amount: number) {
  const value = amount.toFixed(10).replace(/\.?0+$/, "");
  if (type === "USD") return `$${value}`;
  if (type === "TON") return `${value} TON`;
  return `${amount} ${amount === 1 ? "spin" : "spins"}`;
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
  const railRef = useRef<HTMLDivElement>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(() => formatRemaining(status?.nextFreeSpinAt ?? null));
  const prizes = status?.prizes ?? [];
  const canSpin = Boolean(status?.freeSpinAvailable || Number(status?.referralSpins || 0) > 0);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setRemaining(formatRemaining(status?.nextFreeSpinAt ?? null)), 30_000);
    setRemaining(formatRemaining(status?.nextFreeSpinAt ?? null));
    return () => window.clearInterval(timer);
  }, [open, status?.nextFreeSpinAt]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  const description = useMemo(() => {
    const friendText = status?.activeFriends === 1 ? "friend" : "friends";
    return `One free spin every 4 hours. Each ${friendText} you bring makes it 0.3% faster. USD or, with luck, $TON.`;
  }, [status?.activeFriends]);

  const choosePrize = (index: number) => {
    setSelectedIndex(index);
    railRef.current?.children[index]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  };

  const spin = async () => {
    if (busy || !canSpin) return;
    setBusy(true);
    try {
      const requestId = crypto.randomUUID();
      const response = await apiRequest("POST", "/api/spin/use", { requestId });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error || "Spin failed");
      queryClient.invalidateQueries({ queryKey: ["/api/spin/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      if (Number.isInteger(result.prizeIndex) && result.prizeIndex >= 0) choosePrize(result.prizeIndex);
      showNotification("Spin reward credited", "success", result.reward?.label);
      onClose();
    } catch (error: any) {
      showNotification(error?.message || "Spin failed", "error");
      queryClient.invalidateQueries({ queryKey: ["/api/spin/status"] });
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="spin-sheet-title" className="fixed inset-0 z-[900] flex items-end justify-center">
      <button type="button" aria-label="Close spin" onClick={onClose} className="absolute inset-0 bg-black/65" />
      <section className="relative w-full max-w-md rounded-t-[28px] bg-[#242427] px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-4 text-white shadow-[0_-12px_40px_rgba(0,0,0,.48)]">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-white/20" />
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border-0 bg-white/10 text-white/75"><X size={20} /></button>
        <h2 id="spin-sheet-title" className="m-0 pr-12 text-[26px] font-black tracking-tight">Spin</h2>
        <p className="mb-4 mt-3 max-w-[330px] text-[15px] leading-[1.45] text-white/65">{description}</p>

        <div className="mb-4 flex items-center gap-2 text-xs font-bold text-white/55">
          <Clock3 size={15} />
          <span>{status?.freeSpinAvailable ? "Free spin ready" : `Next free spin in ${remaining}`}</span>
          {Number(status?.referralSpins || 0) > 0 && <><span className="text-white/25">·</span><Users size={15} /><span>{status?.referralSpins} invite spin{status?.referralSpins === 1 ? "" : "s"}</span></>}
        </div>

        <div className="relative mb-5">
          <div className="pointer-events-none absolute left-1/2 top-[-7px] z-10 -translate-x-1/2" style={{ width: 0, height: 0, borderLeft: "10px solid transparent", borderRight: "10px solid transparent", borderTop: "14px solid #1d8cff" }} />
          <div ref={railRef} role="listbox" aria-label="Spin rewards" className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-[calc(50%-66px)] pb-1 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {prizes.map((prize, index) => {
              const active = index === selectedIndex;
              return <button key={`${prize.label}-${index}`} type="button" role="option" aria-selected={active} onClick={() => choosePrize(index)} className="flex h-[138px] w-[132px] shrink-0 snap-center flex-col items-center justify-center rounded-2xl border text-center transition-colors" style={{ borderColor: active ? "rgba(41,143,255,.7)" : "rgba(255,255,255,.07)", background: active ? "linear-gradient(145deg,#143e67,#176ca8)" : prize.type === "TON" ? "#24333d" : "#343438", boxShadow: active ? "0 0 0 1px rgba(41,143,255,.28)" : "none" }}>
                <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-white/15 text-[11px] font-black text-white/90">{prize.type === "TON" ? "$TON" : "USD"}</span>
                <span className="text-[21px] font-black leading-none">{formatMoney(prize.type, prize.amount)}</span>
                <span className="mt-2 text-xs font-semibold text-white/55">{prize.oddsPercent}% chance</span>
              </button>;
            })}
          </div>
        </div>

        <button type="button" onClick={() => void spin()} disabled={busy || !canSpin} className="flex min-h-[54px] w-full items-center justify-center rounded-full border-0 bg-[#168cff] text-[17px] font-black text-white shadow-[0_7px_18px_rgba(22,140,255,.28)] disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/45 disabled:shadow-none">
          {busy ? <Loader2 size={22} className="animate-spin" /> : canSpin ? "Spin" : status?.nextFreeSpinAt ? `Next spin in ${remaining}` : "Spin unavailable"}
        </button>
      </section>
    </div>
  );
}
