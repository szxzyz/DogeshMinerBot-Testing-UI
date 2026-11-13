import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Send, Users, CheckCircle2, Clock3, Gift, UserPlus } from 'lucide-react';
import Layout from '@/components/Layout';
import { formatLargeSWAG } from '@/lib/utils';
import { showNotification } from '@/components/AppNotification';
import { useLanguage } from '@/hooks/useLanguage';

const FRIENDS_CARD_BACKGROUND = 'var(--giveaway-card-surface)';
const INVITE_BUTTON_BACKGROUND = 'linear-gradient(135deg, #2563eb, #3b82f6)';
const formatReward = (value: number) => Math.trunc(value).toLocaleString();
const formatWorthUsd = (value: number) => `$${value.toFixed(value > 0 && value < 1 ? 4 : 2)}`;

function FriendsArtwork({ kind, accent }: { kind: 'invite' | 'rewards' | 'crew'; accent: string }) {
  const Icon = kind === 'invite' ? UserPlus : kind === 'rewards' ? Gift : Users;
  const badge = kind === 'invite' ? '+1' : kind === 'rewards' ? 'GEM' : 'TEAM';
  return (
    <div aria-hidden="true" style={{ width: 112, height: 122, flexShrink: 0, position: 'relative', display: 'grid', placeItems: 'center' }}>
      <div style={{ position: 'absolute', width: 104, height: 104, borderRadius: 40, background: `radial-gradient(circle at 35% 28%, ${accent}88, ${accent}15 70%)`, transform: 'rotate(-10deg)' }} />
      <div style={{ width: 76, height: 76, borderRadius: 27, display: 'grid', placeItems: 'center', background: `linear-gradient(145deg, ${accent}, ${accent}99)`, border: '1px solid rgba(255,255,255,0.35)', boxShadow: `0 12px 26px ${accent}35`, transform: 'rotate(-8deg)', position: 'relative' }}>
        <Icon size={48} color="#fff" strokeWidth={1.8} />
      </div>
      <span style={{ position: 'absolute', top: 8, right: 1, minWidth: 33, height: 30, padding: '0 6px', boxSizing: 'border-box', borderRadius: 12, display: 'grid', placeItems: 'center', background: '#f4ce48', color: '#25211a', fontSize: 10, fontWeight: 950, boxShadow: '0 5px 14px rgba(0,0,0,0.3)', transform: 'rotate(8deg)' }}>{badge}</span>
      <span style={{ position: 'absolute', bottom: 8, left: 9, width: 12, height: 12, borderRadius: '50%', background: '#fff', boxShadow: `0 0 16px ${accent}` }} />
    </div>
  );
}

