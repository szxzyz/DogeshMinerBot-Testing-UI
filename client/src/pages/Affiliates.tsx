import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Users, CheckCircle2, Clock3, Share2, DollarSign } from 'lucide-react';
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
  const { data: referralStats } = useQuery<{ totalReferralBonusEarned?: string | number }>({ queryKey: ['/api/referrals/stats'], retry: false, staleTime: 15000 });
  const { data: referralData, isLoading: referralsLoading } = useQuery<{ referrals: ReferralFriend[]; total?: number }>({
    queryKey: ['/api/referrals/my-referrals'],
    queryFn: async () => { const response = await fetch('/api/referrals/my-referrals', { credentials: 'include' }); if (!response.ok) throw new Error('Could not load referrals'); return response.json(); },
    staleTime: 15000,
    refetchInterval: 30000,
  });
  const commissionPercent = Math.max(0, Number(appSettings?.l1CommissionPercent ?? 5) || 0);
  const referralLink = user?.referralCode ? `https://t.me/${botInfo?.username || ''}/MyWAdz?startapp=${encodeURIComponent(user.referralCode)}` : '';
  const friends = referralData?.referrals || [];
  const totalFriends = Number(referralData?.total ?? friends.length);
  const activeFriends = friends.filter((friend) => friend.status === 'active').length;
  const visibleFriends = useMemo(() => friendTab === 'all' ? friends : friends.filter((friend) => friend.status === 'active'), [friendTab, friends]);
  const earnedFromFriends = formatReward(Number(referralStats?.totalReferralBonusEarned || 0));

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
        <header style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '0 0 12px' }}>
          <div style={{ width: 42, height: 42, borderRadius: 13, display: 'grid', placeItems: 'center', background: 'linear-gradient(145deg, #262936, #16171e)', color: '#fff' }}><Users size={22} /></div>
          <div><h1 style={{ margin: 0, color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>Referrals</h1><p style={{ margin: '5px 0 0', color: 'rgba(255,255,255,0.42)', fontSize: 11, lineHeight: 1.25 }}>Invite friends and earn together</p></div>
        </header>

        <section aria-label="Earned from friends" className="angular-page-card" style={{ position: 'relative', overflow: 'hidden', marginBottom: 10, padding: '20px 15px 14px', border: '1px solid rgba(238,104,39,0.32)', borderRadius: 22, background: 'radial-gradient(circle at 15% 0%, rgba(238,104,39,0.46), transparent 58%), linear-gradient(155deg, #3b211a, #15151b 68%)', color: '#fff' }}>
          <div style={{ color: 'rgba(255,255,255,0.68)', fontSize: 12, fontWeight: 800, letterSpacing: '0.12em' }}>EARNED FROM FRIENDS</div>
          <div style={{ marginTop: 10, fontSize: 48, lineHeight: 0.95, fontWeight: 950, letterSpacing: '-0.06em' }}>{earnedFromFriends}</div>
          <p style={{ margin: '12px 0 14px', color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 1.4 }}>Your friend has not started yet. Their first approved task brings you the first cents.</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 48, padding: '0 8px 0 13px', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 14, background: 'rgba(25,25,31,0.76)' }}><span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13, fontWeight: 800 }}>{referralLink ? referralLink.replace(/^https?:\/\//, '') : 'Referral link unavailable'}</span><button type="button" onClick={copyLink} disabled={!referralLink} aria-label="Copy referral link" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 12px', border: 0, borderRadius: 12, background: '#4a4851', color: '#fff', fontSize: 12, fontWeight: 850, cursor: 'pointer' }}><Copy size={15} />Copy</button></div>
        </section>

        <div style={{ marginBottom: 14 }}>
          <button type="button" onClick={inviteFriends} disabled={isSharing || !referralLink} className="angular-cut-control active:scale-[0.99] transition-transform disabled:opacity-50" style={{ width: '100%', height: 52, border: 0, borderRadius: 16, background: '#f0eff6', color: '#171820', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}><Share2 size={17} strokeWidth={2.3} /><span style={{ fontSize: 14, fontWeight: 950 }}>{isSharing ? 'OPENING…' : 'Share your link'}</span></button>
        </div>

        <section aria-label="Your friends" style={{ marginTop: 4, padding: '14px 0 0', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '0 4px 11px' }}><div style={{ width: 40, height: 40, borderRadius: 13, display: 'grid', placeItems: 'center', background: 'linear-gradient(145deg, #ea55c2, #8949ef)', color: '#fff' }}><Users size={22} /></div><div><h2 style={{ margin: 0, color: '#fff', fontSize: 17, lineHeight: 1.1, fontWeight: 950 }}>Your friends</h2><p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,0.45)', fontSize: 11 }}>Who joined and what they brought</p></div></div>
          <div role="tablist" aria-label="Friend status filters" style={{ display: 'flex', gap: 0, overflow: 'hidden', margin: '0 0 10px', padding: 4, borderRadius: 17, background: '#20212d' }}>
            {([['all', 'All', friends.length], ['working', 'Working', activeFriends]] as const).map(([id, label, count]) => {
              const selected = friendTab === id;
              return (
                <button key={id} type="button" role="tab" aria-selected={selected} onClick={() => setFriendTab(id)} className="angular-cut-control" style={{ flex: 1, minHeight: 42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 12px', borderRadius: 13, color: selected ? '#fff' : 'rgba(255,255,255,0.68)', background: selected ? '#111217' : 'transparent', border: 'none', fontSize: 13, fontWeight: selected ? 800 : 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>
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
