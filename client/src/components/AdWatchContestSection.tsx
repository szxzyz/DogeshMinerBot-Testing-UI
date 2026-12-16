import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, AtSign, CalendarCheck2, CheckCircle2, ChevronDown, ChevronUp, Circle, CircleDollarSign, FileText, LockKeyhole, Medal, Trophy } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import type { ContestSponsorInfo } from '@/components/ContestSponsorshipCard';
import { MONTHLY_AD_WATCH_MIN_EARNINGS_USD, MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD, WEEKLY_AD_WATCH_MIN_EARNINGS_USD, WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD } from '@shared/constants';

const ContestSponsorshipCard = lazy(() => import('@/components/ContestSponsorshipCard'));

function hasPendingSponsorship(contestType: 'weekly' | 'referral') {
  try {
    return typeof window !== 'undefined' && !!window.sessionStorage.getItem(`cloverbounty-sponsor-${contestType}`);
  } catch {
    return false;
  }
}

interface AdEntry {
  userId: string;
  username: string | null;
  firstName: string | null;
  avatarUrl?: string | null;
  weeklyStars: number;
  weeklyEarningsUsd?: number | string;
  rank: number;
  eligible?: boolean;
}

interface AdContestData {
  leaderboard: AdEntry[];
  userRank: { rank: number; weeklyStars: number; weeklyEarningsUsd?: number | string; eligible?: boolean } | null;
  userProgress?: {
    qualifyingDays: number;
    daysRequired: number;
    visitsToday: number;
    visitsRequired: number;
    adsToday: number;
    adsRequired: number;
    dailyBonusClaimedToday: boolean;
    telegramUsername: string;
    weeklyEarningsUsd: string;
    earningsRequiredUsd: string;
    eligible: boolean;
  } | null;
  userGold: number;
  userStars: number;
  userEarningsUsd?: number | string;
  contestActive: boolean;
  topN: number;
  prizes: string[];
  startDate: string | null;
  endDate: string | null;
  sponsorship?: ContestSponsorInfo;
}

const SURFACE = 'var(--giveaway-card-surface)';

function rankLabel(rank: number) {
  return `#${rank}`;
}