function FriendsFeatureCard({ title, description, kind, accent, children }: { title: string; description: string; kind: 'invite' | 'rewards' | 'crew'; accent: string; children?: ReactNode }) {
  return (
    <article style={{ width: '100%', boxSizing: 'border-box', padding: 17, borderRadius: 24, overflow: 'hidden', background: FRIENDS_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.06)', boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ margin: 0, color: '#fff', fontSize: 23, lineHeight: 1.05, fontWeight: 950, letterSpacing: '0.015em', fontFamily: '"Roboto Condensed", "Arial Narrow", sans-serif' }}>{title}</h2>
          <p style={{ margin: '8px 0 0', color: 'rgba(255,255,255,0.48)', fontSize: 13, lineHeight: 1.45 }}>{description}</p>
          {children}
        </div>
        <FriendsArtwork kind={kind} accent={accent} />
      </div>
    </article>
  );
}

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
    <article style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: 'var(--giveaway-card-surface)', border: '1px solid rgba(255,255,255,0.04)', marginBottom: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 12px' }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, overflow: 'hidden', background: '#2b2b2b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {friend.avatarUrl ? <img src={friend.avatarUrl} alt={name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span style={{ fontSize: 14, fontWeight: 900, color: 'rgba(255,255,255,0.7)' }}>{name.slice(0, 2).toUpperCase()}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.2, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</p>
          <p style={{ margin: '3px 0 0', fontSize: 10, lineHeight: 1.2, color: 'rgba(255,255,255,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{friend.username ? `@${friend.username.replace(/^@/, '')}` : 'Telegram user'}</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(48px, auto))', gap: 10, flexShrink: 0 }}>
          <div style={{ textAlign: 'right' }}>
            <p style={{ margin: 0, fontSize: 9, color: 'rgba(255,255,255,0.4)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Total Ads</p>
            <p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 900, color: '#fff' }}>{friend.totalAdsWatched.toLocaleString()}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ margin: 0, fontSize: 9, color: '#fbbf24', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>AdsGram</p>
            <p style={{ margin: '3px 0 0', fontSize: 15, fontWeight: 900, color: '#fff' }}>{friend.adsgramAdsWatched.toLocaleString()}</p>
          </div>
        </div>
      </div>
      <div style={{ padding: '0 12px 12px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <p style={{ margin: '0 0 3px', fontSize: 9, color: 'rgba(255,255,255,0.3)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Joined</p>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 800, color: 'rgba(255,255,255,0.78)' }}>{formatJoinDate(friend.createdAt)}</p>
        </div>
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
  const { data: stats } = useQuery<any>({ queryKey: ['/api/referrals/stats'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], retry: false });
  const { data: referralData, isLoading: referralsLoading } = useQuery<{ referrals: ReferralFriend[] }>({
    queryKey: ['/api/referrals/my-referrals'],
    queryFn: async () => {
      const response = await fetch('/api/referrals/my-referrals', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load referrals');
      return response.json();
    },
    staleTime: 15000,
    refetchInterval: 30000,
  });
  const settingsLoaded = appSettings !== undefined;
  const joinReward = Math.max(0, Number(appSettings?.referralJoinRewardGold ?? 500) || 0);
  const activeReward = Math.max(0, Number(appSettings?.referralActiveRewardGold ?? 2000) || 0);
  const referralAdsRequired = Math.max(0, Number(appSettings?.referralAdsRequired ?? 15) || 0);
  const totalReward = joinReward + activeReward;
  const gemsPerUsd = Math.max(1, Number(appSettings?.padPerUsd ?? 100000) || 100000);
  const worthUsd = totalReward / gemsPerUsd;
  const commissionPercent = Math.max(0, Number(appSettings?.l1CommissionPercent ?? 5) || 0);
  const totalFriends = Number(stats?.totalInvites ?? 0);
  const activeFriends = Number(stats?.successfulInvites ?? 0);
  const totalEarned = Number(stats?.totalReferralBonusEarned || stats?.totalL1Earned || 0);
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
      <main className="friends-page max-w-md mx-auto min-h-full px-4 pt-5 bg-black pb-[100px] text-white">
        <header style={{ marginBottom: 16 }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 43, lineHeight: 1, fontWeight: 950, letterSpacing: '0.015em', fontFamily: '"Roboto Condensed", "Arial Narrow", sans-serif' }}>FRIENDS</h1>
          <p style={{ margin: '8px 0 0', color: 'rgba(255,255,255,0.48)', fontSize: 14, lineHeight: 1.45 }}>Invite your crew and earn rewards together.</p>
        </header>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FriendsFeatureCard title="INVITE FRIENDS" description="Send your invite link and grow your Paid Adz crew." kind="invite" accent="#df5cba">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 13 }}>
              <button onClick={inviteFriends} disabled={isSharing || !referralLink} className="active:scale-95 transition-transform disabled:opacity-50" style={{ display: 'inline-flex', flex: 1, minWidth: 0, height: 38, alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 9px', border: 0, borderRadius: 12, background: INVITE_BUTTON_BACKGROUND, boxShadow: '0 8px 22px rgba(37,99,235,0.22)', cursor: 'pointer' }}>
                <Send size={15} color="#fff" /><span style={{ color: '#fff', fontSize: 11, fontWeight: 850, whiteSpace: 'nowrap' }}>{isSharing ? 'Opening…' : 'Invite friends'}</span>
              </button>
              <button onClick={copyLink} disabled={!referralLink} className="active:scale-95 transition-transform disabled:opacity-50" style={{ width: 38, height: 38, flexShrink: 0, display: 'grid', placeItems: 'center', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, background: 'rgba(255,255,255,0.08)', cursor: 'pointer' }} title="Copy referral link" aria-label="Copy referral link">
                <Copy size={15} color="#fff" />
              </button>
            </div>
          </FriendsFeatureCard>

          <FriendsFeatureCard title="REFERRAL REWARDS" description={`Earn up to ${settingsLoaded ? formatReward(totalReward) : '…'} GEM per friend (${settingsLoaded ? `worth ${formatWorthUsd(worthUsd)}` : '…'}).`} kind="rewards" accent="#f1b933">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 11 }}>
              <div style={{ color: '#fff', fontSize: 11, fontWeight: 800 }}>On join <span style={{ color: '#f4ce48', marginLeft: 5 }}>{settingsLoaded ? `+${formatReward(joinReward)} GEM` : '…'}</span></div>
              <div style={{ color: '#fff', fontSize: 11, fontWeight: 800 }}>When active <span style={{ color: '#f4ce48', marginLeft: 5 }}>{settingsLoaded ? `+${formatReward(activeReward)} GEM` : '…'}</span></div>
              <div style={{ color: 'rgba(255,255,255,0.46)', fontSize: 10, fontWeight: 700, lineHeight: 1.35 }}>{settingsLoaded ? `${referralAdsRequired} AdsGram ads · ${commissionPercent}% ongoing commission` : 'Loading reward details…'}</div>
            </div>
          </FriendsFeatureCard>

          <FriendsFeatureCard title="YOUR CREW" description="Track your invites and the rewards your friends have earned for you." kind="crew" accent="#49b9ec">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 12 }}>
              {([['FRIENDS', totalFriends], ['ACTIVE', activeFriends], ['EARNED GEM', formatLargeSWAG(totalEarned, false)]] as const).map(([label, value]) => (
                <div key={label} style={{ minWidth: 54, flex: '1 1 28%', padding: '7px 6px', borderRadius: 10, background: 'rgba(255,255,255,0.07)' }}>
                  <div style={{ color: '#fff', fontSize: 13, fontWeight: 950, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</div>
                  <div style={{ marginTop: 4, color: 'rgba(255,255,255,0.42)', fontSize: 8, fontWeight: 850, letterSpacing: '0.04em' }}>{label}</div>
                </div>
              ))}
            </div>
          </FriendsFeatureCard>
        </div>

        <section style={{ marginTop: 22 }} aria-label="Your friends">
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, margin: '0 2px 10px' }}>
            <h2 style={{ margin: 0, color: '#fff', fontSize: 23, lineHeight: 1.1, fontWeight: 950, fontFamily: '"Roboto Condensed", "Arial Narrow", sans-serif' }}>YOUR FRIENDS</h2>
            <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 800 }}>{totalFriends.toLocaleString()} total</span>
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
