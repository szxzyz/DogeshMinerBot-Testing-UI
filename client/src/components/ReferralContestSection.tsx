import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, ArrowRight, ChevronDown, ChevronUp, CircleDollarSign, FileText, Medal, Trophy } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import type { ContestSponsorInfo } from '@/components/ContestSponsorshipCard';
import { useLocation } from 'wouter';
import { MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD, REFERRAL_CONTEST_FRIEND_MIN_EARNINGS_USD, REFERRAL_CONTEST_MIN_ACTIVE_FRIENDS, REFERRAL_CONTEST_FRIEND_MIN_ACTIVE_DAYS } from '@shared/constants';

const ContestSponsorshipCard = lazy(() => import('@/components/ContestSponsorshipCard'));

const CONTEST_ACCENT = '#7565EA';
const CONTEST_GRADIENT = 'linear-gradient(135deg, #263fd0 0%, #5034dc 100%)';
const CONTEST_CTA_GRADIENT = 'linear-gradient(90deg, #4936D5, #5B48E8)';

function hasPendingSponsorship(contestType: 'weekly' | 'referral') {
  try {
    return typeof window !== 'undefined' && !!window.sessionStorage.getItem(`cloverbounty-sponsor-${contestType}`);
  } catch {
    return false;
  }
}

interface ReferralEntry {
  userId: string;
  username: string | null;
  firstName: string | null;
  avatarUrl?: string | null;
  referralCount: number;
  qualifyingActiveFriends: number;
  referralCommissionUsd: string;
  rank: number;
}

interface ReferralContestData {
  leaderboard: ReferralEntry[];
  userRank: { rank: number; referralCount: number; qualifyingActiveFriends?: number; referralCommissionUsd?: string } | null;
  userProgress?: { qualifyingActiveFriends: number; requiredActiveFriends: number; referralCommissionUsd: string; eligible: boolean } | null;
  contestActive: boolean;
  topN: number;
  prizes: string[];
  startDate: string | null;
  endDate: string | null;
  sponsorship?: ContestSponsorInfo;
}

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