function useCountdown(target: Date | null) {
  const [time, setTime] = useState({ d: 0, h: 0, m: 0, s: 0 });
  useEffect(() => {
    if (!target) return;
    const update = () => {
      const remaining = target.getTime() - Date.now();
      if (remaining <= 0) return setTime({ d: 0, h: 0, m: 0, s: 0 });
      setTime({
        d: Math.floor(remaining / 86400000),
        h: Math.floor((remaining % 86400000) / 3600000),
        m: Math.floor((remaining % 3600000) / 60000),
        s: Math.floor((remaining % 60000) / 1000),
      });
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [target]);
  return time;
}

function AdParticipant({ rank, entry, prize, currentUserId, contestPeriod }: {
  rank: number;
  entry: AdEntry | null;
  prize: string;
  currentUserId?: string | number;
  contestPeriod: 'weekly' | 'monthly';
}) {
  const name = entry?.firstName || entry?.username || `User ${rank}`;
  const username = entry?.username ? `@${entry.username.replace(/^@/, '')}` : '@username';
  const isMe = !!entry && String(entry.userId) === String(currentUserId);

  return (
    <article style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: '#15131F', marginBottom: 0, border: isMe ? '1px solid rgba(59,130,246,0.6)' : 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 12px' }}>
        <div className="angular-contest-list-avatar" style={{ width: 39, height: 39, borderRadius: 11, flexShrink: 0, overflow: 'hidden', background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {entry?.avatarUrl ? <img src={entry.avatarUrl} alt={name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span style={{ fontSize: 13, fontWeight: 900, color: 'rgba(255,255,255,0.75)' }}>{entry ? name.slice(0, 2).toUpperCase() : '—'}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.2, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? name : '—'}{entry?.eligible && <span title="Qualified" style={{ marginLeft: 4, color: '#20D987' }}>✓</span>}{isMe && <span style={{ marginLeft: 5, fontSize: 9, color: '#7565EA' }}>You</span>}</p>
          <p style={{ margin: '3px 0 0', fontSize: 10, lineHeight: 1.2, color: 'rgba(255,255,255,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? username : '—'}</p>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <p style={{ margin: 0, fontSize: 9, color: 'rgba(255,255,255,0.35)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Earned</p>
          <p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 900, color: '#fff' }}>{entry ? `$${Number(entry.weeklyEarningsUsd || 0).toFixed(4)}` : '—'}</p>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 12px 11px' }}>
        <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Rank {rankLabel(rank)}</span>
        <span style={{ fontSize: 13, fontWeight: 900, color: '#fff' }}>{entry ? prize : '—'}</span>
      </div>
    </article>
  );
}

function AdPodium({ entriesByRank, prizeAt, contestPeriod }: { entriesByRank: Map<number, AdEntry>; prizeAt: (rank: number) => string; contestPeriod: 'weekly' | 'monthly' }) {
  const podium = [2, 1, 3];
  return <div className="angular-podium" aria-label="Top 3 weekly ad watchers" style={{ display: 'grid', gridTemplateColumns: '1fr 1.12fr 1fr', alignItems: 'end', gap: 7, marginTop: 10 }}>
    {podium.map((rank) => {
      const entry = entriesByRank.get(rank);
      const name = entry?.firstName || entry?.username || `User ${rank}`;
      const isWinner = rank === 1;
      return <div key={rank} style={{ minWidth: 0, height: isWinner ? 166 : rank === 2 ? 145 : 138, padding: '12px 6px 10px', borderRadius: 16, background: isWinner ? 'linear-gradient(180deg, rgba(94,72,18,0.75), rgba(48,36,12,0.92))' : '#15131F', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box' }}>
        <span className="angular-contest-icon" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', color: isWinner ? '#f5d77a' : 'rgba(255,255,255,0.55)', background: 'rgba(255,255,255,0.06)' }}>{(() => { const RankIcon = rank === 1 ? Trophy : rank === 2 ? Medal : Award; return <RankIcon size={19} strokeWidth={2.2} />; })()}</span>
        <div className="angular-contest-avatar" style={{ width: isWinner ? 52 : 44, height: isWinner ? 52 : 44, borderRadius: '50%', overflow: 'hidden', background: 'rgba(255,255,255,0.1)', display: 'grid', placeItems: 'center', color: '#fff', fontSize: 14, fontWeight: 900 }}>
          {entry?.avatarUrl ? <img src={entry.avatarUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (entry ? name.slice(0, 2).toUpperCase() : '—')}
        </div>
        <div style={{ width: '100%', textAlign: 'center', minWidth: 0 }}><div style={{ color: '#fff', fontSize: 11, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? name : '—'}</div><div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 700, marginTop: 3 }}>{entry ? `$${Number(entry.weeklyEarningsUsd || 0).toFixed(4)} earned` : '—'}</div></div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: isWinner ? '#f5d77a' : '#fff', fontSize: 11, fontWeight: 900 }}>{entry ? prizeAt(rank) : '—'}</div>
      </div>;
    })}
  </div>;
}

const WEEKLY_PRIZES = [
  { place: '1', amount: WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD[0] },
  { place: '2', amount: WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD[1] },
  { place: '3', amount: WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD[2] },
  { place: '4', amount: WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD[3] },
  { place: '5', amount: WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD[4] },
  { place: '6–7', amount: WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD[5] },
  { place: '8–10', amount: WEEKLY_AD_WATCH_PRIZE_AMOUNTS_USD[7] },
];

function WeeklyContestGuide() {
  const [open, setOpen] = useState(false);
  const steps = [
    ['Complete your daily quests', 'Every day, claim the daily bonus, watch 3 reward ads and visit all 2 sites. That makes one full day.'],
    ['Earn and stay eligible', 'Finish 5 full days this week, set a Telegram username and earn at least $0.0100. The more you earn, the higher your place.'],
    ['Top 10 share the pool', 'When the timer ends, $0.50 is split among the top 10 eligible players. 1st place gets $0.20.'],
  ];
  return (
    <section aria-label="Weekly contest guide" style={{ marginTop: 12, color: '#fff' }}>
      <div className="weekly-how-card" style={{ padding: '3px 12px', borderRadius: 20, background: '#15131F', color: '#fff' }}>
        <button type="button" aria-expanded={open} aria-controls="weekly-contest-how-details" onClick={() => setOpen((value) => !value)} style={{ width: '100%', minHeight: 58, display: 'flex', alignItems: 'center', gap: 11, padding: '8px 0', border: 0, background: 'transparent', color: '#fff', textAlign: 'left', cursor: 'pointer' }}>
          <span aria-hidden="true" style={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 12, color: '#fff', background: 'linear-gradient(135deg, #4936D5, #5B48E8)' }}><FileText size={19} /></span>
          <span id="weekly-contest-how-title" style={{ flex: 1, fontSize: 15, lineHeight: 1.2, fontWeight: 950 }}>How it works</span>
          {open ? <ChevronUp size={19} color="rgba(255,255,255,.72)" /> : <ChevronDown size={19} color="rgba(255,255,255,.72)" />}
        </button>
        {open && <div id="weekly-contest-how-details" style={{ paddingBottom: 14, color: '#fff' }}>
          <div style={{ display: 'grid' }}>
            {steps.map(([title, description], index) => <article key={title} style={{ minHeight: 62, display: 'flex', alignItems: 'center', gap: 11, padding: '9px 0', borderBottom: index < steps.length - 1 ? '1px solid rgba(255,255,255,.10)' : 'none' }}>
              <span style={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 12, background: 'rgba(117,101,234,.20)', color: '#C6BCFF', fontSize: 14, fontWeight: 900 }}>{index + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ margin: 0, color: 'rgba(255,255,255,.94)', fontSize: 13, lineHeight: 1.2, fontWeight: 850 }}>{title}</h3>
                <p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,.58)', fontSize: 11, lineHeight: 1.4 }}>{description}</p>
              </div>
            </article>)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 14 }}>
            {WEEKLY_PRIZES.map(({ place, amount }) => <div key={place} style={{ minHeight: 82, boxSizing: 'border-box', padding: '10px 4px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, border: 0, borderRadius: 12, background: '#101015', textAlign: 'center' }}>
              <span style={{ color: 'rgba(255,255,255,.55)', fontSize: 12, lineHeight: 1.1, fontWeight: 700 }}>Place {place}</span>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#fff', fontSize: 21, lineHeight: 1, fontWeight: 900 }}><CircleDollarSign size={21} color="#20D987" strokeWidth={2.6} />${amount}</strong>
            </div>)}
          </div>
          <p style={{ margin: '14px 0 0', color: 'rgba(255,255,255,.58)', fontSize: 12, lineHeight: 1.4, fontWeight: 500, textAlign: 'center' }}>Prizes by place. They are added to your balance automatically. <CheckCircle2 size={14} style={{ display: 'inline', verticalAlign: '-2px', color: '#20D987' }} /> marks players who already qualify.</p>
        </div>}
      </div>
    </section>
  );
}

const MONTHLY_PRIZE_ROWS = [
  { place: '1', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[0] },
  { place: '2', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[1] },
  { place: '3', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[2] },
  { place: '4', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[3] },
  { place: '5', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[4] },
  { place: '6', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[5] },
  { place: '7', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[6] },
  { place: '8–10', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[7] },
  { place: '11–20', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[10] },
  { place: '21–30', amount: MONTHLY_AD_WATCH_PRIZE_AMOUNTS_USD[20] },
];

function MonthlyContestGuide() {
  const [open, setOpen] = useState(false);
  const steps = [
    ['Earn during the monthly contest', 'Complete earning activities while the monthly timer is running. Eligible USD earnings during this period determine your position.'],
    ['Meet the eligibility rules', 'Set a Telegram username and earn at least $0.5000 during this contest period to qualify for the leaderboard and prizes.'],
    ['Top 30 share $5.00', 'When the monthly timer ends, the 30 highest-earning eligible players share the $5.00 pool. Prizes are credited automatically.'],
  ];
  return <section aria-label="Monthly contest guide" style={{ marginTop: 12, color: '#fff' }}>
    <div className="weekly-how-card" style={{ padding: '3px 12px', borderRadius: 20, background: '#15131F', color: '#fff' }}>
      <button type="button" aria-expanded={open} aria-controls="monthly-contest-how-details" onClick={() => setOpen((value) => !value)} style={{ width: '100%', minHeight: 58, display: 'flex', alignItems: 'center', gap: 11, padding: '8px 0', border: 0, background: 'transparent', color: '#fff', textAlign: 'left', cursor: 'pointer' }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 12, color: '#fff', background: 'linear-gradient(135deg, #4936D5, #5B48E8)' }}><FileText size={19} /></span>
        <span style={{ flex: 1, fontSize: 15, lineHeight: 1.2, fontWeight: 950 }}>How it works</span>
        {open ? <ChevronUp size={19} color="rgba(255,255,255,.72)" /> : <ChevronDown size={19} color="rgba(255,255,255,.72)" />}
      </button>
      {open && <div id="monthly-contest-how-details" style={{ paddingBottom: 14, color: '#fff' }}>
        <div style={{ display: 'grid' }}>{steps.map(([title, description], index) => <article key={title} style={{ minHeight: 62, display: 'flex', alignItems: 'center', gap: 11, padding: '9px 0', borderBottom: index < steps.length - 1 ? '1px solid rgba(255,255,255,.10)' : 'none' }}>
          <span aria-hidden="true" style={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 12, background: 'rgba(117,101,234,.20)', color: '#C6BCFF', fontSize: 14, fontWeight: 900 }}>{index + 1}</span>
          <div style={{ flex: 1, minWidth: 0 }}><h3 style={{ margin: 0, color: 'rgba(255,255,255,.94)', fontSize: 13, lineHeight: 1.2, fontWeight: 850 }}>{title}</h3><p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,.58)', fontSize: 11, lineHeight: 1.4 }}>{description}</p></div>
        </article>)}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 14 }}>
          {MONTHLY_PRIZE_ROWS.map(({ place, amount }) => <div key={place} style={{ minHeight: 68, boxSizing: 'border-box', padding: '9px 5px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 12, background: '#101015', textAlign: 'center' }}>
            <span style={{ color: 'rgba(255,255,255,.55)', fontSize: 11, lineHeight: 1.1, fontWeight: 700 }}>Place {place}</span><strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#fff', fontSize: 19, lineHeight: 1, fontWeight: 900 }}><CircleDollarSign size={19} color="#20D987" strokeWidth={2.6} />${amount}</strong>
          </div>)}
        </div>
        <p style={{ margin: '14px 0 0', color: 'rgba(255,255,255,.58)', fontSize: 12, lineHeight: 1.4, textAlign: 'center' }}>All 30 eligible places share $5.00. Prizes are added to your balance automatically.</p>
      </div>}
    </div>
  </section>;
}

