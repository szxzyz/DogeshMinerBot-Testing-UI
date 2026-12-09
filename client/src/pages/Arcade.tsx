import { Gamepad2, Sparkles } from "lucide-react";

export default function Arcade() {
  return (
    <main className="mx-auto flex min-h-[55vh] w-full max-w-xl flex-col justify-center px-5 pb-24 pt-8 text-white">
      <section className="rounded-3xl border border-white/10 bg-[#101015] p-6 text-center shadow-[0_16px_40px_rgba(0,0,0,.28)]">
        <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[#4936D5]/20 text-[#B8AEFF]">
          <Gamepad2 size={32} strokeWidth={1.9} aria-hidden="true" />
        </span>
        <p className="mb-2 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[.18em] text-[#A89CFF]">
          <Sparkles size={12} aria-hidden="true" /> Arcade
        </p>
        <h1 className="m-0 text-2xl font-black tracking-tight">A fresh arcade is on its way</h1>
        <p className="mx-auto mb-0 mt-2 max-w-sm text-sm leading-relaxed text-white/55">
          We’re refreshing this space. Check back soon for new ways to play.
        </p>
      </section>
    </main>
  );
}