function ReferralParticipant({ rank, entry, prize, currentUserId }: {
  rank: number;
  entry: ReferralEntry | null;
  prize: string;
  currentUserId?: string | number;
}) {
  const name = entry?.firstName || entry?.username || `User ${rank}`;
  const username = entry?.username ? `@${entry.username.replace(/^@/, '')}` : '@username';
  const isMe = !!entry && String(entry.userId) === String(currentUserId);
  const commissionUsd = Number(entry?.referralCommissionUsd || 0);
  const qualifyingFriends = entry?.qualifyingActiveFriends ?? entry?.referralCount ?? 0;

  return (
    <article style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: 'var(--giveaway-card-surface)', marginBottom: 0, border: isMe ? '1px solid rgba(59,130,246,0.6)' : 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 12px' }}>
        <div className="angular-contest-list-avatar" style={{ width: 39, height: 39, borderRadius: 11, flexShrink: 0, overflow: 'hidden', background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {entry?.avatarUrl ? <img src={entry.avatarUrl} alt={name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span style={{ fontSize: 13, fontWeight: 900, color: 'rgba(255,255,255,0.75)' }}>{entry ? name.slice(0, 2).toUpperCase() : '—'}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.2, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? name : '—'}{isMe && <span style={{ marginLeft: 5, fontSize: 9, color: CONTEST_ACCENT }}>You</span>}</p>
          <p style={{ margin: '3px 0 0', fontSize: 10, lineHeight: 1.2, color: 'rgba(255,255,255,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? username : '—'}</p>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <p style={{ margin: 0, fontSize: 9, color: 'rgba(255,255,255,0.35)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Invite Bonus</p>
          <p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 900, color: '#fff' }}>{entry ? `$${commissionUsd.toFixed(4)}` : '—'}</p>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 12px 11px' }}>
        <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Rank {rankLabel(rank)}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 900, color: '#fff' }}>{entry ? <><CircleDollarSign size={15} color="#20D987" strokeWidth={2.6} />{prize}</> : '—'}</span>
      </div>
    </article>
  );
}

function ReferralPodium({ entriesByRank, prizeAt }: { entriesByRank: Map<number, ReferralEntry>; prizeAt: (rank: number) => string }) {
  const podium = [2, 1, 3];
  return <div className="angular-podium" aria-label="Top 3 referral contest leaders" style={{ display: 'grid', gridTemplateColumns: '1fr 1.12fr 1fr', alignItems: 'end', gap: 7, marginTop: 10 }}>
    {podium.map((rank) => {
      const entry = entriesByRank.get(rank);
      const name = entry?.firstName || entry?.username || `User ${rank}`;
      const isWinner = rank === 1;
      return <div key={rank} style={{ minWidth: 0, height: isWinner ? 166 : rank === 2 ? 145 : 138, padding: '12px 6px 10px', borderRadius: 16, background: isWinner ? 'linear-gradient(180deg, rgba(94,72,18,0.75), rgba(48,36,12,0.92))' : 'var(--giveaway-card-surface)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box' }}>
        <span className="angular-contest-icon" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', color: isWinner ? '#f5d77a' : 'rgba(255,255,255,0.55)', background: 'rgba(255,255,255,0.06)' }}>{(() => { const RankIcon = rank === 1 ? Trophy : rank === 2 ? Medal : Award; return <RankIcon size={19} strokeWidth={2.2} />; })()}</span>
        <div className="angular-contest-avatar" style={{ width: isWinner ? 52 : 44, height: isWinner ? 52 : 44, borderRadius: '50%', overflow: 'hidden', background: 'rgba(255,255,255,0.1)', display: 'grid', placeItems: 'center', color: '#fff', fontSize: 14, fontWeight: 900 }}>{entry?.avatarUrl ? <img src={entry.avatarUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (entry ? name.slice(0, 2).toUpperCase() : '—')}</div>
        <div style={{ width: '100%', textAlign: 'center', minWidth: 0 }}><div style={{ color: '#fff', fontSize: 11, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? name : '—'}</div><div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 700, marginTop: 3 }}>{entry ? `$${Number(entry.referralCommissionUsd || 0).toFixed(4)} invite bonus` : '—'}</div></div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: isWinner ? '#f5d77a' : '#fff', fontSize: 11, fontWeight: 900 }}>{entry ? <><CircleDollarSign size={14} color="#20D987" strokeWidth={2.6} />{prizeAt(rank)}</> : '—'}</div>
      </div>;
    })}
  </div>;
}

