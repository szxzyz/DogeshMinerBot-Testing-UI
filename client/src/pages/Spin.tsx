import Layout from '@/components/Layout';

export default function Spin() {
  return (
    <Layout>
      <main className="mx-auto max-w-md px-4 pt-2 pb-28 text-white">
        <header className="mb-5">
          <h1 className="m-0 text-[27px] font-black leading-[1.05] tracking-[-0.025em]">SPIN &amp; WIN!</h1>
          <p className="mb-0 mt-2 text-[15px] font-medium text-white/45">Reward details coming soon</p>
        </header>

        <section className="rounded-[24px] border border-white/[0.07] bg-[#202129] px-4 py-3.5 shadow-[0_10px_24px_rgba(0,0,0,0.22)]" aria-label="Reward information">
          <p className="m-0 text-[10px] font-black uppercase tracking-[0.18em] text-white/40">Reward information</p>
          <p className="mb-0 mt-1 text-[12px] leading-relaxed text-white/65">Spin rewards are not available yet. Details will appear here when they are finalized.</p>
        </section>
      </main>
    </Layout>
  );
}
