import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Send, Users, CheckCircle2, Clock3, UserRoundPlus } from 'lucide-react';
import Layout from '@/components/Layout';
import { formatLargeSWAG } from '@/lib/utils';
import { showNotification } from '@/components/AppNotification';
import { useLanguage } from '@/hooks/useLanguage';

const FRIENDS_CARD_BACKGROUND = 'var(--giveaway-card-surface)';
const INVITE_BUTTON_BACKGROUND = 'linear-gradient(135deg, #2563eb, #3b82f6)';
const formatReward = (value: number) => Math.trunc(value).toLocaleString();
type FriendStatus = 'active' | 'pending';
type FriendTab = 'all' | FriendStatus;
interface ReferralFriend {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  totalAdsWatched: number;
  adsgramAdsWatched: number;
  status: FriendStatus;
  createdAt: string | null;
}
interface EarningsPoint { date: string; amount: number; }

function formatJoinDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function FriendCard({ friend }: { friend: ReferralFriend }) {
  const isActive = friend.status === 'active';
  const name = friend.displayName || friend.username || 'Unknown';
  return (
    <article style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: FRIENDS_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.04)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 12px' }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, overflow: 'hidden', background: '#2b2b2b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {friend.avatarUrl ? <img src={friend.avatarUrl} alt={name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span style={{ fontSize: 14, fontWeight: 900, color: 'rgba(255,255,255,0.7)' }}>{name.slice(0, 2).toUpperCase()}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.2, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</p>
          <p style={{ margin: '3px 0 0', fontSize: 10, lineHeight: 1.2, color: 'rgba(255,255,255,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{friend.username ? `@${friend.username.replace(/^@/, '')}` : 'Telegram user'}</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(48px, auto))', gap: 10, flexShrink: 0 }}>
          <div style={{ textAlign: 'right' }}><p style={{ margin: 0, fontSize: 9, color: 'rgba(255,255,255,0.4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Total Ads</p><p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 900, color: '#fff' }}>{friend.totalAdsWatched.toLocaleString()}</p></div>
          <div style={{ textAlign: 'right' }}><p style={{ margin: 0, fontSize: 9, color: '#fbbf24', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>AdsGram</p><p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 900, color: '#fff' }}>{friend.adsgramAdsWatched.toLocaleString()}</p></div>
        </div>
      </div>
      <div style={{ padding: '0 12px 12px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
        <div><p style={{ margin: '0 0 3px', fontSize: 9, color: 'rgba(255,255,255,0.3)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Joined</p><p style={{ margin: 0, fontSize: 12, fontWeight: 800, color: 'rgba(255,255,255,0.78)' }}>{formatJoinDate(friend.createdAt)}</p></div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 999, padding: '5px 9px', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: isActive ? '#86efac' : '#fcd34d', background: isActive ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)' }}>
          {isActive ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}{isActive ? 'Active' : 'Pending'}
        </span>
      </div>
    </article>
  );
}

function sumChart(points?: EarningsPoint[]) {
  // The API chart is denominated in USD-equivalent units (GEM / 100,000).
  return (points || []).reduce((sum, point) => sum + Number(point.amount || 0), 0) * 100000;
}

export default function Affiliates() {
  const { t } = useLanguage();
  const [isSharing, setIsSharing] = useState(false);
  const [friendTab, setFriendTab] = useState<FriendTab>('all');
  const preparedShareRef = useRef<Promise<any> | null>(null);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: botInfo } = useQuery<{ username: string }>({ queryKey: ['/api/bot-info'], retry: false, staleTime: 5 * 60 * 1000 });
  const { data: stats } = useQuery<any>({ queryKey: ['/api/referrals/stats'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], retry: false });
  const { data: weekEarnings } = useQuery<EarningsPoint[]>({
    queryKey: ['/api/referrals/earnings/chart', 'week'],
    queryFn: async () => { const response = await fetch('/api/referrals/earnings/chart?period=week', { credentials: 'include' }); if (!response.ok) throw new Error('Could not load weekly earnings'); return response.json(); },
    retry: false,
  });
  const { data: monthEarnings } = useQuery<EarningsPoint[]>({
    queryKey: ['/api/referrals/earnings/chart', 'month'],
    queryFn: async () => { const response = await fetch('/api/referrals/earnings/chart?period=month', { credentials: 'include' }); if (!response.ok) throw new Error('Could not load monthly earnings'); return response.json(); },
    retry: false,
  });
  const { data: referralData, isLoading: referralsLoading } = useQuery<{ referrals: ReferralFriend[] }>({
    queryKey: ['/api/referrals/my-referrals'],
    queryFn: async () => { const response = await fetch('/api/referrals/my-referrals', { credentials: 'include' }); if (!response.ok) throw new Error('Could not load referrals'); return response.json(); },
    staleTime: 15000,
    refetchInterval: 30000,
  });
  const commissionPercent = Math.max(0, Number(appSettings?.l1CommissionPercent ?? 5) || 0);
  const totalFriends = Number(stats?.totalInvites ?? 0);
  const activeFriends = Number(stats?.successfulInvites ?? 0);
  const totalEarned = Number(stats?.totalReferralBonusEarned || stats?.totalL1Earned || 0);
  // Pending referral rewards are credited automatically by the server, so nothing remains to claim here.
  const readyToCollect = 0;
  const referralLink = user?.referralCode ? `https://t.me/${botInfo?.username || ''}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}` : '';
  const friends = referralData?.referrals || [];
  const visibleFriends = useMemo(() => friendTab === 'all' ? friends : friends.filter((friend) => friend.status === friendTab), [friendTab, friends]);

  const prepareShareMessage = () => {
    if (!referralLink) return Promise.resolve(null);
    if (!preparedShareRef.current) preparedShareRef.current = fetch('/api/share/prepare-message', { method: 'POST', credentials: 'include' }).then((response) => response.json()).catch(() => null);
    return preparedShareRef.current;
  };
  useEffect(() => { preparedShareRef.current = null; if (referralLink) void prepareShareMessage(); }, [referralLink]);
  const inviteFriends = async () => {
    if (isSharing || !referralLink) return;
    setIsSharing(true);
    try {
      const data = await prepareShareMessage();
      const tgWebApp = (window as any).Telegram?.WebApp;
      if (data?.success && tgWebApp?.shareMessage) tgWebApp.shareMessage(data.messageId, () => undefined);
      else {
        const fallbackUrl = data?.fallbackUrl || `https://t.me/share/url?url=${encodeURIComponent(referralLink)}`;
        if (tgWebApp?.openTelegramLink) tgWebApp.openTelegramLink(fallbackUrl); else window.open(fallbackUrl, '_blank');
      }
    } finally { setIsSharing(false); }
  };
  const copyLink = async () => {
    if (!referralLink) return;
    try { await navigator.clipboard.writeText(referralLink); showNotification(t('link_copied'), 'success'); }
    catch { showNotification('Could not copy referral link', 'error'); }
  };

  return (
    <Layout>
      <main className="friends-page max-w-md mx-auto min-h-full px-4 pt-2 bg-black pb-24 text-white">
        <header style={{ margin: '0 4px 14px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 27, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>FRIENDS</h1>
          <p style={{ margin: '7px 0 0', color: 'rgba(255,255,255,0.48)', fontSize: 15, lineHeight: 1.25 }}>Invited: {totalFriends.toLocaleString()}</p>
        </header>

        <section aria-label="Your referral reward" style={{ minHeight: 172, boxSizing: 'border-box', padding: '13px 14px 11px', marginBottom: 12, borderRadius: 27, overflow: 'hidden', background: 'radial-gradient(circle at 94% 10%, rgba(238,104,39,0.15), rgba(238,104,39,0.025) 16%, transparent 27%), var(--giveaway-card-surface)', border: '1px solid rgba(255,255,255,0.035)', boxShadow: '0 10px 26px rgba(0,0,0,0.24)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.48)', fontSize: 10, lineHeight: 1, fontWeight: 800, letterSpacing: '0.06em' }}>YOUR REWARD</div>
              <div style={{ marginTop: 4, color: '#fff', fontSize: 31, lineHeight: 0.98, fontWeight: 950, letterSpacing: '-0.035em' }}>{commissionPercent}%</div>
            </div>
            <img src="/assets/gem-icon.png" alt="" style={{ width: 46, height: 40, objectFit: 'contain', filter: 'drop-shadow(0 5px 7px rgba(0,0,0,0.25))' }} />
          </div>
          <p style={{ margin: '0 0 7px', color: 'rgba(230,232,241,0.58)', fontSize: 11, lineHeight: 1.32, fontWeight: 500 }}>
            You earn {commissionPercent}% from eligible rewards your active friends earn—they keep their rewards too.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
            {([['7 days', sumChart(weekEarnings)], ['30 days', sumChart(monthEarnings)], ['All time', totalEarned]] as const).map(([label, value]) => (
              <div key={label} style={{ minWidth: 0, minHeight: 46, boxSizing: 'border-box', padding: '7px 8px', borderRadius: 13, background: FRIENDS_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.045)' }}>
                <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9, fontWeight: 700, whiteSpace: 'nowrap' }}>{label}</div>
                <div style={{ marginTop: 5, color: '#fff', fontSize: 14, lineHeight: 1, fontWeight: 900, fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{formatLargeSWAG(value, false)}</div>
              </div>
            ))}
          </div>
          <div style={{ height: 1, margin: '7px 0 6px', background: 'rgba(255,255,255,0.08)' }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ color: 'rgba(230,232,241,0.58)', fontSize: 11, fontWeight: 650 }}>Ready to collect</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 3, color: '#f4cb48', fontSize: 17, lineHeight: 1, fontWeight: 950 }}><img src="/assets/gem-icon.png" alt="" style={{ width: 19, height: 18, objectFit: 'contain' }} />{formatReward(readyToCollect)}</div>
            </div>
            <button type="button" disabled={readyToCollect <= 0} aria-label="Claim referral rewards" style={{ minWidth: 86, height: 36, border: 0, borderRadius: 20, background: 'rgba(126,130,147,0.54)', color: 'rgba(255,255,255,0.58)', fontSize: 13, fontWeight: 850, cursor: 'not-allowed' }}>Claim</button>
          </div>
        </section>

        <div style={{ display: 'flex', alignItems: 'stretch', gap: 8, marginBottom: 18 }}>
          <button type="button" onClick={inviteFriends} disabled={isSharing || !referralLink} className="active:scale-[0.99] transition-transform disabled:opacity-50" style={{ flex: 1, height: 52, border: 0, borderRadius: 20, background: '#f0eff6', color: '#171820', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
            <UserRoundPlus size={20} strokeWidth={2.3} /><span style={{ fontSize: 18, fontWeight: 950, letterSpacing: '-0.025em' }}>{isSharing ? 'OPENING…' : 'INVITE A FRIEND'}</span>
          </button>
          <button type="button" onClick={copyLink} disabled={!referralLink} aria-label="Copy invite link" title="Copy invite link" className="active:scale-95 transition-transform disabled:opacity-50" style={{ width: 54, height: 52, flexShrink: 0, border: '2px solid rgba(255,255,255,0.55)', borderRadius: 19, background: '#111216', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><Copy size={20} /></button>
        </div>

        <section aria-label="Bonuses for each friend" style={{ marginBottom: 18 }}>
          <h2 style={{ margin: '0 4px 10px', color: '#fff', fontSize: 24, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em' }}>BONUSES FOR EACH FRIEND</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 7 }}>
            {([['🎡', '+1', 'spin'], ['🎟️', '+1', 'ticket'], ['🗝️', '+0.1', 'key'], ['🛡️', '+0.01', 'raid pass']] as const).map(([icon, amount, label]) => (
              <div key={label} style={{ minWidth: 0, minHeight: 88, boxSizing: 'border-box', padding: '8px 4px 7px', borderRadius: 18, background: FRIENDS_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.035)', textAlign: 'center' }}>
                <div style={{ height: 31, fontSize: 24, lineHeight: 1.2 }}>{icon}</div>
                <div style={{ marginTop: 3, color: '#fff', fontSize: 15, lineHeight: 1, fontWeight: 950, whiteSpace: 'nowrap' }}>{amount}</div>
                <div style={{ marginTop: 4, color: 'rgba(255,255,255,0.45)', fontSize: 10, lineHeight: 1.1, whiteSpace: 'nowrap' }}>{label}</div>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Your friends">
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, margin: '0 4px 10px' }}>
            <h2 style={{ margin: 0, color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.035em' }}>MY FRIENDS</h2>
            <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 800 }}>{activeFriends.toLocaleString()} active</span>
          </div>
          <div style={{ margin: '0 0 10px', padding: 4, borderRadius: 14, background: 'rgba(255,255,255,0.06)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }} role="tablist" aria-label="Friend status filters">
            {([['all', 'All'], ['active', 'Active'], ['pending', 'Pending']] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={friendTab === id} onClick={() => setFriendTab(id)} style={{ border: 0, borderRadius: 11, padding: '10px 8px', background: friendTab === id ? INVITE_BUTTON_BACKGROUND : 'transparent', color: friendTab === id ? '#fff' : 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: 900, cursor: 'pointer' }}>{label}</button>)}
          </div>
          {referralsLoading ? <div className="py-8 text-center text-xs text-white/40">Loading friends…</div> : visibleFriends.length === 0 ? <div className="py-8 text-center"><Users className="mx-auto mb-2 text-white/20" size={25} /><p className="m-0 text-xs text-white/40">No {friendTab === 'all' ? '' : friendTab} friends yet.</p></div> : <div className="flex flex-col gap-2">{visibleFriends.map((friend) => <FriendCard key={friend.id} friend={friend} />)}</div>}
        </section>
      </main>
    </Layout>
  );
}