function MonthlyEligibilityCard({ progress }: { progress: NonNullable<AdContestData['userProgress']> }) {
  const username = String((progress as any).telegramUsername || '').trim().replace(/^@/, '');
  const earned = Number((progress as any).monthlyEarningsUsd || 0);
  const required = Number((progress as any).earningsRequiredUsd || MONTHLY_AD_WATCH_MIN_EARNINGS_USD);
  const eligible = Boolean(progress.eligible);
  const requirements = [
    { label: 'Telegram username', value: username ? `@${username}` : 'Not set', detail: 'Required to qualify for the monthly leaderboard', complete: !!username, Icon: AtSign, color: '#C6BCFF' },
    { label: 'Earned this month', value: `$${earned.toFixed(4)} / $${required.toFixed(4)}`, detail: 'Minimum earned during the current monthly contest', complete: earned >= required, Icon: CircleDollarSign, color: '#20D987' },
  ];
  return <section aria-label="Monthly prize eligibility" style={{ marginTop: 10, padding: '13px 14px 5px', borderRadius: 20, background: '#15131F', color: '#fff' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 5 }}><span aria-hidden="true" style={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 12, color: '#fff', background: 'linear-gradient(135deg, #4936D5, #5B48E8)' }}><Trophy size={19} /></span><h2 style={{ flex: 1, margin: 0, color: '#fff', fontSize: 14, lineHeight: 1.2, fontWeight: 950 }}>Be eligible for the monthly prize</h2><span style={{ flexShrink: 0, padding: '5px 8px', borderRadius: 999, color: eligible ? '#20D987' : 'rgba(255,255,255,.58)', background: eligible ? 'rgba(32,217,135,.13)' : 'rgba(255,255,255,.07)', fontSize: 9, lineHeight: 1, fontWeight: 900 }}>{eligible ? 'ELIGIBLE' : 'IN PROGRESS'}</span></div>
    <div style={{ display: 'grid' }}>{requirements.map(({ label, value, detail, complete, Icon, color }, index) => <article key={label} style={{ minHeight: 62, display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: index < requirements.length - 1 ? '1px solid rgba(255,255,255,.10)' : 'none' }}><span aria-hidden="true" style={{ width: 34, height: 34, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 11, color, background: 'rgba(255,255,255,.06)' }}><Icon size={18} strokeWidth={2.2} /></span><div style={{ flex: 1, minWidth: 0 }}><div style={{ color: 'rgba(255,255,255,.92)', fontSize: 12, lineHeight: 1.2, fontWeight: 850 }}>{label}</div><div style={{ marginTop: 3, color: complete ? '#fff' : 'rgba(255,255,255,.62)', fontSize: 11, lineHeight: 1.2, fontWeight: 750 }}>{value}</div><div style={{ marginTop: 3, color: 'rgba(255,255,255,.42)', fontSize: 9, lineHeight: 1.3 }}>{detail}</div></div>{complete ? <CheckCircle2 aria-label="Complete" size={19} color="#20D987" /> : <Circle aria-label="Incomplete" size={19} color="rgba(255,255,255,.28)" />}</article>)}</div>
  </section>;
}

