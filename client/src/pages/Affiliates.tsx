import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Users, CheckCircle2, Clock3, UserRoundPlus, Percent, Sparkles } from 'lucide-react';
import Layout from '@/components/Layout';
import { showNotification } from '@/components/AppNotification';
import { useLanguage } from '@/hooks/useLanguage';

const FRIENDS_CARD_BACKGROUND = 'var(--giveaway-card-surface)';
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
  const commissionPercent = Math.max(0, Number(appSettings?.l1CommissionPercent ?? 5) || 0);
  const joinRewardGems = Math.max(0, Number(appSettings?.referralJoinRewardGold ?? 500) || 0);
  const activeRewardGems = Math.max(0, Number(appSettings?.referralActiveRewardGold ?? 2000) || 0);
  const referralLink = user?.referralCode ? `https://t.me/${botInfo?.username || ''}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}` : '';
  const friends = referralData?.referrals || [];
  const totalFriends = Number(referralData?.total ?? friends.length);
  const activeFriends = friends.filter((friend) => friend.status === 'active').length;
  const pendingFriends = friends.filter((friend) => friend.status === 'pending').length;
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
        <header style={{ margin: '0 0 14px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 27, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>FRIENDS</h1>
          <p style={{ margin: '7px 0 0', color: 'rgba(255,255,255,0.48)', fontSize: 15, lineHeight: 1.25 }}>Invited: {totalFriends.toLocaleString()}</p>
        </header>

        <section aria-label="Your commission" className="angular-page-card" style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%', minHeight: 172, boxSizing: 'border-box', overflow: 'hidden', marginBottom: 14, padding: '18px 18px 18px 20px', border: '1px solid rgba(255,255,255,0.035)', borderRadius: 27, background: FRIENDS_CARD_BACKGROUND, boxShadow: '0 10px 26px rgba(0,0,0,0.24)', color: '#fff', textAlign: 'left' }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -24, bottom: -65, width: 210, height: 210, borderRadius: '50%', background: 'radial-gradient(circle, rgba(238,104,39,0.2), rgba(238,104,39,0.035) 60%, transparent 72%)' }} />
          <div style={{ position: 'relative', zIndex: 1, flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <div style={{ marginBottom: 8, color: '#fff', fontSize: 24, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em' }}>YOUR COMMISSION</div>
            <p style={{ margin: 0, color: 'rgba(230,232,241,0.58)', fontSize: 13, lineHeight: 1.45, fontWeight: 500 }}>
              Earn {commissionPercent}% from eligible earnings by active friends.
            </p>
          </div>
          <div aria-hidden="true" style={{ position: 'relative', zIndex: 1, flex: '0 0 auto', width: 'min(128px, 38%)', minWidth: 92, height: 128 }}>
            <div style={{ position: 'absolute', right: '4%', top: 8, width: '88%', aspectRatio: '1 / 1', display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'linear-gradient(145deg, #f6d65f 0%, #f39b3f 64%, #e9692d 100%)', border: '4px solid rgba(255,255,255,0.14)', boxSizing: 'border-box', boxShadow: '0 8px 18px rgba(0,0,0,0.32), inset 0 0 0 3px rgba(255,255,255,0.12)' }}>
              <Percent size={64} strokeWidth={3} color="#302318" />
            </div>
            <div style={{ position: 'absolute', left: 2, bottom: 14, minWidth: 62, padding: '6px 10px', boxSizing: 'border-box', borderRadius: 14, border: '1px solid rgba(255,255,255,0.12)', background: '#1E1E26', color: '#fff', fontSize: 17, lineHeight: 1, fontWeight: 950, textAlign: 'center', boxShadow: '0 6px 14px rgba(0,0,0,0.3)' }}>{commissionPercent}%</div>
            <Sparkles size={21} style={{ position: 'absolute', right: 0, top: 3, color: '#fff5d6', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.25))' }} />
            <span style={{ position: 'absolute', left: 8, top: 7, width: 7, height: 7, borderRadius: '50%', background: '#ee8c54' }} />
          </div>
        </section>

        <div style={{ display: 'flex', alignItems: 'stretch', gap: 8, marginBottom: 18 }}>
          <button type="button" onClick={inviteFriends} disabled={isSharing || !referralLink} className="angular-cut-control active:scale-[0.99] transition-transform disabled:opacity-50" style={{ flex: 1, height: 52, border: 0, borderRadius: 20, background: '#f0eff6', color: '#171820', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
            <UserRoundPlus size={20} strokeWidth={2.3} /><span style={{ fontSize: 18, fontWeight: 950, letterSpacing: '-0.025em' }}>{isSharing ? 'OPENING…' : 'INVITE A FRIEND'}</span>
          </button>
          <button type="button" onClick={copyLink} disabled={!referralLink} aria-label="Copy invite link" title="Copy invite link" className="angular-cut-control active:scale-95 transition-transform disabled:opacity-50" style={{ width: 54, height: 52, flexShrink: 0, border: '2px solid rgba(255,255,255,0.55)', borderRadius: 19, background: '#111216', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><Copy size={20} /></button>
        </div>

        <section aria-label="Per-invite rewards" style={{ marginBottom: 18 }}>
          <h2 style={{ margin: '0 4px 10px', color: '#fff', fontSize: 24, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.035em' }}>PER-INVITE REWARDS</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7 }}>
            {([
              { key: 'join', amount: `+${formatReward(joinRewardGems)}`, label: 'ON JOIN', isCommission: false },
              { key: 'active', amount: `+${formatReward(activeRewardGems)}`, label: 'ON ACTIVE', isCommission: false },
              { key: 'commission', amount: `${commissionPercent}%`, label: 'COMMISSION', isCommission: true },
            ] as const).map(({ key, amount, label, isCommission }) => (
              <div key={key} className="angular-page-card angular-page-card--compact" style={{ minWidth: 0, minHeight: 88, boxSizing: 'border-box', padding: '8px 5px 7px', borderRadius: 18, background: FRIENDS_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.035)', textAlign: 'center' }}>
                <div style={{ height: 28, display: 'grid', placeItems: 'center' }}>
                  {isCommission ? <Percent size={22} strokeWidth={2.5} color="#56d5a1" /> : <img src="/assets/gold.svg" alt="Gold" style={{ width: 23, height: 23, objectFit: 'contain' }} />}
                </div>
                <div style={{ marginTop: 3, color: '#fff', fontSize: 15, lineHeight: 1, fontWeight: 950, whiteSpace: 'nowrap' }}>{amount}</div>
                <div style={{ marginTop: 4, color: 'rgba(255,255,255,0.45)', fontSize: 9, lineHeight: 1.1, fontWeight: 700, whiteSpace: 'nowrap' }}>{label}</div>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Your friends">
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, margin: '0 4px 10px' }}>
            <h2 style={{ margin: 0, color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.035em' }}>MY FRIENDS</h2>
            <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 800 }}>{activeFriends.toLocaleString()} active · {pendingFriends.toLocaleString()} pending</span>
          </div>
          <div role="tablist" aria-label="Friend status filters" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 5, margin: '0 -2px 10px', scrollbarWidth: 'none' }}>
            {([['all', 'All', friends.length], ['active', 'Active', activeFriends], ['pending', 'Pending', pendingFriends]] as const).map(([id, label, count]) => {
              const selected = friendTab === id;
              return (
                <button key={id} type="button" role="tab" aria-selected={selected} onClick={() => setFriendTab(id)} className="angular-cut-control" style={{ flex: '0 0 auto', minHeight: 42, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0 12px', borderRadius: 18, color: selected ? '#fff' : 'rgba(255,255,255,0.68)', background: selected ? '#353540' : '#1E1E26', border: 'none', fontSize: 13, fontWeight: selected ? 750 : 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>
                  <span>{label}</span>
                  <span style={{ minWidth: 23, height: 21, padding: '0 5px', display: 'inline-grid', placeItems: 'center', borderRadius: 999, color: selected ? '#fff' : 'rgba(255,255,255,0.68)', background: selected ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.07)', fontSize: 10, fontWeight: 800, lineHeight: 1 }}>{count}</span>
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
