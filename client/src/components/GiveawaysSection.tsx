import { ArrowUpRight, Sparkles, Trophy, Users } from 'lucide-react';
import { useLocation } from 'wouter';
import { TonIcon } from '@/components/TonIcon';

const SURFACE = 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)';

export default function GiveawaysSection() {
  const [, setLocation] = useLocation();

  const openTasks = () => {
    document.getElementById('daily-task')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cardStyle = {
    position: 'relative' as const,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'flex-start',
    width: '100%',
    height: 224,
    minWidth: 0,
    boxSizing: 'border-box' as const,
    overflow: 'hidden',
    padding: '16px 14px',
    border: '1px solid rgba(255,255,255,0.06)',
    background: SURFACE,
    color: '#fff',
    textAlign: 'left' as const,
    cursor: 'pointer',
  };

  return (
    <section aria-label="Giveaways" style={{ marginBottom: 14 }}>
      <h2 style={{ margin: '0 0 12px 4px', color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.035em' }}>
        GIVEAWAYS
      </h2>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <button
          type="button"
          className="angular-contest-panel"
          onClick={openTasks}
          aria-label="TON Giveaway. Up to 10 TON every week for 10 winners. Get tickets for tasks."
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 44, height: 44, marginBottom: 8, color: '#55b9e8' }}>
            <TonIcon size={38} />
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginBottom: 5, color: '#61bdf2', fontSize: 10, lineHeight: 1, fontWeight: 800, whiteSpace: 'nowrap' }}>
            <Sparkles size={11} aria-hidden="true" />Every week
          </span>
          <span style={{ color: '#fff', fontSize: 17, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em', marginBottom: 6 }}>
            TON GIVEAWAY
          </span>
          <span style={{ color: 'rgba(230,232,241,0.56)', fontSize: 11, lineHeight: 1.35, fontWeight: 500 }}>
            Up to <b style={{ color: '#f3ca59', fontWeight: 800 }}>10 TON</b> for 10 winners. Get tickets for tasks.
          </span>
        </button>

        <button
          type="button"
          className="angular-contest-panel"
          onClick={() => setLocation('/leaderboard?contest=ref')}
          aria-label="Open Referral Contest"
          style={cardStyle}
        >
          <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 44, height: 44, marginBottom: 8, color: '#e7b84f' }}>
            <Trophy size={38} strokeWidth={1.8} />
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginBottom: 5, color: '#f4c860', fontSize: 10, lineHeight: 1, fontWeight: 800 }}>
            <Users size={12} aria-hidden="true" />REFERRAL CONTEST
          </span>
          <span style={{ color: '#fff', fontSize: 17, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em', marginBottom: 6 }}>
            INVITE &amp; WIN
          </span>
          <span style={{ color: 'rgba(230,232,241,0.56)', fontSize: 11, lineHeight: 1.35, fontWeight: 500 }}>
            Invite friends and share <b style={{ color: '#f3ca59', fontWeight: 800 }}>up to 10 TON</b> every week.
          </span>
          <span aria-hidden="true" style={{ position: 'absolute', right: 10, top: 10, display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,0.48)' }}><ArrowUpRight size={13} /></span>
        </button>
      </div>
    </section>
  );
}
