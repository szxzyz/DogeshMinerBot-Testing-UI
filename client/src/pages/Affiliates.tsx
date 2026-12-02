import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Users, CheckCircle2, Clock3, UserRoundPlus, Send } from 'lucide-react';
import Layout from '@/components/Layout';
import { showNotification } from '@/components/AppNotification';
import { useLanguage } from '@/hooks/useLanguage';

const FRIENDS_CARD_BACKGROUND = 'var(--giveaway-card-surface)';
const formatReward = (value: number) => `$${Math.max(0, value).toFixed(4)}`;
type FriendStatus = 'active' | 'pending';
type FriendTab = 'all' | 'working';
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
function formatJoinDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function FriendCard({ friend }: { friend: ReferralFriend }) {
  const isActive = friend.status === 'active';
  const name = friend.displayName || friend.username || 'Unknown';
  return (
    <article className="angular-page-card" style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: FRIENDS_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.04)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px' }}>
        <div style={{ width: 38, height: 38, borderRadius: 999, flexShrink: 0, overflow: 'hidden', background: 'linear-gradient(145deg, #2bc5bd, #2b8fcb)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {friend.avatarUrl ? <img src={friend.avatarUrl} alt={name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span style={{ fontSize: 14, fontWeight: 900, color: 'rgba(255,255,255,0.7)' }}>{name.slice(0, 2).toUpperCase()}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.2, fontWeight: 850, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</p>
          <p style={{ margin: '4px 0 0', fontSize: 10, lineHeight: 1.2, color: 'rgba(255,255,255,0.48)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>joined {formatJoinDate(friend.createdAt)}</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5, flexShrink: 0 }}>
          <strong style={{ fontSize: 15, lineHeight: 1, fontWeight: 900, color: '#fff' }}>{formatReward(0)}</strong>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 999, padding: '5px 9px', fontSize: 10, fontWeight: 800, color: isActive ? '#86efac' : 'rgba(255,255,255,0.72)', background: isActive ? 'rgba(16,185,129,0.15)' : 'rgba(112,112,140,0.2)' }}>
            {isActive ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}{isActive ? 'Working' : 'Not started'}
          </span>
        </div>
      </div>
    </article>
  );
}

export default function Affiliates() {
  const { t } = useLanguage();
  const [isSharing, setIsSharing] = useState(false);
  const [friendTab, setFriendTab] = useState<FriendTab>('all');
  const preparedShareRef = useRef<Promise<any> | null>(null);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: botInfo } = useQuery<{ username: string }>({ queryKey: ['/api/bot-info'], retry: false, staleTime: 5 * 60 * 1000 });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], retry: false });
  const { data: referralData, isLoading: referralsLoading } = useQuery<{ referrals: ReferralFriend[]; total?: number }>({
    queryKey: ['/api/referrals/my-referrals'],
    queryFn: async () => { const response = await fetch('/api/referrals/my-referrals', { credentials: 'include' }); if (!response.ok) throw new Error('Could not load referrals'); return response.json(); },
    staleTime: 15000,
    refetchInterval: 30000,
  });
  const { data: referralStats } = useQuery<any>({ queryKey: ['/api/referrals/stats'], retry: false });
  const { data: referralEarningsChart } = useQuery<{ date: string; amount: number }[]>({
    queryKey: ['/api/referrals/earnings/chart', '2weeks'],
    queryFn: async () => {
      const response = await fetch('/api/referrals/earnings/chart?period=2weeks', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load referral earnings');
      return response.json();
    },
    staleTime: 30000,
    refetchInterval: 60000,
  });
  const commissionPercent = Math.max(0, Number(appSettings?.l1CommissionPercent ?? 5) || 0);
  const joinRewardGems = Math.max(0, Number(appSettings?.referralJoinRewardGold ?? 500) || 0);
  const activeRewardGems = Math.max(0, Number(appSettings?.referralActiveRewardGold ?? 2000) || 0);
  const referralLink = user?.referralCode ? `https://t.me/${botInfo?.username || ''}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}` : '';
  const friends = referralData?.referrals || [];
  const totalFriends = Number(referralData?.total ?? friends.length);
  const activeFriends = friends.filter((friend) => friend.status === 'active').length;
  const pendingFriends = friends.filter((friend) => friend.status === 'pending').length;
  const visibleFriends = useMemo(() => friendTab === 'all' ? friends : friends.filter((friend) => friend.status === 'active'), [friendTab, friends]);
  const todayUtc = new Date().toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: '2-digit' }).replace('/', '.');
  const earnedToday = Number(referralEarningsChart?.find((entry) => entry.date === todayUtc)?.amount ?? 0);
  const totalReferralEarnings = Number(referralStats?.totalL1Earned ?? 0);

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
      <main className="friends-page max-w-md mx-auto min-h-full px-3 pt-2 pb-24 text-white">
        <header style={{ margin: '0 0 12px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 26, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.035em' }}>Friends</h1>
        </header>

        <section aria-label="Your team and referral earnings" className="angular-page-card" style={{ position: 'relative', overflow: 'hidden', marginBottom: 12, padding: 18, border: '1px solid rgba(216,180,254,0.16)', borderRadius: 24, background: 'linear-gradient(145deg, #19181f 0%, #17161d 72%, #21182a 100%)', boxShadow: '0 10px 28px rgba(0,0,0,0.28)', color: '#fff' }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -48, bottom: -80, width: 190, height: 190, borderRadius: '50%', background: 'radial-gradient(circle, rgba(151,65,230,0.18), transparent 70%)' }} />
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, color: '#c084fc', fontSize: 15, fontWeight: 850 }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: 'linear-gradient(135deg,#a855f7,#ec4899)' }} />Your team</div>
            <h2 style={{ margin: 0, color: '#fff', fontSize: 'clamp(27px, 7vw, 36px)', lineHeight: 1.08, fontWeight: 950, letterSpacing: '-0.045em' }}>Friends watch —<br /><span style={{ background: 'linear-gradient(90deg,#9657f5,#e143a7)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>you get a share</span></h2>
            <p style={{ margin: '12px 0 18px', color: 'rgba(235,232,242,0.68)', fontSize: 14, lineHeight: 1.5 }}>A share of your friends’ income. Their own earnings don’t go down.</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, marginBottom: 10, padding: '7px 7px 7px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.04)' }}>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', color: '#fff', fontSize: 13, fontWeight: 750, textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{referralLink || 'Your invite link will appear here'}</span>
              <button type="button" onClick={copyLink} disabled={!referralLink} aria-label="Copy referral link" title="Copy referral link" style={{ width: 42, height: 42, flexShrink: 0, display: 'grid', placeItems: 'center', border: 0, borderRadius: 999, background: '#f7f6fa', color: '#17151c', cursor: 'pointer' }}><Copy size={19} /></button>
            </div>
            <button type="button" onClick={inviteFriends} disabled={isSharing || !referralLink} className="active:scale-[0.99] transition-transform disabled:opacity-50" style={{ width: '100%', height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, border: 0, borderRadius: 999, background: 'linear-gradient(95deg,#8b42e8,#ce3f9f)', color: '#fff', fontSize: 14, fontWeight: 900, cursor: 'pointer' }}><Send size={17} />{isSharing ? 'Opening…' : 'Invite friends'}</button>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9, marginTop: 16 }}>
              <div style={{ minWidth: 0, padding: '13px 14px', borderRadius: 20, background: 'rgba(255,255,255,0.055)' }}><div style={{ color: 'rgba(255,255,255,0.58)', fontSize: 13, fontWeight: 700 }}>In your team</div><div style={{ marginTop: 7, color: '#fff', fontSize: 28, lineHeight: 1, fontWeight: 950 }}>{totalFriends.toLocaleString()}</div></div>
              <div style={{ minWidth: 0, padding: '13px 14px', borderRadius: 20, background: 'rgba(255,255,255,0.055)' }}><div style={{ color: 'rgba(255,255,255,0.58)', fontSize: 13, fontWeight: 700 }}>Earned today</div><div style={{ marginTop: 7, color: '#fff', fontSize: 24, lineHeight: 1, fontWeight: 950 }}>{formatReward(earnedToday)}</div></div>
              <div style={{ gridColumn: '1 / -1', minWidth: 0, padding: '13px 14px', borderRadius: 20, background: 'rgba(255,255,255,0.055)' }}><div style={{ color: 'rgba(255,255,255,0.58)', fontSize: 13, fontWeight: 700 }}>Total from referrals</div><div style={{ marginTop: 7, background: 'linear-gradient(90deg,#9657f5,#e143a7)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', fontSize: 28, lineHeight: 1, fontWeight: 950 }}>{formatReward(totalReferralEarnings)}</div></div>
            </div>
          </div>
        </section>

        <section aria-label="Per-invite rewards" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: '0 4px 8px', color: '#fff', fontSize: 16, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em' }}>PER-INVITE REWARDS</h2>
          <div style={{ display: 'flex', gap: 6 }}>
            {([
              { key: 'join', amount: `+${formatReward(joinRewardGems)}`, label: 'ON JOIN' },
              { key: 'active', amount: `+${formatReward(activeRewardGems)}`, label: 'ON ACTIVE' },
              { key: 'commission', amount: `${commissionPercent}%`, label: 'COMMISSION' },
            ] as const).map(({ key, amount, label }) => (
              <div key={key} className="angular-page-card" style={{ flex: '1 1 0', minWidth: 0, padding: '8px 7px', background: 'linear-gradient(145deg, rgba(255,255,255,0.085), rgba(255,255,255,0.035))', border: 'none' }}>
                <div style={{ color: 'rgba(255,255,255,0.48)', fontSize: 10, marginBottom: 3 }}>{label}</div>
                <div style={{ color: '#fff', fontSize: 16, lineHeight: 1.15, fontWeight: 900, whiteSpace: 'nowrap' }}>{amount}</div>
                <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 10, marginTop: 3 }}>{key === 'join' ? 'join reward' : key === 'active' ? 'active reward' : 'from friends'}</div>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Your friends">
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, margin: '0 4px 10px' }}>
            <h2 style={{ margin: 0, color: '#fff', fontSize: 17, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.035em' }}>MY FRIENDS</h2>
            <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 800 }}>{totalFriends.toLocaleString()} total</span>
          </div>
          <div role="tablist" aria-label="Friend status filters" style={{ display: 'flex', gap: 3, overflow: 'hidden', margin: '0 0 10px', padding: 3, background: 'rgba(13,13,26,0.72)', border: '1px solid rgba(216,180,254,0.28)' }}>
            {([['all', 'All', friends.length], ['working', 'Working', activeFriends]] as const).map(([id, label, count]) => {
              const selected = friendTab === id;
              return (
                <button key={id} type="button" role="tab" aria-selected={selected} onClick={() => setFriendTab(id)} className="angular-cut-control" style={{ flex: 1, minWidth: 0, minHeight: 34, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 7px', color: selected ? '#fff' : 'rgba(216,180,254,0.8)', background: selected ? 'linear-gradient(90deg, #3d1580, #6b21a8)' : 'transparent', border: selected ? '1px solid rgba(216,180,254,0.38)' : 0, fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap', cursor: 'pointer' }}>
                  <span>{label}</span>
                  <span style={{ minWidth: 23, height: 21, padding: '0 5px', display: 'inline-grid', placeItems: 'center', borderRadius: 999, color: selected ? '#fff' : 'rgba(216,180,254,0.8)', background: selected ? 'rgba(216,180,254,0.18)' : 'rgba(216,180,254,0.08)', fontSize: 10, fontWeight: 800, lineHeight: 1 }}>{count}</span>
                </button>
              );
            })}
          </div>
          {referralsLoading ? <div className="py-8 text-center text-xs text-white/40">Loading friends…</div> : visibleFriends.length === 0 ? <div className="py-8 text-center"><Users className="mx-auto mb-2 text-white/20" size={25} /><p className="m-0 text-xs text-white/40">No {friendTab === 'all' ? '' : friendTab} friends yet.</p></div> : <div className="flex flex-col gap-2">{visibleFriends.map((friend) => <FriendCard key={friend.id} friend={friend} />)}</div>}
        </section>
      </main>
    </Layout>
  );
}
