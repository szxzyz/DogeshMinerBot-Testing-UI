import { useState } from "react";
import { Clock3, LoaderCircle, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import SpinSheet from "@/components/SpinSheet";
import GameFarmingSection from "@/components/GameFarmingSection";
import PromoCodeInput from "@/components/PromoCodeInput";

type Prize = { type: string; amount: number; label: string; oddsPercent: number };
type SpinStatus = { freeSpinAvailable: boolean; referralSpins: number; activeFriends: number; cooldownHours: number; nextFreeSpinAt: string | null; prizes: Prize[] };

export default function GamePage() {
  const [, setLocation] = useLocation();
  const [spinOpen, setSpinOpen] = useState(false);
  const { data: status } = useQuery<SpinStatus>({ queryKey: ["/api/spin/status"], staleTime: 15_000, refetchInterval: 30_000 });

  return <>
    <main className="mx-auto max-w-md px-3 pb-28 pt-3 text-white">
      <header className="mb-5">
        <h1 className="m-0 text-[26px] font-black tracking-tight">Game</h1>
        <p className="mt-1 text-sm text-white/55">Play and win rewards.</p>
      </header>

      <section aria-label="Games" className="mb-4">
        <div role="button" tabIndex={0} onClick={() => setSpinOpen(true)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSpinOpen(true); } }} className="flex min-h-[70px] w-full cursor-pointer items-center gap-3 rounded-[18px] bg-[#1e1e26] px-3 py-2 text-left shadow-[0_8px_22px_rgba(0,0,0,.22)]">
          <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-gradient-to-br from-[#4285f4] to-[#5b4be7] shadow-[0_4px_12px_rgba(66,133,244,.22)]"><LoaderCircle size={21} strokeWidth={2.2} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold leading-tight text-white/45">Up to 0.05 USD or $TON</span>
          </span>
          <button type="button" onClick={() => setSpinOpen(true)} className="min-w-[70px] rounded-[12px] border-0 bg-gradient-to-r from-[#168cff] to-[#2878df] px-3 py-2 text-[13px] font-black text-white shadow-[0_5px_13px_rgba(22,140,255,.24)]">
            Spin
          </button>
        </div>
      </section>

      <section className="rounded-[18px] bg-[#1c1c1f] p-4 text-sm text-white/65">
        <div className="mb-3 flex items-center gap-2 font-bold text-white"><Clock3 size={16} /> Free spin cooldown</div>
        <p className="m-0 leading-relaxed">Every active friend makes the four-hour cooldown 0.3% faster.</p>
        <button type="button" onClick={() => setLocation("/affiliates")} className="mt-4 flex items-center gap-2 border-0 bg-transparent p-0 text-sm font-black text-[#5db0ff]"><Users size={16} /> Invite friends</button>
      </section>

      <section aria-label="Promo code" className="mt-4">
        <p className="mb-2 ml-1 text-xs text-white/60">Enter promo codes and get rewards.</p>
        <PromoCodeInput />
      </section>

      <GameFarmingSection />
    </main>
    <SpinSheet open={spinOpen} onClose={() => setSpinOpen(false)} status={status} />
  </>;
}
