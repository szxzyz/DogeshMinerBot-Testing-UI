import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import PromoCodeInput from '@/components/PromoCodeInput';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import SpinSheet from '@/components/SpinSheet';
import AdWatchingSection from '@/components/AdWatchingSection';

const AD_PROVIDERS = [
  { id: 'adsgram', dailyLimit: 40, rewardPerAd: 0.0005 },
  { id: 'monetag', dailyLimit: 30, rewardPerAd: 0.0003 },
  { id: 'gigapub', dailyLimit: 30, rewardPerAd: 0.0003 },
  { id: 'uslads', dailyLimit: 20, rewardPerAd: 0.0003 },
] as const;

function formatSpinCountdown(nextFreeSpinAt: string, now: number) {
  const seconds = Math.max(0, Math.floor((new Date(nextFreeSpinAt).getTime() - now) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function SpinSwirlIcon() {
  return (
    <svg width="29" height="29" viewBox="0 0 32 32" fill="none" aria-hidden="true" style={{ color: '#ef4444', animation: 'spin 2.8s linear infinite' }}>
      <defs>
        <linearGradient id="spin-swirl-gradient" x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fb7185" />
          <stop offset="1" stopColor="#dc2626" />
        </linearGradient>
      </defs>
      <path d="M22.9 5.6C17.5 2.3 9.4 4.1 6.1 9.7c-3.6 6.1-1 13.9 5.3 16.5 6.8 2.8 14.2-1.6 14.2-8.5 0-4.5-3.6-8-7.8-7.5-3.2.4-5.3 3.4-4.5 6.2.6 2.1 3.1 3.2 5 2.2" stroke="url(#spin-swirl-gradient)" strokeWidth="2.8" strokeLinecap="round" />
      <path d="m22.5 4.1 1 3.3-3.4.6" stroke="url(#spin-swirl-gradient)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function GamepadShortcutIcon() {
  return (
    <svg className="home-shortcut-svg home-shortcut-game-icon" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M11 12.5h18c3.9 0 7.3 2.8 8 6.6l1.3 6.1c.7 3.4-3.3 5.8-5.9 3.7l-4.2-3.5H11.8l-4.2 3.5c-2.6 2.1-6.6-.3-5.9-3.7L3 19.1c.7-3.8 4.1-6.6 8-6.6Z" fill="#115e59" stroke="#34d399" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10 19.2v7M6.5 22.7h7" stroke="#d1fae5" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="28" cy="19.5" r="1.9" fill="#fbbf24" />
      <circle cx="32" cy="23.5" r="1.9" fill="#fb7185" />
    </svg>
  );
}

function FilmShortcutIcon() {
  return (
    <svg className="home-shortcut-svg home-shortcut-watch-icon" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M7 15h26v20H7z" fill="#92400e" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" />
      <g className="home-shortcut-watch-clapper">
        <path d="m5 12 25-7 4 8-25 7z" fill="#b91c1c" stroke="#fb7185" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="m10 10.6 4.2 3.3m2-5 4.2 3.3m2-5 4.2 3.3" stroke="#ffedd5" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d="m17 21 8 4.5-8 4.5z" fill="#fef3c7" />
    </svg>
  );
}

function FriendsShortcutIcon() {
  return (
    <svg className="home-shortcut-svg home-shortcut-friends-icon" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M4 34c0-5.2 2.3-8.4 5.5-8.4 2.3 0 4.1 1.7 5 4.5-.8 1.7-1.3 3.7-1.4 5.9H4z" fill="#f59e0b" />
      <path d="M26 30.1c.9-2.8 2.7-4.5 5-4.5 3.2 0 5.5 3.2 5.5 8.4h-9.1c-.1-2.2-.6-4.2-1.4-5.9Z" fill="#fb7185" />
      <path d="M12 34c0-7.2 3.4-11.7 8-11.7s8 4.5 8 11.7v2H12z" fill="#0891b2" />
      <circle cx="9.5" cy="17" r="4" fill="#fbbf24" />
      <circle cx="30.5" cy="17" r="4" fill="#fb7185" />
      <circle cx="20" cy="12.5" r="5" fill="#22d3ee" />
    </svg>
  );
}

export default function Home() {
  const [location, setLocation] = useLocation();
  const [spinOpen, setSpinOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 15_000, refetchInterval: 30_000 });
  const { data: spinStatus } = useQuery<any>({ queryKey: ['/api/spin/status'], staleTime: 15_000, refetchInterval: 30_000 });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('section') !== 'ad-watch') return;
    window.requestAnimationFrame(() => document.getElementById('home-ad-watch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [location]);

  const freeSpinCountdown = spinStatus?.nextFreeSpinAt ? formatSpinCountdown(spinStatus.nextFreeSpinAt, now) : null;
  const spinsRemaining = Math.max(0, Number(spinStatus?.referralSpins || 0)) + (spinStatus?.freeSpinAvailable ? 1 : 0);
  const spinSubtitle = spinsRemaining > 0
    ? `${spinsRemaining} spin${spinsRemaining === 1 ? '' : 's'} left`
    : freeSpinCountdown || '0 spins left';

  const maxAdReward = appSettings ? AD_PROVIDERS.reduce((total, provider) => {
    if (appSettings[`${provider.id}Enabled`] === false) return total;
    const limit = Math.max(0, Number(appSettings[`${provider.id}AdLimit`] ?? provider.dailyLimit) || 0);
    const reward = Math.max(0, Number(appSettings[`${provider.id}RewardPerAd`] ?? provider.rewardPerAd) || 0);
    return total + limit * reward;
  }, 0) : null;
  const inviteJoinReward = Number(appSettings?.referralJoinRewardGold ?? 0.0005) || 0;
  const inviteActiveReward = Number(appSettings?.referralActiveRewardGold ?? 0.002) || 0;
  const inviteReward = inviteJoinReward + inviteActiveReward;

  const shortcutStyle = {
    minWidth: 0,
    minHeight: 98,
    padding: '9px 3px 8px',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    border: 0,
    borderRadius: 14,
    background: 'linear-gradient(145deg, #21182e, #19151f)',
    color: '#fff',
    cursor: 'pointer',
    touchAction: 'manipulation' as const,
  };
  const shortcutLabelStyle = { fontSize: 13, fontWeight: 900, lineHeight: 1.05 };
  const shortcutMetaStyle = { minHeight: 12, color: 'rgba(255,255,255,0.68)', fontSize: 10, fontWeight: 700, lineHeight: 1, textAlign: 'center' as const, whiteSpace: 'nowrap' as const };

  return (
    <Layout>
      <main className="home-page max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <div style={{ marginBottom: 10 }}>
          <BalanceDashboard showEarnings={false} />
        </div>

        <section aria-label="Daily check-in" style={{ marginBottom: 10 }}>
          <DailyCheckinCard />
        </section>

        <section aria-label="Promo code" style={{ marginBottom: 10 }}>
          <PromoCodeInput />
        </section>

        <section aria-label="Quick actions" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 7, marginBottom: 16 }}>
          <button type="button" onClick={() => setSpinOpen(true)} aria-label="Open Spin" className="home-shortcut-card home-shortcut-card--spin" style={shortcutStyle}>
            <SpinSwirlIcon />
            <span style={shortcutLabelStyle}>Spin</span>
            <span style={shortcutMetaStyle}>{spinSubtitle}</span>
          </button>
          <button type="button" onClick={() => setLocation('/game')} aria-label="Open Play" className="home-shortcut-card home-shortcut-card--play" style={shortcutStyle}>
            <GamepadShortcutIcon />
            <span style={shortcutLabelStyle}>Play</span>
            <span style={shortcutMetaStyle}>Catch</span>
          </button>
          <button type="button" onClick={() => {
            setLocation('/?section=ad-watch');
            window.requestAnimationFrame(() => document.getElementById('home-ad-watch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          }} aria-label="Open Watch Ads" className="home-shortcut-card home-shortcut-card--watch" style={shortcutStyle}>
            <FilmShortcutIcon />
            <span style={shortcutLabelStyle}>Watch</span>
            <span style={shortcutMetaStyle}>{maxAdReward === null ? '…' : `+$${maxAdReward.toFixed(4)}`}</span>
          </button>
          <button type="button" onClick={() => setLocation('/affiliates')} aria-label="Invite friends" className="home-shortcut-card home-shortcut-card--invite" style={shortcutStyle}>
            <FriendsShortcutIcon />
            <span style={shortcutLabelStyle}>Invite</span>
            <span style={shortcutMetaStyle}>+${inviteReward.toFixed(4)} each</span>
          </button>
        </section>

        <FeaturedTasksSection />

        <section id="home-ad-watch" aria-label="Ad watch" style={{ marginBottom: 18, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 0 8px 4px', color: '#fff', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}>Ad watch</h2>
          <AdWatchingSection user={user} hideTitle />
        </section>

        <button type="button" onClick={() => setLocation('/mission')} className="angular-page-card home-card-surface" style={{ width: '100%', minHeight: 52, padding: '0 14px', border: 0, color: '#fff', fontSize: 13, fontWeight: 900, cursor: 'pointer' }}>
          Open daily quests and game missions
        </button>
      </main>
      <SpinSheet open={spinOpen} onClose={() => setSpinOpen(false)} status={spinStatus} />
    </Layout>
  );
}