function ReferralContestGuide({ onInvite }: { onInvite: () => void }) {
  const [open, setOpen] = useState(false);
  const steps = [
    ['Invite your friends', 'Share your link from the Invite tab.'],
    ['Earn commission from your friends', 'When your invited friend becomes active, the existing invite-activation bonus credited to you counts as your contest commission. The more bonus you earn this month, the higher your place.'],
    ['Qualify with active friends', `Have at least ${REFERRAL_CONTEST_MIN_ACTIVE_FRIENDS} active friends. Each needs a Telegram username, at least $${REFERRAL_CONTEST_FRIEND_MIN_EARNINGS_USD} earned, and activity on ${REFERRAL_CONTEST_FRIEND_MIN_ACTIVE_DAYS}+ distinct days.`],
    ['Top 20 share $10.00', 'At the end of the month, the 20 highest-earning eligible referrers share the pool. 1st place gets $3.00; prizes are credited automatically.'],
  ];
  const prizeRows = [
    { place: '1', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[0] },
    { place: '2', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[1] },
    { place: '3', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[2] },
    { place: '4', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[3] },
    { place: '5', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[4] },
    { place: '6', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[5] },
    { place: '7', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[6] },
    { place: '8', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[7] },
    { place: '9–10', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[8] },
    { place: '11–12', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[10] },
    { place: '13–20', amount: MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD[12] },
  ];

  return <section aria-label="Referral contest guide" style={{ marginTop: 12, color: '#fff' }}>
    <div className="weekly-how-card" style={{ padding: '3px 12px', borderRadius: 20, background: '#15131F', color: '#fff' }}>
      <button type="button" aria-expanded={open} aria-controls="referral-contest-how-details" onClick={() => setOpen((value) => !value)} style={{ width: '100%', minHeight: 58, display: 'flex', alignItems: 'center', gap: 11, padding: '8px 0', border: 0, background: 'transparent', color: '#fff', textAlign: 'left', cursor: 'pointer' }}>
        <span aria-hidden="true" style={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 12, color: '#fff', background: 'linear-gradient(135deg, #4936D5, #5B48E8)' }}><FileText size={19} /></span>
        <span style={{ flex: 1, fontSize: 15, lineHeight: 1.2, fontWeight: 950 }}>How it works</span>
        {open ? <ChevronUp size={19} color="rgba(255,255,255,.72)" /> : <ChevronDown size={19} color="rgba(255,255,255,.72)" />}
      </button>
      {open && <div id="referral-contest-how-details" style={{ paddingBottom: 14, color: '#fff' }}>
        <div style={{ display: 'grid' }}>
          {steps.map(([title, description], index) => <article key={title} style={{ minHeight: 62, display: 'flex', alignItems: 'center', gap: 11, padding: '9px 0', borderBottom: index < steps.length - 1 ? '1px solid rgba(255,255,255,.10)' : 'none' }}>
            <span aria-hidden="true" style={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 12, background: 'rgba(117,101,234,.20)', color: '#C6BCFF', fontSize: 14, fontWeight: 900 }}>{index + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 style={{ margin: 0, color: 'rgba(255,255,255,.94)', fontSize: 13, lineHeight: 1.2, fontWeight: 850 }}>{title}</h3>
              <p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,.58)', fontSize: 11, lineHeight: 1.4 }}>{description}</p>
            </div>
          </article>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 14 }}>
          {prizeRows.map(({ place, amount }) => <div key={place} style={{ minHeight: 68, boxSizing: 'border-box', padding: '9px 5px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 12, background: '#101015', textAlign: 'center' }}>
            <span style={{ color: 'rgba(255,255,255,.55)', fontSize: 11, lineHeight: 1.1, fontWeight: 700 }}>Place {place}</span>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#fff', fontSize: 19, lineHeight: 1, fontWeight: 900 }}><CircleDollarSign size={19} color="#20D987" strokeWidth={2.6} />${amount}</strong>
          </div>)}
        </div>
        <p style={{ margin: '14px 0 0', color: 'rgba(255,255,255,.58)', fontSize: 12, lineHeight: 1.4, textAlign: 'center' }}>Prizes by place. They are added to your balance automatically.</p>
        <button type="button" onClick={onInvite} className="angular-cut-control" style={{ width: '100%', minHeight: 42, marginTop: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: '1px solid rgba(216,180,254,0.28)', color: '#fff', background: CONTEST_CTA_GRADIENT, fontSize: 12, fontWeight: 900, cursor: 'pointer' }}>
          Invite friends <ArrowRight size={15} strokeWidth={2.5} />
        </button>
      </div>}
    </div>
  </section>;
}

