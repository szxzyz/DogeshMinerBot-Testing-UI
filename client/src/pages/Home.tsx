import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import SpinSheet from '@/components/SpinSheet';
import AdWatchingSection from '@/components/AdWatchingSection';
import LiveWithdrawalsTicker from '@/components/LiveWithdrawalsTicker';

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

function AmbassadorShortcutIcon() {
  return (
    <svg className="home-shortcut-svg home-shortcut-ambassador-icon" viewBox="0 0 40 40" aria-hidden="true">
      <path d="m20 2.8 2.1 4.1 4.6.7-3.3 3.2.8 4.6-4.2-2.2-4.2 2.2.8-4.6-3.3-3.2 4.6-.7L20 2.8Z" fill="#facc15" stroke="#fef08a" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="20" cy="19" r="5.1" fill="#67e8f9" stroke="#cffafe" strokeWidth="1.3" />
      <path d="M9 35c.4-6.6 4.1-10.1 11-10.1S30.6 28.4 31 35H9Z" fill="#6d28d9" stroke="#c4b5fd" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M6.5 20c-.3 4.6 1.1 8.9 4.1 11.9m22.9-11.9c.3 4.6-1.1 8.9-4.1 11.9" fill="none" stroke="#34d399" strokeWidth="1.7" strokeLinecap="round" />
      <path d="m8.3 25.2 3.6-.1m-2.8 3.7 3.5-.9m19.1-2.7-3.6-.1m2.8 3.7-3.5-.9" stroke="#a7f3d0" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function FilmShortcutIcon() {
  return (
    <svg className="home-shortcut-svg home-shortcut-watch-icon" viewBox="0 0 40 40" aria-hidden="true" style={{ width: 22, height: 22 }}>
      <path d="M7 15h26v20H7z" fill="#92400e" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" />
      <g className="home-shortcut-watch-clapper">
        <path d="m5 12 25-7 4 8-25 7z" fill="#b91c1c" stroke="#fb7185" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="m10 10.6 4.2 3.3m2-5 4.2 3.3m2-5 4.2 3.3" stroke="#ffedd5" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d="m17 21 8 4.5-8 4.5z" fill="#fef3c7" />
    </svg>
  );
}

function ContestLeaderboardIcon() {
  return (
    <svg className="home-shortcut-svg home-shortcut-contest-icon" viewBox="0 0 40 40" aria-hidden="true">
      <path d="m20 3.5 2.1 4.2 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7L20 3.5Z" fill="#facc15" stroke="#fde68a" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M5 21.5h9v12H5z" fill="#0e7490" stroke="#67e8f9" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M15.5 17h9v16.5h-9z" fill="#6d28d9" stroke="#c4b5fd" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M26 24h9v9.5h-9z" fill="#be185d" stroke="#f9a8d4" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M3.5 35h33" stroke="#e0e7ff" strokeWidth="2" strokeLinecap="round" />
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
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 15_000, refetchInterval: 30_000 });
  const { data: spinStatus } = useQuery<any>({ queryKey: ['/api/spin/status'], staleTime: 15_000, refetchInterval: 30_000 });

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('section') !== 'ad-watch') return;
    window.requestAnimationFrame(() => document.getElementById('home-ad-watch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [location]);

  const spinsRemaining = Math.max(0, Number(spinStatus?.referralSpins || 0)) + (spinStatus?.freeSpinAvailable ? 1 : 0);
  const spinSubtitle = `${spinsRemaining} spin${spinsRemaining === 1 ? '' : 's'} left`;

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
        <LiveWithdrawalsTicker />

        <section aria-label="Quick actions" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5, marginBottom: 8 }}>
          <button type="button" onClick={() => setSpinOpen(true)} aria-label="Open Spin" className="home-shortcut-card home-shortcut-card--spin" style={shortcutStyle}>
            <SpinSwirlIcon />
            <span style={shortcutLabelStyle}>Spin</span>
            <span style={shortcutMetaStyle}>{spinSubtitle}</span>
          </button>
          <button type="button" onClick={() => setLocation('/ambassador')} aria-label="Open Ambassador program" className="home-shortcut-card home-shortcut-card--ambassador" style={shortcutStyle}>
            <AmbassadorShortcutIcon />
            <span style={shortcutLabelStyle}>Ambassador</span>
            <span style={shortcutMetaStyle}>Program</span>
          </button>
          <button type="button" onClick={() => setLocation('/leaderboard')} aria-label="Open Contest leaderboard" className="home-shortcut-card home-shortcut-card--contest" style={shortcutStyle}>
            <ContestLeaderboardIcon />
            <span style={shortcutLabelStyle}>Contest</span>
            <span style={shortcutMetaStyle}>Leaderboard</span>
          </button>
          <button type="button" onClick={() => setLocation('/affiliates')} aria-label="Invite friends" className="home-shortcut-card home-shortcut-card--invite" style={shortcutStyle}>
            <FriendsShortcutIcon />
            <span style={shortcutLabelStyle}>Invite</span>
            <span style={shortcutMetaStyle}>+${inviteReward.toFixed(4)} each</span>
          </button>
        </section>

        <FeaturedTasksSection />

        <section id="home-ad-watch" aria-label="Ad watch" style={{ marginBottom: 18, scrollMarginTop: 12 }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 7, margin: '0 0 8px 4px', color: '#fff', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}><FilmShortcutIcon />Ad watch</h2>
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
