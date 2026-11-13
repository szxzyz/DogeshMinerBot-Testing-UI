import { ArrowUpRight, Sparkles, Ticket, Trophy, Users } from 'lucide-react';
import { useLocation } from 'wouter';
import { TonIcon } from '@/components/TonIcon';

const SURFACE = 'linear-gradient(145deg, #1c1d27 0%, #171821 100%)';

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  const openTasks = () => {
    document.getElementById('daily-task')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section aria-label="Giveaways" style={{ marginBottom: 14 }}>
      <h2 style={{ margin: '0 0 12px 4px', color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.035em' }}>
        GIVEAWAYS
      </h2>

      <button
        type="button"
        onClick={openTasks}
        aria-label="TON Giveaway. Up to 10 TON every week for 10 winners. Get tickets for tasks."
        style={{
          position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', width: '100%', height: 172, minHeight: 172,
          boxSizing: 'border-box', marginBottom: 12, padding: '20px 18px', border: '1px solid rgba(255,255,255,0.035)',
          borderRadius: 24, background: SURFACE, boxShadow: '0 9px 24px rgba(0,0,0,0.23)', color: '#fff', textAlign: 'left', cursor: 'pointer',
        }}
      >
        <span style={{ position: 'absolute', width: 168, height: 168, right: -2, bottom: -22, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,152,234,0.22) 0%, rgba(0,152,234,0.06) 48%, transparent 72%)' }} />
        <span style={{ position: 'relative', zIndex: 1, width: '64%', maxWidth: 260, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 12px', marginBottom: 11, borderRadius: 999, background: 'rgba(43,111,185,0.2)', color: '#61bdf2', fontSize: 12, lineHeight: 1, fontWeight: 800 }}>
            <Sparkles size={12} aria-hidden="true" />Every week
          </span>
          <span style={{ display: 'block', marginBottom: 5, color: '#fff', fontSize: 25, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.04em', whiteSpace: 'nowrap' }}>
            TON GIVEAWAY
          </span>
          <span style={{ color: 'rgba(230,232,241,0.52)', fontSize: 13, lineHeight: 1.45, fontWeight: 500 }}>
            Up to <b style={{ color: '#f3ca59', fontWeight: 800 }}>10 TON</b> every week for 10 winners. Get tickets for tasks.
          </span>
        </span>

        <span aria-hidden="true" style={{ position: 'absolute', right: 11, bottom: 15, width: 145, height: 125, display: 'grid', placeItems: 'center' }}>
          <span style={{ position: 'absolute', inset: '14px 8px 0', borderRadius: '50%', background: 'radial-gradient(ellipse, rgba(13,148,223,0.25), transparent 68%)' }} />
          <span style={{ position: 'absolute', left: 10, bottom: 23, width: 48, height: 48, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'linear-gradient(145deg,#1bb1f4,#0876c4)', boxShadow: '0 8px 14px rgba(0,0,0,0.3)', transform: 'rotate(-16deg)' }}><TonIcon size={36} /></span>
          <span style={{ position: 'absolute', right: 8, bottom: 23, width: 47, height: 47, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'linear-gradient(145deg,#1bb1f4,#0876c4)', boxShadow: '0 8px 14px rgba(0,0,0,0.3)', transform: 'rotate(14deg)' }}><TonIcon size={35} /></span>
          <span style={{ position: 'absolute', bottom: 10, width: 88, height: 19, borderRadius: '50%', background: 'linear-gradient(180deg,#168dcf,#075f9d)', boxShadow: '0 7px 14px rgba(0,0,0,0.35)' }} />
          <span style={{ position: 'absolute', bottom: 20, width: 98, height: 17, borderRadius: '50%', border: '4px solid #179fdf', background: '#0a6cab', boxShadow: '0 0 14px rgba(0,152,234,0.25)' }} />
          <span style={{ position: 'relative', zIndex: 1, width: 92, height: 92, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'linear-gradient(145deg,#51c7ff,#0785d0 65%,#0665ac)', border: '5px solid #159fe4', boxShadow: '0 9px 20px rgba(0,0,0,0.35), inset 0 0 0 3px rgba(255,255,255,0.12)', transform: 'translateY(-5px)' }}><TonIcon size={64} /></span>
          <span style={{ position: 'absolute', top: 7, left: 20, color: '#f7cb59', fontSize: 17 }}>✦</span>
          <span style={{ position: 'absolute', top: 14, right: 13, color: '#f7cb59', fontSize: 18 }}>✦</span>
          <span style={{ position: 'absolute', top: 35, left: 2, width: 7, height: 7, borderRadius: '50%', background: '#57d6ae' }} />
          <span style={{ position: 'absolute', top: 21, right: 1, width: 6, height: 6, borderRadius: '50%', background: '#f16b9b' }} />
        </span>
        <span style={{ position: 'absolute', right: 12, top: 12, color: 'rgba(255,255,255,0.34)' }}><Ticket size={15} aria-hidden="true" /></span>
      </button>

      <button
        type="button"
        onClick={() => setLocation('/leaderboard?contest=ref')}
        aria-label="Open Referral Contest"
        style={{
          position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', width: '100%', height: 172, minHeight: 172,
          boxSizing: 'border-box', padding: '14px 18px', border: '1px solid rgba(255,255,255,0.035)', borderRadius: 24,
          background: SURFACE, boxShadow: '0 9px 24px rgba(0,0,0,0.23)', color: '#fff', textAlign: 'left', cursor: 'pointer',
        }}
      >
        <span aria-hidden="true" style={{ width: 62, height: 62, flex: '0 0 62px', marginBottom: 3, borderRadius: 20, display: 'grid', placeItems: 'center', background: 'radial-gradient(circle at 50% 35%, rgba(249,190,62,0.23), rgba(249,190,62,0.04) 70%)', color: '#f2b93e', filter: 'drop-shadow(0 5px 14px rgba(238,165,35,0.22))' }}>
          <Trophy size={56} strokeWidth={1.8} fill="rgba(250,187,55,0.16)" />
        </span>
        <span style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0, width: '100%' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 5, color: '#f4c860', fontSize: 11, fontWeight: 800 }}><Users size={13} aria-hidden="true" />REFERRAL CONTEST</span>
          <span style={{ color: '#fff', fontSize: 13, lineHeight: 1.3, fontWeight: 600 }}>Invite friends and share <b style={{ color: '#f3ca59', fontWeight: 800 }}>up to 10 TON</b> every week.</span>
        </span>
        <span style={{ position: 'absolute', right: 14, top: 14, display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: '50%', background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.62)' }}><ArrowUpRight size={16} aria-hidden="true" /></span>
      </button>
    </section>
  );
}