function WeeklyEligibilityCard({ progress }: { progress: NonNullable<AdContestData['userProgress']> }) {
  const username = String(progress.telegramUsername || '').trim().replace(/^@/, '');
  const earned = Number(progress.weeklyEarningsUsd || 0);
  const earningsRequired = Number(progress.earningsRequiredUsd || WEEKLY_AD_WATCH_MIN_EARNINGS_USD);
  const qualifyingDays = Number(progress.qualifyingDays || 0);
  const daysRequired = Number(progress.daysRequired || 5);
  const eligible = Boolean(progress.eligible);
  const requirements = [
    {
      label: 'Telegram username',
      value: username ? `@${username}` : 'Not set',
      detail: 'Required to receive a weekly prize',
      complete: !!username,
      Icon: AtSign,
      color: '#C6BCFF',
    },
    {
      label: 'Earned this week',
      value: `$${earned.toFixed(4)} / $${earningsRequired.toFixed(4)}`,
      detail: 'Minimum earned from completed site visits',
      complete: earned >= earningsRequired,
      Icon: CircleDollarSign,
      color: '#20D987',
    },
    {
      label: 'Full days (all daily tasks)',
      value: `${Math.min(qualifyingDays, daysRequired)} / ${daysRequired} days`,
      detail: `Each full day needs the daily bonus, 3 reward ads and all ${Number(progress.visitsRequired || 2)} site visits`,
      complete: qualifyingDays >= daysRequired,
      Icon: CalendarCheck2,
      color: '#FFC928',
    },
  ];

  return (
    <section aria-label="Weekly prize eligibility" style={{ marginTop: 10, padding: '13px 14px 5px', borderRadius: 20, background: '#15131F', color: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 5 }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 12, color: '#fff', background: 'linear-gradient(135deg, #4936D5, #5B48E8)' }}><Trophy size={19} /></span>
        <h2 style={{ flex: 1, margin: 0, color: '#fff', fontSize: 14, lineHeight: 1.2, fontWeight: 950 }}>Be eligible for the weekly prize</h2>
        <span style={{ flexShrink: 0, padding: '5px 8px', borderRadius: 999, color: eligible ? '#20D987' : 'rgba(255,255,255,.58)', background: eligible ? 'rgba(32,217,135,.13)' : 'rgba(255,255,255,.07)', fontSize: 9, lineHeight: 1, fontWeight: 900, letterSpacing: '.04em' }}>{eligible ? 'ELIGIBLE' : 'IN PROGRESS'}</span>
      </div>
      <div style={{ display: 'grid' }}>
        {requirements.map(({ label, value, detail, complete, Icon, color }, index) => <article key={label} style={{ minHeight: 62, display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: index < requirements.length - 1 ? '1px solid rgba(255,255,255,.10)' : 'none' }}>
          <span aria-hidden="true" style={{ width: 34, height: 34, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 11, color, background: 'rgba(255,255,255,.06)' }}><Icon size={18} strokeWidth={2.2} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: 'rgba(255,255,255,.92)', fontSize: 12, lineHeight: 1.2, fontWeight: 850 }}>{label}</div>
            <div style={{ marginTop: 3, color: complete ? '#fff' : 'rgba(255,255,255,.62)', fontSize: 11, lineHeight: 1.2, fontWeight: 750 }}>{value}</div>
            <div style={{ marginTop: 3, color: 'rgba(255,255,255,.42)', fontSize: 9, lineHeight: 1.3 }}>{detail}</div>
          </div>
          {complete ? <CheckCircle2 aria-label="Complete" size={19} color="#20D987" /> : <Circle aria-label="Incomplete" size={19} color="rgba(255,255,255,.28)" />}
        </article>)}
      </div>
    </section>
  );
}

