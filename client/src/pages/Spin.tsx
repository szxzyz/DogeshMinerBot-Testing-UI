import { ChevronLeft, Sparkles } from 'lucide-react';
import { useLocation } from 'wouter';
import Layout from '@/components/Layout';

const SEGMENT_COLORS = ['#292a33', '#20a382', '#272831', '#34353f', '#4269e7', '#292a33', '#e6bf49', '#24252d'];

function getSegmentPath(index: number) {
  const segmentAngle = 360 / SEGMENT_COLORS.length;
  const startAngle = -90 + index * segmentAngle + 1.3;
  const endAngle = -90 + (index + 1) * segmentAngle - 1.3;
  const point = (angle: number) => {
    const radians = (angle * Math.PI) / 180;
    return { x: 200 + Math.cos(radians) * 174, y: 200 + Math.sin(radians) * 174 };
  };
  const start = point(startAngle);
  const end = point(endAngle);
  return `M 200 200 L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A 174 174 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

function WheelPreview() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[370px]" aria-label="Spin wheel preview">
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" role="img" aria-label="Unconfigured segmented spin wheel">
        <circle cx="200" cy="200" r="195" fill="#111217" stroke="#f3cc58" strokeWidth="5" />
        {SEGMENT_COLORS.map((color, index) => (
          <path key={index} d={getSegmentPath(index)} fill={color} stroke="#15161b" strokeWidth="2" />
        ))}
        <circle cx="200" cy="200" r="174" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
        {Array.from({ length: 24 }, (_, index) => {
          const angle = ((index * 15 - 90) * Math.PI) / 180;
          const radius = 188;
          return <circle key={index} cx={200 + Math.cos(angle) * radius} cy={200 + Math.sin(angle) * radius} r={index % 3 === 0 ? 3 : 2} fill="#f1cc59" />;
        })}
        <circle cx="200" cy="200" r="48" fill="#101116" stroke="#f3cc58" strokeWidth="5" />
      </svg>

      <span aria-hidden="true" className="absolute left-1/2 top-0 z-10 h-0 w-0 -translate-x-1/2 border-l-[17px] border-r-[17px] border-t-[31px] border-l-transparent border-r-transparent border-t-[#f3cc58] drop-shadow-[0_3px_4px_rgba(0,0,0,0.7)]" />
      <span aria-hidden="true" className="absolute left-1/2 top-1/2 z-10 grid h-[76px] w-[76px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[4px] border-[#f3cc58] bg-[radial-gradient(circle_at_35%_25%,#33343d,#111217_72%)] shadow-[0_0_24px_rgba(243,204,88,0.2)]">
        <Sparkles size={27} className="text-[#f7d768]" />
      </span>
    </div>
  );
}

export default function Spin() {
  const [, setLocation] = useLocation();

  return (
    <Layout>
      <main className="mx-auto max-w-md px-4 pt-4 pb-28 text-white">
        <button
          type="button"
          onClick={() => setLocation('/account')}
          className="mb-5 inline-flex h-10 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-sm font-bold text-white/90 transition-colors hover:bg-white/10"
        >
          <ChevronLeft size={20} />Back
        </button>

        <header className="mb-5">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#f0cb57]/20 bg-[#f0cb57]/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-[#f4d36c]">
            <Sparkles size={11} /> Spin feature
          </div>
          <h1 className="m-0 text-[40px] font-black leading-none tracking-[-0.055em]">SPIN &amp; WIN!</h1>
          <p className="mb-0 mt-2 text-[15px] font-medium text-white/45">Reward details coming soon</p>
        </header>

        <section className="mb-5 rounded-[24px] border border-white/[0.07] bg-[#202129] px-4 py-3.5 shadow-[0_10px_24px_rgba(0,0,0,0.22)]" aria-label="Reward information">
          <p className="m-0 text-[10px] font-black uppercase tracking-[0.18em] text-white/40">Wheel preview</p>
          <p className="mb-0 mt-1 text-[12px] leading-relaxed text-white/65">Prizes and spin rules will be added after the reward details are finalized.</p>
        </section>

        <section className="rounded-[30px] border border-white/[0.05] bg-[#1b1c23] px-3 pb-5 pt-5 shadow-[0_16px_34px_rgba(0,0,0,0.28)] sm:px-5" aria-label="Spin wheel">
          <WheelPreview />
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="mt-5 h-[54px] w-full rounded-[18px] border border-[#f1cd5c]/20 bg-[#f1cd5c]/10 text-[15px] font-black uppercase tracking-[0.12em] text-[#f1d778]/55"
          >
            Spin — coming soon
          </button>
        </section>
      </main>
    </Layout>
  );
}
