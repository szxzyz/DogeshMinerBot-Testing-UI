import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, ArrowRight, FileText, Medal, Trophy } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import type { ContestSponsorInfo } from '@/components/ContestSponsorshipCard';
import { useLocation } from 'wouter';

const ContestSponsorshipCard = lazy(() => import('@/components/ContestSponsorshipCard'));

// Referral gets a gold-forward identity so it stands apart from the
// ultramarine Weekly/Monthly contests while staying inside the four-color palette.
const GOLD = '#F9D601';
const GOLD_GRADIENT =
  'radial-gradient(ellipse at 88% -10%, rgba(249, 214, 1, 0.24), transparent 48%), linear-gradient(135deg, #3A3000 0%, #2A2408 54%, #211C05 100%)';
const GOLD_BADGE_GRADIENT = 'linear-gradient(145deg, #6E5C00, #C9AC00)';
const GOLD_CTA_GRADIENT = 'linear-gradient(90deg, #C9AC00, #F9D601)';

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
  rank: number;
}

interface ReferralContestData {
  leaderboard: ReferralEntry[];
  userRank: { rank: number; referralCount: number } | null;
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
  const referralCount = entry?.referralCount ?? 0;

  return (
    <article style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: 'var(--giveaway-card-surface)', marginBottom: 0, border: isMe ? '1px solid rgba(249, 214, 1,0.6)' : 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 10px' }}>
        <div className="angular-contest-list-avatar" style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, overflow: 'hidden', background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {entry?.avatarUrl ? <img src={entry.avatarUrl} alt={name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span style={{ fontSize: 13, fontWeight: 900, color: 'rgba(255,255,255,0.75)' }}>{entry ? name.slice(0, 2).toUpperCase() : '—'}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.2, fontWeight: 800, color: '#EFEFEF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? name : '—'}{isMe && <span style={{ marginLeft: 5, fontSize: 9, color: GOLD }}>You</span>}</p>
          <p style={{ margin: '3px 0 0', fontSize: 10, lineHeight: 1.2, color: 'rgba(255,255,255,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? username : '—'}</p>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <p style={{ margin: 0, fontSize: 9, color: 'rgba(255,255,255,0.35)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Invites</p>
          <p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 900, color: '#EFEFEF' }}>{entry ? referralCount.toLocaleString() : '—'}</p>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 10px 8px' }}>
        <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Rank {rankLabel(rank)}</span>
        <span style={{ fontSize: 13, fontWeight: 900, color: '#EFEFEF' }}>{entry ? prize : '—'}</span>
      </div>
    </article>
  );
}

function ReferralPodium({ entriesByRank, prizeAt }: { entriesByRank: Map<number, ReferralEntry>; prizeAt: (rank: number) => string }) {
  const podium = [2, 1, 3];
  return <div className="angular-podium" aria-label="Top 3 referral contest leaders" style={{ display: 'grid', gridTemplateColumns: '1fr 1.12fr 1fr', alignItems: 'end', gap: 6, marginTop: 8 }}>
    {podium.map((rank) => {
      const entry = entriesByRank.get(rank);
      const name = entry?.firstName || entry?.username || `User ${rank}`;
      const isWinner = rank === 1;
      return <div key={rank} style={{ minWidth: 0, height: isWinner ? 142 : rank === 2 ? 124 : 118, padding: '8px 5px', borderRadius: 14, background: isWinner ? 'linear-gradient(180deg, rgba(110, 92, 0,0.75), rgba(40, 35, 10,0.92))' : 'var(--giveaway-card-surface)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box' }}>
        <span className="angular-contest-icon" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', color: isWinner ? '#FFE45C' : 'rgba(255,255,255,0.55)', background: 'rgba(255,255,255,0.06)' }}>{(() => { const RankIcon = rank === 1 ? Trophy : rank === 2 ? Medal : Award; return <RankIcon size={19} strokeWidth={2.2} />; })()}</span>
        <div className="angular-contest-avatar" style={{ width: isWinner ? 52 : 44, height: isWinner ? 52 : 44, borderRadius: '50%', overflow: 'hidden', background: 'rgba(255,255,255,0.1)', display: 'grid', placeItems: 'center', color: '#EFEFEF', fontSize: 14, fontWeight: 900 }}>{entry?.avatarUrl ? <img src={entry.avatarUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (entry ? name.slice(0, 2).toUpperCase() : '—')}</div>
        <div style={{ width: '100%', textAlign: 'center', minWidth: 0 }}><div style={{ color: '#EFEFEF', fontSize: 11, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? name : '—'}</div><div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 700, marginTop: 3 }}>{entry ? `${entry.referralCount.toLocaleString()} Referrals` : '—'}</div></div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: isWinner ? '#FFE45C' : '#EFEFEF', fontSize: 11, fontWeight: 900 }}>{entry ? prizeAt(rank) : '—'}</div>
      </div>;
    })}
  </div>;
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
  const topN = Math.max(1, Math.min(1000, Number(data?.topN) || 10));
  const entriesByRank = new Map((data?.leaderboard || []).map((entry) => [entry.rank, entry]));
  const userRank = data?.userRank && data.contestActive ? data.userRank : null;
  const prizeAt = (rank: number) => data?.prizes?.[rank - 1] || '—';
  const prizePool = (data?.prizes || []).reduce((sum, prize) => sum + (Number(String(prize).replace(/[^0-9.]/g, '')) || 0), 0);
  const topThreeRewards = [prizeAt(1), prizeAt(2), prizeAt(3)];
  const rewardsSentence = topThreeRewards.every((prize) => prize !== '—')
    ? `${topThreeRewards[0]}, ${topThreeRewards[1]} and ${topThreeRewards[2]}`
    : 'USD rewards';
  const showPlayerList = !isLoading && !isError && !!data?.contestActive;