export default function AdWatchContestSection({ highlighted = false, contestPeriod = 'weekly' }: { highlighted?: boolean; contestPeriod?: 'weekly' | 'monthly' }) {
  const { user } = useAuth() as any;
  const isWeekly = contestPeriod === 'weekly';
  const contestEndpoint = isWeekly ? '/api/leaderboard/ad-watch-weekly' : '/api/leaderboard/monthly';
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 0, refetchInterval: 15000 });
  const { data, isLoading, isError } = useQuery<AdContestData>({
    queryKey: [contestEndpoint, 'current'],
    queryFn: async () => {
      const response = await fetch(contestEndpoint, { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load ad watch contest');
      return response.json();
    },
    staleTime: 0,
    refetchInterval: 30000,
  });

  const endDateValue = data?.endDate || (isWeekly ? appSettings?.weeklyAdContestEndDate : appSettings?.monthlyContestEndDate) || null;
  const endDate = useMemo(() => {
    if (!endDateValue) return null;
    const date = new Date(endDateValue);
    return Number.isNaN(date.getTime()) ? null : date;
  }, [endDateValue]);
  const countdown = useCountdown(endDate);
  const topN = isWeekly ? 10 : Math.max(1, Math.min(1000, Number(data?.topN ?? appSettings?.monthlyContestTopUsers) || 10));
  const entriesByRank = new Map((data?.leaderboard || []).map((entry) => [entry.rank, entry]));
  const userRank = data?.userRank && data.contestActive ? data.userRank : null;
  const prizeAt = (rank: number) => data?.prizes?.[rank - 1] || '—';
  const prizePool = (data?.prizes || []).reduce((sum, prize) => sum + (Number(String(prize).replace(/[^0-9.]/g, '')) || 0), 0);
  const showPlayerList = !isLoading && !isError && !!data?.contestActive;

  return (
    <div id="ad-watch-contest" className="angular-contest" style={{ margin: '12px 16px 0', borderRadius: 20, scrollMarginTop: 'calc(var(--reset-timer-height, 28px) + 16px)', transition: 'box-shadow 250ms ease', boxShadow: highlighted ? '0 0 0 3px rgba(59,130,246,0.95), 0 0 26px rgba(37,99,235,0.55)' : 'none' }}>
      <section className="angular-contest-panel" aria-label="Contest countdown and prize pool" style={{ padding: 11, borderRadius: 18, background: 'linear-gradient(135deg, #263fd0 0%, #5034dc 100%)', boxShadow: '0 10px 22px rgba(61,55,200,0.22)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: '50%', background: 'rgba(255,255,255,0.18)', display: 'grid', placeItems: 'center', color: '#fff' }}><Trophy size={19} strokeWidth={2.2} /></span>
            <div style={{ color: '#fff', fontSize: 16, lineHeight: 1.1, fontWeight: 950 }}>{contestPeriod === 'monthly' ? 'Monthly contest' : 'Weekly contest'}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 9 }}>
          <div style={{ minWidth: 0 }}><div style={{ color: '#fff', fontSize: 12, fontWeight: 900 }}>Contest Ends In</div><div style={{ color: 'rgba(255,255,255,0.68)', fontSize: 9, fontWeight: 700, marginTop: 3 }}>{isWeekly ? 'Top 10 eligible players share $0.50' : 'Top 30 eligible players share $5.00'}</div></div>
          <div className="angular-contest-timer" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 3, flex: '0 0 58%' }}>
            {[['DAYS', countdown.d], ['HRS', countdown.h], ['MIN', countdown.m], ['SEC', countdown.s]].map(([label, value]) => <div key={String(label)} className="angular-contest-timer-cell" style={{ minWidth: 0, padding: '5px 2px', borderRadius: 8, background: 'rgba(255,255,255,0.2)', textAlign: 'center' }}><div style={{ color: '#fff', fontSize: 12, lineHeight: 1, fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{String(value).padStart(2, '0')}</div><div style={{ color: 'rgba(255,255,255,0.72)', fontSize: 6, fontWeight: 800, marginTop: 3 }}>{label}</div></div>)}
          </div>
        </div>
        <div style={{ color: 'rgba(255,255,255,0.92)', fontSize: 12, fontWeight: 750, marginBottom: 2 }}>Prize pool</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 9 }}>
          <span aria-hidden="true" style={{ width: 30, height: 30, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', color: '#fff', background: '#12a993', border: '2px solid rgba(255,255,255,0.28)' }}><CircleDollarSign size={18} strokeWidth={2.4} /></span>
          <strong style={{ color: '#FFC928', fontSize: 34, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.045em', fontVariantNumeric: 'tabular-nums' }}>{isLoading ? '—' : `$${prizePool.toFixed(2)}`}</strong>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {[1, 2, 3].map((rank) => <div key={rank} style={{ minWidth: 0, padding: '6px 3px', borderRadius: 12, border: `1px solid ${rank === 2 ? 'rgba(255,255,255,0.72)' : 'rgba(255,200,40,0.92)'}`, background: 'rgba(255,255,255,0.1)', textAlign: 'center' }}>
            <div style={{ color: '#fff', fontSize: 10, fontWeight: 850 }}>{rank}{rank === 1 ? 'st' : rank === 2 ? 'nd' : 'rd'}</div>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 3, marginTop: 3, color: '#FFC928', fontSize: 12, lineHeight: 1, fontWeight: 950, whiteSpace: 'nowrap' }}><CircleDollarSign size={14} color="#5eead4" />{prizeAt(rank)}</div>
          </div>)}
        </div>

        {isLoading ? <div style={{ padding: '20px 0 8px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Loading ad watch contest…</div>
          : isError ? <div style={{ padding: '20px 6px 8px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Unable to load the ad watch contest. Tap refresh to try again.</div>
            : !data?.contestActive ? <div style={{ padding: '20px 6px 8px', textAlign: 'center' }}><LockKeyhole size={30} style={{ margin: '0 auto 8px', color: 'rgba(255,255,255,0.52)' }} /><p style={{ margin: '0 0 5px', color: 'rgba(255,255,255,0.65)', fontSize: 14, fontWeight: 800 }}>Contest Not Active</p><p style={{ margin: 0, color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>{isWeekly ? 'The next weekly contest starts automatically.' : 'Admin will start the next Ad Watch Contest soon.'}</p></div>
              : <div className="angular-contest-stats" style={{ marginTop: 8, padding: 7, borderRadius: 10, background: 'rgba(255,255,255,0.045)', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                {[['Your Rank', userRank ? rankLabel(userRank.rank) : '—'], ['Earned', `$${Number(data?.userEarningsUsd ?? userRank?.weeklyEarningsUsd ?? 0).toFixed(4)}`], ['Prize Pool', `$${prizePool.toFixed(2)}`]].map(([label, value]) => <div key={label} style={{ minWidth: 0 }}><p style={{ margin: 0, fontSize: 8, color: 'rgba(255,255,255,0.4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</p><p style={{ margin: '4px 0 0', fontSize: 11, fontWeight: 900, color: label === 'Prize Pool' ? '#FFC928' : '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</p></div>)}
              </div>}
      </section>

      {isWeekly && (data?.sponsorship?.sponsor || hasPendingSponsorship('weekly')) && <Suspense fallback={null}><ContestSponsorshipCard contestType="weekly" sponsorship={data?.sponsorship} hideNewOffer /></Suspense>}
      {isWeekly ? <WeeklyContestGuide /> : <MonthlyContestGuide />}
      {isWeekly ? (data?.userProgress && <WeeklyEligibilityCard progress={data.userProgress} />) : (data?.userProgress && <MonthlyEligibilityCard progress={data.userProgress} />)}
      {showPlayerList && <><AdPodium entriesByRank={entriesByRank} prizeAt={prizeAt} contestPeriod={contestPeriod} /><div aria-label="Ad watch contest rankings" style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 10 }}>
        {Array.from({ length: Math.max(0, topN - 3) }, (_, index) => index + 4).map((rank) => <AdParticipant key={rank} rank={rank} entry={entriesByRank.get(rank) || null} prize={prizeAt(rank)} currentUserId={user?.id} contestPeriod={contestPeriod} />)}
        {!data?.leaderboard?.length && <p style={{ margin: '2px 0 0', textAlign: 'center', color: 'rgba(255,255,255,0.38)', fontSize: 11 }}>{isWeekly ? 'Complete daily quests to qualify for the weekly contest.' : 'Earn at least $0.5000 and add a Telegram username to qualify.'}</p>}
      </div></>}

    </div>
  );
}
