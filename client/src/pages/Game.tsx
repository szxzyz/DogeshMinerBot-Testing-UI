import { useState } from "react";
import { Gamepad2, Users, Clock3 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import SpinSheet from "@/components/SpinSheet";

type Prize = { type: string; amount: number; label: string; oddsPercent: number };
type SpinStatus = { freeSpinAvailable: boolean; referralSpins: number; activeFriends: number; cooldownHours: number; nextFreeSpinAt: string | null; prizes: Prize[] };

export default function GamePage() {
  const [, setLocation] = useLocation();
  const [spinOpen, setSpinOpen] = useState(false);
  const { data: status } = useQuery<SpinStatus>({ queryKey: ["/api/spin/status"], staleTime: 15_000, refetchInterval: 30_000 });
  const canSpin = Boolean(status?.freeSpinAvailable || Number(status?.referralSpins || 0) > 0);

  return <>
    <main className="mx-auto max-w-md px-3 pb-28 pt-3 text-white">
      <header className="mb-5">
        <h1 className="m-0 text-[26px] font-black tracking-tight">Game</h1>
        <p className="mt-1 text-sm text-white/55">Play and win rewards.</p>
      </header>
      <section aria-label="Games" className="mb-4">
        <button type="button" onClick={() => setSpinOpen(true)} className="flex min-h-[92px] w-full items-center gap-3 rounded-[20px] border-0 bg-gradient-to-r from-[#21113c] via-[#32175f] to-[#176da8] px-3 text-left text-white shadow-[0_8px_22px_rgba(0,0,0,.23)]">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15"><Gamepad2 size={25} /></span>
          <span className="min-w-0 flex-1"><strong className="block text-[17px] font-black">Spin</strong><span className="mt-1 block text-xs font-semibold text-white/65">One free spin every 4 hours</span></span>
          <span className="rounded-full bg-[#168cff] px-4 py-2 text-sm font-black">{canSpin ? "Spin" : "View"}</span>
        </button>
      </section>
      <section className="rounded-[18px] bg-[#1c1c1f] p-4 text-sm text-white/65">
        <div className="mb-3 flex items-center gap-2 font-bold text-white"><Clock3 size={16} /> Free spin cooldown</div>
        <p className="m-0 leading-relaxed">Every active friend makes the four-hour cooldown 0.3% faster.</p>
        <button type="button" onClick={() => setLocation("/affiliates")} className="mt-4 flex items-center gap-2 border-0 bg-transparent p-0 text-sm font-black text-[#5db0ff]"><Users size={16} /> Invite friends</button>
      </section>
    </main>
    <SpinSheet open={spinOpen} onClose={() => setSpinOpen(false)} status={status} />
  </>;
}