  return (
    <div id="referral-contest" className="angular-contest" style={{ margin: '12px 16px 0', borderRadius: 20, scrollMarginTop: 'calc(var(--reset-timer-height, 28px) + 16px)', transition: 'box-shadow 250ms ease', boxShadow: highlighted ? '0 0 0 3px rgba(249, 214, 1,0.95), 0 0 26px rgba(201, 172, 0,0.55)' : 'none' }}>
      <section className="angular-contest-panel" aria-label="Referral contest countdown" style={{ padding: 11, borderRadius: 18, background: GOLD_GRADIENT, border: '1px solid rgba(249, 214, 1,0.30)', boxShadow: '0 10px 22px rgba(15, 15, 15,0.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: '50%', background: 'rgba(255,255,255,0.18)', display: 'grid', placeItems: 'center', fontSize: 18 }}>🏆</span>
            <div style={{ color: '#EFEFEF', fontSize: 16, lineHeight: 1.1, fontWeight: 950 }}>Referral contest</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 9 }}>
          <div style={{ minWidth: 0 }}><div style={{ color: '#EFEFEF', fontSize: 12, fontWeight: 900 }}>Season Ends In</div><div style={{ color: 'rgba(255,255,255,0.68)', fontSize: 9, fontWeight: 700, marginTop: 3 }}>Top referrers win rewards</div></div>
          <div className="angular-contest-timer" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 3, flex: '0 0 58%' }}>
            {[['DAYS', countdown.d], ['HRS', countdown.h], ['MIN', countdown.m], ['SEC', countdown.s]].map(([label, value]) => <div key={String(label)} className="angular-contest-timer-cell" style={{ minWidth: 0, padding: '5px 2px', borderRadius: 8, background: 'rgba(255,255,255,0.2)', textAlign: 'center' }}><div style={{ color: '#EFEFEF', fontSize: 12, lineHeight: 1, fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{String(value).padStart(2, '0')}</div><div style={{ color: 'rgba(255,255,255,0.72)', fontSize: 6, fontWeight: 800, marginTop: 3 }}>{label}</div></div>)}
          </div>
        </div>
        <div style={{ color: 'rgba(255,255,255,0.92)', fontSize: 12, fontWeight: 750, marginBottom: 2 }}>Prize pool</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 9 }}>
          <span aria-hidden="true" style={{ width: 30, height: 30, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', color: '#171717', background: '#F9D601', border: '2px solid rgba(255,255,255,0.28)', fontSize: 16, fontWeight: 900 }}>₮</span>
          <strong style={{ color: '#F9D601', fontSize: 34, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.045em', fontVariantNumeric: 'tabular-nums' }}>{isLoading ? '—' : `$${prizePool.toFixed(2)}`}</strong>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {[1, 2, 3].map((rank) => <div key={rank} style={{ minWidth: 0, padding: '6px 3px', borderRadius: 12, border: `1px solid ${rank === 2 ? 'rgba(255,255,255,0.72)' : 'rgba(249, 214, 1,0.92)'}`, background: 'rgba(255,255,255,0.1)', textAlign: 'center' }}>
            <div style={{ color: '#EFEFEF', fontSize: 10, fontWeight: 850 }}>{rank}{rank === 1 ? 'st' : rank === 2 ? 'nd' : 'rd'}</div>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 3, marginTop: 3, color: '#F9D601', fontSize: 12, lineHeight: 1, fontWeight: 950, whiteSpace: 'nowrap' }}><span style={{ width: 14, height: 14, display: 'grid', placeItems: 'center', borderRadius: '50%', color: '#171717', background: '#F9D601', fontSize: 8 }}>₮</span>{prizeAt(rank)}</div>
          </div>)}
        </div>

        {isLoading ? <div style={{ padding: '20px 0 8px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Loading referral contest…</div>
          : isError ? <div style={{ padding: '20px 6px 8px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Unable to load the referral contest. Tap refresh to try again.</div>
            : !data?.contestActive ? <div style={{ padding: '20px 6px 8px', textAlign: 'center' }}><div style={{ fontSize: 34, marginBottom: 8 }}>🔒</div><p style={{ margin: '0 0 5px', color: 'rgba(255,255,255,0.65)', fontSize: 14, fontWeight: 800 }}>Contest Not Active</p><p style={{ margin: 0, color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>Admin will start the next Referral Contest soon.</p></div>
              : <div className="angular-contest-stats" style={{ marginTop: 8, padding: 7, borderRadius: 10, background: 'rgba(255,255,255,0.045)', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                {[
                  ['Your Rank', userRank ? rankLabel(userRank.rank) : '—'],
                  ['Friends Invited', (userRank?.referralCount ?? 0).toLocaleString()],
                  ['Potential Reward', userRank ? prizeAt(userRank.rank) : '—'],
                ].map(([label, value]) => <div key={label} style={{ minWidth: 0 }}><p style={{ margin: 0, fontSize: 8, color: 'rgba(255,255,255,0.4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</p><p style={{ margin: '4px 0 0', fontSize: 11, fontWeight: 900, color: '#EFEFEF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</p></div>)}
              </div>}
      </section>

      {(data?.sponsorship?.sponsor || hasPendingSponsorship('referral')) && <Suspense fallback={null}><ContestSponsorshipCard contestType="referral" sponsorship={data?.sponsorship} hideNewOffer /></Suspense>}

      {showPlayerList && <><ReferralPodium entriesByRank={entriesByRank} prizeAt={prizeAt} /><div aria-label="Referral contest rankings" style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 10 }}>
        {Array.from({ length: Math.max(0, topN - 3) }, (_, index) => index + 4).map((rank) => <ReferralParticipant key={rank} rank={rank} entry={entriesByRank.get(rank) || null} prize={prizeAt(rank)} currentUserId={user?.id} />)}
        {!data?.leaderboard?.length && <p style={{ margin: '2px 0 0', textAlign: 'center', color: 'rgba(255,255,255,0.38)', fontSize: 11 }}>Invite friends who complete the requirement to rank up!</p>}
      </div></>}
      <section className="angular-page-card withdraw-history" aria-labelledby="referral-how-it-works-title" style={{ marginTop: 12, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 18, background: 'var(--history-surface)', boxShadow: '0 8px 22px rgba(0,0,0,0.22)' }}>
        <div style={{ padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="angular-cut-control" aria-hidden="true" style={{ width: 40, height: 40, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#EFEFEF', background: 'linear-gradient(145deg, #C9AC00, #F9D601)', boxShadow: '0 4px 12px rgba(201, 172, 0,0.28)' }}><FileText size={21} strokeWidth={2.1} /></span>
            <div style={{ minWidth: 0 }}>
              <h2 id="referral-how-it-works-title" style={{ margin: 0, color: '#EFEFEF', fontSize: 17, lineHeight: 1.1, fontWeight: 900 }}>How it works</h2>
              <p style={{ margin: '3px 0 0', color: 'rgba(255,255,255,0.48)', fontSize: 11, lineHeight: 1.2 }}>Invite friends and compete for USD rewards</p>
            </div>
          </div>
        </div>
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          {[
            ['01', 'Invite friends', 'Share your referral link with friends during the contest.'],
            ['02', 'Earn verified referrals', 'Friends count after they complete the required activity.'],
            ['03', 'Win USD rewards', `The top 3 referrers receive ${rewardsSentence}, credited automatically when the contest ends.`],
          ].map(([number, title, description]) => <article key={number} style={{ minHeight: 62, display: 'flex', alignItems: 'center', gap: 11, padding: '10px 12px', borderBottom: '1px solid rgba(255,255,255,0.07)', boxSizing: 'border-box' }}>
            <span aria-hidden="true" style={{ width: 38, height: 38, display: 'grid', placeItems: 'center', flexShrink: 0, borderRadius: 12, color: '#171717', background: GOLD_BADGE_GRADIENT, fontSize: 12, fontWeight: 900 }}>{number}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: '#EFEFEF', fontSize: 13, lineHeight: 1.2, fontWeight: 800 }}>{title}</div>
              <div style={{ marginTop: 4, color: 'rgba(163, 163, 163,0.65)', fontSize: 10, lineHeight: 1.35 }}>{description}</div>
            </div>
          </article>)}
          <div style={{ padding: 12 }}>
            <button type="button" onClick={() => setLocation('/affiliates')} className="angular-cut-control" style={{ width: '100%', minHeight: 42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: '1px solid rgba(249, 214, 1,0.4)', color: '#171717', background: GOLD_CTA_GRADIENT, fontSize: 12, fontWeight: 900, cursor: 'pointer' }}>
              Invite friends <ArrowRight size={15} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