export default function ReferralContestSection({ highlighted = false }: { highlighted?: boolean }) {
  const [, setLocation] = useLocation();
  const { user } = useAuth() as any;
  const { data, isLoading, isError } = useQuery<ReferralContestData>({
    queryKey: ['/api/leaderboard/referral'],
    queryFn: async () => {
      const response = await fetch('/api/leaderboard/referral', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load referral contest');
      return response.json();
    },
    staleTime: 0,
    refetchInterval: 30000,
  });

  const endDate = useMemo(() => {
    if (!data?.endDate) return null;
    const date = new Date(data.endDate);
    return Number.isNaN(date.getTime()) ? null : date;
  }, [data?.endDate]);
  const countdown = useCountdown(endDate);
  const topN = MONTHLY_REFERRAL_CONTEST_PRIZE_AMOUNTS_USD.length;
  const entriesByRank = new Map((data?.leaderboard || []).map((entry) => [entry.rank, entry]));
  const userRank = data?.userRank && data.contestActive ? data.userRank : null;
  const prizeAt = (rank: number) => data?.prizes?.[rank - 1] || '—';
  const prizePool = (data?.prizes || []).reduce((sum, prize) => sum + (Number(String(prize).replace(/[^0-9.]/g, '')) || 0), 0);
  const showPlayerList = !isLoading && !isError && !!data?.contestActive;

  return (
    <div id="referral-contest" className="angular-contest" style={{ margin: '12px 16px 0', borderRadius: 20, scrollMarginTop: 'calc(var(--reset-timer-height, 28px) + 16px)', transition: 'box-shadow 250ms ease', boxShadow: highlighted ? '0 0 0 3px rgba(59,130,246,0.95), 0 0 26px rgba(37,99,235,0.55)' : 'none' }}>
      <section className="angular-contest-panel" aria-label="Referral contest countdown" style={{ padding: 11, borderRadius: 18, background: CONTEST_GRADIENT, boxShadow: '0 10px 22px rgba(61,55,200,0.22)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: '50%', background: 'rgba(255,255,255,0.18)', display: 'grid', placeItems: 'center', fontSize: 18 }}>🏆</span>
            <div style={{ color: '#fff', fontSize: 16, lineHeight: 1.1, fontWeight: 950 }}>Monthly Referral Contest</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 9 }}>
          <div style={{ minWidth: 0 }}><div style={{ color: '#fff', fontSize: 12, fontWeight: 900 }}>Contest Ends In</div><div style={{ color: 'rgba(255,255,255,0.68)', fontSize: 9, fontWeight: 700, marginTop: 3 }}>Top 20 eligible players share $10.00</div></div>
          <div className="angular-contest-timer" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 3, flex: '0 0 58%' }}>
            {[['DAYS', countdown.d], ['HRS', countdown.h], ['MIN', countdown.m], ['SEC', countdown.s]].map(([label, value]) => <div key={String(label)} className="angular-contest-timer-cell" style={{ minWidth: 0, padding: '5px 2px', borderRadius: 8, background: 'rgba(255,255,255,0.2)', textAlign: 'center' }}><div style={{ color: '#fff', fontSize: 12, lineHeight: 1, fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{String(value).padStart(2, '0')}</div><div style={{ color: 'rgba(255,255,255,0.72)', fontSize: 6, fontWeight: 800, marginTop: 3 }}>{label}</div></div>)}
          </div>
        </div>
        <div style={{ color: 'rgba(255,255,255,0.92)', fontSize: 12, fontWeight: 750, marginBottom: 2 }}>Prize pool</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 9 }}>
          <span aria-hidden="true" style={{ width: 30, height: 30, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', color: '#fff', background: '#12a993', border: '2px solid rgba(255,255,255,0.28)', fontSize: 16, fontWeight: 900 }}>₮</span>
          <strong style={{ color: '#FFC928', fontSize: 34, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.045em', fontVariantNumeric: 'tabular-nums' }}>{isLoading ? '—' : `$${prizePool.toFixed(2)}`}</strong>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {[1, 2, 3].map((rank) => <div key={rank} style={{ minWidth: 0, padding: '6px 3px', borderRadius: 12, border: `1px solid ${rank === 2 ? 'rgba(255,255,255,0.72)' : 'rgba(255,200,40,0.92)'}`, background: 'rgba(255,255,255,0.1)', textAlign: 'center' }}>
            <div style={{ color: '#fff', fontSize: 10, fontWeight: 850 }}>{rank}{rank === 1 ? 'st' : rank === 2 ? 'nd' : 'rd'}</div>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 3, marginTop: 3, color: '#FFC928', fontSize: 12, lineHeight: 1, fontWeight: 950, whiteSpace: 'nowrap' }}><CircleDollarSign size={14} color="#20D987" strokeWidth={2.6} />{prizeAt(rank)}</div>
          </div>)}
        </div>

        {isLoading ? <div style={{ padding: '20px 0 8px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Loading referral contest…</div>
          : isError ? <div style={{ padding: '20px 6px 8px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Unable to load the referral contest. Tap refresh to try again.</div>
            : !data?.contestActive ? <div style={{ padding: '20px 6px 8px', textAlign: 'center' }}><div style={{ fontSize: 34, marginBottom: 8 }}>🔒</div><p style={{ margin: '0 0 5px', color: 'rgba(255,255,255,0.65)', fontSize: 14, fontWeight: 800 }}>Contest Not Active</p><p style={{ margin: 0, color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>Admin will start the next Referral Contest soon.</p></div>
              : <div className="angular-contest-stats" style={{ marginTop: 8, padding: 7, borderRadius: 10, background: 'rgba(255,255,255,0.045)', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                {[
                  ['Your Rank', userRank ? rankLabel(userRank.rank) : '—'],
                  ['Invite Bonus Earned', `$${Number(userRank?.referralCommissionUsd ?? data?.userProgress?.referralCommissionUsd ?? 0).toFixed(4)}`],
                  ['Active Friends', `${Number(userRank?.qualifyingActiveFriends ?? data?.userProgress?.qualifyingActiveFriends ?? 0)} / ${REFERRAL_CONTEST_MIN_ACTIVE_FRIENDS}`],
                ].map(([label, value]) => <div key={label} style={{ minWidth: 0 }}><p style={{ margin: 0, fontSize: 8, color: 'rgba(255,255,255,0.4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</p><p style={{ margin: '4px 0 0', fontSize: 11, fontWeight: 900, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</p></div>)}
              </div>}
      </section>

      {(data?.sponsorship?.sponsor || hasPendingSponsorship('referral')) && <Suspense fallback={null}><ContestSponsorshipCard contestType="referral" sponsorship={data?.sponsorship} hideNewOffer /></Suspense>}
      <ReferralContestGuide onInvite={() => setLocation('/affiliates')} />
      {data?.userProgress && data.contestActive && <section aria-label="Referral contest eligibility progress" style={{ marginTop: 10, padding: 12, borderRadius: 16, background: 'var(--giveaway-card-surface)', color: '#fff' }}><strong style={{ fontSize: 13 }}>Eligibility progress</strong><p style={{ margin: '5px 0 0', color: 'rgba(255,255,255,.65)', fontSize: 11 }}>Qualifying active friends: {data.userProgress.qualifyingActiveFriends} / {data.userProgress.requiredActiveFriends}. {data.userProgress.eligible ? 'You qualify for the contest.' : 'Each friend needs a username, $0.50 earned, and 3+ active days.'}</p></section>}
      {showPlayerList && <><ReferralPodium entriesByRank={entriesByRank} prizeAt={prizeAt} /><div aria-label="Referral contest rankings" style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 10 }}>
        {Array.from({ length: Math.max(0, topN - 3) }, (_, index) => index + 4).map((rank) => <ReferralParticipant key={rank} rank={rank} entry={entriesByRank.get(rank) || null} prize={prizeAt(rank)} currentUserId={user?.id} />)}
        {!data?.leaderboard?.length && <p style={{ margin: '2px 0 0', textAlign: 'center', color: 'rgba(255,255,255,0.38)', fontSize: 11 }}>Earn invite-activation bonuses and qualify with at least 3 active friends to appear on the leaderboard.</p>}
      </div></>}
    </div>
  );
}
