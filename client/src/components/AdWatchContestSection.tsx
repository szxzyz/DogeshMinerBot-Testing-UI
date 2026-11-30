import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, Medal, Trophy } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import ContestSponsorshipCard, { type ContestSponsorInfo } from '@/components/ContestSponsorshipCard';

interface AdEntry {
  userId: string;
  username: string | null;
  firstName: string | null;
  avatarUrl?: string | null;
  weeklyStars: number;
  rank: number;
  eligible?: boolean;
}

interface AdContestData {
  leaderboard: AdEntry[];
  userRank: { rank: number; weeklyStars: number; eligible?: boolean } | null;
  userGold: number;
  userStars: number;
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

function AdParticipant({ rank, entry, prize, currentUserId }: {
  rank: number;
  entry: AdEntry | null;
  prize: string;
  currentUserId?: string | number;
}) {
  const name = entry?.firstName || entry?.username || `User ${rank}`;
  const username = entry?.username ? `@${entry.username.replace(/^@/, '')}` : '@username';
  const isMe = !!entry && String(entry.userId) === String(currentUserId);
  const adsWatched = entry?.weeklyStars ?? 0;

  return (
    <article style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: 'var(--giveaway-card-surface)', marginBottom: 0, border: isMe ? '1px solid rgba(59,130,246,0.6)' : 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 12px' }}>
        <div className="angular-contest-list-avatar" style={{ width: 39, height: 39, borderRadius: 11, flexShrink: 0, overflow: 'hidden', background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {entry?.avatarUrl ? <img src={entry.avatarUrl} alt={name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span style={{ fontSize: 13, fontWeight: 900, color: 'rgba(255,255,255,0.75)' }}>{entry ? name.slice(0, 2).toUpperCase() : '—'}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.2, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? name : '—'}{entry?.eligible && <span title="Qualified" style={{ marginLeft: 4, color: '#86efac' }}>✓</span>}{isMe && <span style={{ marginLeft: 5, fontSize: 9, color: '#60a5fa' }}>You</span>}</p>
          <p style={{ margin: '3px 0 0', fontSize: 10, lineHeight: 1.2, color: 'rgba(255,255,255,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? username : '—'}</p>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <p style={{ margin: 0, fontSize: 9, color: 'rgba(255,255,255,0.35)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Ads Watched</p>
          <p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 900, color: '#fff' }}>{entry ? adsWatched.toLocaleString() : '—'}</p>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 12px 11px' }}>
        <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Rank {rankLabel(rank)}</span>
        <span style={{ fontSize: 13, fontWeight: 900, color: '#fff' }}>{entry ? prize : '—'}</span>
      </div>
    </article>
  );
}

function AdPodium({ entriesByRank, prizeAt }: { entriesByRank: Map<number, AdEntry>; prizeAt: (rank: number) => string }) {
  const podium = [2, 1, 3];
  return <div className="angular-podium" aria-label="Top 3 weekly ad watchers" style={{ display: 'grid', gridTemplateColumns: '1fr 1.12fr 1fr', alignItems: 'end', gap: 7, marginTop: 10 }}>
    {podium.map((rank) => {
      const entry = entriesByRank.get(rank);
      const name = entry?.firstName || entry?.username || `User ${rank}`;
      const isWinner = rank === 1;
      return <div key={rank} style={{ minWidth: 0, height: isWinner ? 166 : rank === 2 ? 145 : 138, padding: '12px 6px 10px', borderRadius: 16, background: isWinner ? 'linear-gradient(180deg, rgba(94,72,18,0.75), rgba(48,36,12,0.92))' : 'var(--giveaway-card-surface)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box' }}>
        <span className="angular-contest-icon" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', color: isWinner ? '#f5d77a' : 'rgba(255,255,255,0.55)', background: 'rgba(255,255,255,0.06)' }}>{(() => { const RankIcon = rank === 1 ? Trophy : rank === 2 ? Medal : Award; return <RankIcon size={19} strokeWidth={2.2} />; })()}</span>
        <div className="angular-contest-avatar" style={{ width: isWinner ? 52 : 44, height: isWinner ? 52 : 44, borderRadius: '50%', overflow: 'hidden', background: 'rgba(255,255,255,0.1)', display: 'grid', placeItems: 'center', color: '#fff', fontSize: 14, fontWeight: 900 }}>
          {entry?.avatarUrl ? <img src={entry.avatarUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (entry ? name.slice(0, 2).toUpperCase() : '—')}
        </div>
        <div style={{ width: '100%', textAlign: 'center', minWidth: 0 }}><div style={{ color: '#fff', fontSize: 11, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry ? name : '—'}</div><div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 700, marginTop: 3 }}>{entry ? `${entry.weeklyStars.toLocaleString()} Ads` : '—'}</div></div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: isWinner ? '#f5d77a' : '#fff', fontSize: 11, fontWeight: 900 }}>{entry ? prizeAt(rank) : '—'}</div>
      </div>;
    })}
  </div>;
}

export default function AdWatchContestSection({ highlighted = false }: { highlighted?: boolean }) {
  const { user } = useAuth() as any;
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 0, refetchInterval: 15000 });
  const { data, isLoading, isError } = useQuery<AdContestData>({
    queryKey: ['/api/leaderboard/weekly', 'current'],
    queryFn: async () => {
      const response = await fetch('/api/leaderboard/weekly', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load ad watch contest');
      return response.json();
    },
    staleTime: 0,
    refetchInterval: 30000,
  });

  const endDateValue = data?.endDate || appSettings?.monthlyContestEndDate || null;
  const endDate = useMemo(() => {
    if (!endDateValue) return null;
    const date = new Date(endDateValue);
    return Number.isNaN(date.getTime()) ? null : date;
  }, [endDateValue]);
  const countdown = useCountdown(endDate);
  const topN = Math.max(1, Math.min(50, Number(data?.topN ?? appSettings?.monthlyContestTopUsers) || 10));
  const entriesByRank = new Map((data?.leaderboard || []).map((entry) => [entry.rank, entry]));
  const userRank = data?.userRank && data.contestActive ? data.userRank : null;
  const prizeAt = (rank: number) => data?.prizes?.[rank - 1] || '—';
  const showPlayerList = !isLoading && !isError && !!data?.contestActive;

  return (
    <div id="ad-watch-contest" className="angular-contest" style={{ margin: '12px 16px 0', borderRadius: 20, scrollMarginTop: 'calc(var(--reset-timer-height, 28px) + 16px)', transition: 'box-shadow 250ms ease', boxShadow: highlighted ? '0 0 0 3px rgba(59,130,246,0.95), 0 0 26px rgba(37,99,235,0.55)' : 'none' }}>
      <section className="angular-contest-panel" aria-label="Weekly contest countdown" style={{ padding: 12, borderRadius: 18, background: SURFACE, boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ minWidth: 0 }}><div style={{ color: '#fff', fontSize: 15, fontWeight: 900 }}>Weekly Ads Contest</div><div style={{ color: 'rgba(255,255,255,0.52)', fontSize: 11, fontWeight: 700, marginTop: 5 }}>Ends in</div></div>
          <div className="angular-contest-timer" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, flex: '0 0 57%' }}>
            {[['DAYS', countdown.d], ['HRS', countdown.h], ['MIN', countdown.m], ['SEC', countdown.s]].map(([label, value]) => <div key={String(label)} className="angular-contest-timer-cell" style={{ minWidth: 0, padding: '7px 3px', borderRadius: 10, background: 'rgba(255,255,255,0.12)', textAlign: 'center' }}><div style={{ color: '#fff', fontSize: 16, lineHeight: 1, fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{String(value).padStart(2, '0')}</div><div style={{ color: 'rgba(255,255,255,0.55)', fontSize: 7, fontWeight: 800, marginTop: 4 }}>{label}</div></div>)}
          </div>
        </div>

        {isLoading ? <div style={{ padding: '20px 0 8px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Loading ad watch contest…</div>
          : isError ? <div style={{ padding: '20px 6px 8px', textAlign: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>Unable to load the ad watch contest. Tap refresh to try again.</div>
            : !data?.contestActive ? <div style={{ padding: '20px 6px 8px', textAlign: 'center' }}><div style={{ fontSize: 34, marginBottom: 8 }}>🔒</div><p style={{ margin: '0 0 5px', color: 'rgba(255,255,255,0.65)', fontSize: 14, fontWeight: 800 }}>Contest Not Active</p><p style={{ margin: 0, color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>Admin will start the next Ad Watch Contest soon.</p></div>
              : <><div style={{ marginTop: 12, padding: 11, borderRadius: 12, background: 'rgba(255,255,255,0.045)', color: 'rgba(255,255,255,0.78)', fontSize: 11, lineHeight: 1.55 }}><strong style={{ color: '#fff' }}>How the contest works</strong><div>1. Complete your daily ad tasks and earn contest progress.</div><div>2. To qualify: set a Telegram username and invite at least one active friend during this contest.</div><div>3. When the timer ends, the top 10 eligible players share the $0.50 prize pool. Higher ad earnings mean a higher place.</div><div style={{ marginTop: 5, color: '#86efac' }}>{userRank?.eligible ? '✓ You qualify for the contest.' : 'Your account must have a Telegram username and one active invited friend to qualify.'}</div></div><div style={{ marginTop: 9, padding: 11, borderRadius: 12, background: 'rgba(255,255,255,0.045)' }}><strong style={{ display: 'block', color: '#fff', fontSize: 11, marginBottom: 7 }}>Prizes by place · credited automatically to your USD balance</strong><div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '4px 10px', color: 'rgba(255,255,255,0.75)', fontSize: 11 }}>{['1st — $0.20','2nd — $0.10','3rd — $0.06','4th — $0.04','5th — $0.03','6th–7th — $0.02 each','8th–10th — $0.01 each'].map((item) => <div key={item}>{item}</div>)}</div></div><div className="angular-contest-stats" style={{ marginTop: 10, padding: 10, borderRadius: 12, background: 'rgba(255,255,255,0.045)', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                {[['Your Rank', userRank ? rankLabel(userRank.rank) : '—'], ['Ads Watched', (data?.userStars || userRank?.weeklyStars || 0).toLocaleString()], ['Potential Reward', userRank?.eligible ? prizeAt(userRank.rank) : '—']].map(([label, value]) => <div key={label} style={{ minWidth: 0 }}><p style={{ margin: 0, fontSize: 8, color: 'rgba(255,255,255,0.4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</p><p style={{ margin: '4px 0 0', fontSize: 11, fontWeight: 900, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</p></div>)}
              </div></>}
      </section>

      <ContestSponsorshipCard contestType="weekly" sponsorship={data?.sponsorship} hideNewOffer />

      {showPlayerList && <><AdPodium entriesByRank={entriesByRank} prizeAt={prizeAt} /><div aria-label="Ad watch contest rankings" style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 10 }}>
        {Array.from({ length: Math.max(0, topN - 3) }, (_, index) => index + 4).map((rank) => <AdParticipant key={rank} rank={rank} entry={entriesByRank.get(rank) || null} prize={prizeAt(rank)} currentUserId={user?.id} />)}
        {!data?.leaderboard?.length && <p style={{ margin: '2px 0 0', textAlign: 'center', color: 'rgba(255,255,255,0.38)', fontSize: 11 }}>Watch ads to earn stars and climb!</p>}
      </div></>}
    </div>
  );
}
