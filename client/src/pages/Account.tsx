import { ChevronRight, Sparkles } from 'lucide-react';
import { useLocation } from 'wouter';
import Layout from '@/components/Layout';
import PromoCodeInput from '@/components/PromoCodeInput';

export default function Account() {
  const [, setLocation] = useLocation();

  return (
    <Layout hideWalletSummary>
      <main className="mx-auto min-h-full max-w-md px-4 pt-5 pb-28 text-white">
        <h1 className="m-0 text-[26px] font-black tracking-tight">EXPLORE</h1>
        <p className="mb-5 mt-1 text-sm text-white/50">Choose what you want to open.</p>

        <button
          type="button"
          onClick={() => setLocation('/spin')}
          aria-label="Open Spin page"
          className="group relative flex w-full items-center gap-4 overflow-hidden rounded-[26px] p-4 text-left transition-transform active:scale-[0.98]"
          style={{
            minHeight: 124,
            background: 'linear-gradient(135deg, rgba(39,35,25,0.98), rgba(25,25,31,0.98) 58%, rgba(24,25,32,0.98))',
            border: '1px solid rgba(243,199,77,0.24)',
            boxShadow: '0 12px 28px rgba(0,0,0,0.3)',
          }}
        >
          <span aria-hidden="true" className="absolute -right-8 -top-10 h-36 w-36 rounded-full" style={{ background: 'radial-gradient(circle, rgba(245,197,70,0.18), transparent 70%)' }} />
          <span
            aria-hidden="true"
            className="relative grid h-[72px] w-[72px] shrink-0 place-items-center rounded-full border-[3px] border-[#eec64c] shadow-[0_0_24px_rgba(239,194,67,0.18)]"
            style={{ background: 'conic-gradient(from -22.5deg, #292a33 0deg 43deg, #111218 43deg 45deg, #21a783 45deg 88deg, #111218 88deg 90deg, #292a33 90deg 133deg, #111218 133deg 135deg, #3e65dd 135deg 178deg, #111218 178deg 180deg, #292a33 180deg 223deg, #111218 223deg 225deg, #d7af3f 225deg 268deg, #111218 268deg 270deg, #292a33 270deg 313deg, #111218 313deg 315deg, #292a33 315deg 358deg, #111218 358deg 360deg)' }}
          >
            <span className="grid h-8 w-8 place-items-center rounded-full border-2 border-[#f2ca55] bg-[#17171c] text-[#f5d365]">
              <Sparkles size={17} />
            </span>
          </span>
          <span className="relative min-w-0 flex-1">
            <span className="mb-1 block text-[10px] font-black uppercase tracking-[0.22em] text-[#eac65b]">New section</span>
            <span className="block text-[23px] font-black leading-none tracking-tight">SPIN</span>
            <span className="mt-2 block text-[12px] font-medium text-white/55">Open the spin page</span>
          </span>
          <ChevronRight size={21} className="relative shrink-0 text-[#edcb68] transition-transform group-hover:translate-x-1" />
        </button>
        <section className="mt-5" style={{ marginBottom: 14 }} aria-label="Promo code">
          <h2 style={{ margin: "0 0 12px 4px", color: "#fff", fontSize: 27, lineHeight: 1.05, fontWeight: 950, letterSpacing: "-0.025em" }}>
            PROMO CODE
          </h2>
          <PromoCodeInput />
        </section>
      </main>
    </Layout>
  );
}
