import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import AdWatchingSection from '@/components/AdWatchingSection';
import LiveWithdrawalsTicker from '@/components/LiveWithdrawalsTicker';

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
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 15_000, refetchInterval: 30_000 });
  const inviteCommissionPercent = appSettings && Number.isFinite(Number(appSettings.l1CommissionPercent))
    ? Number(appSettings.l1CommissionPercent)
    : null;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('section') !== 'ad-watch') return;
    window.requestAnimationFrame(() => document.getElementById('home-ad-watch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [location]);



  return (
    <Layout>
      <main className="home-page max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <div style={{ marginBottom: 10 }}>
          <BalanceDashboard showEarnings={false} />
        </div>
        <LiveWithdrawalsTicker />

        <section aria-label="Contest and referrals" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, margin: '10px 0 16px' }}>
          <button type="button" onClick={() => setLocation('/leaderboard')} aria-label="Open High Earning Contest" className="home-shortcut-card home-shortcut-card--contest" style={{ minWidth: 0, minHeight: 220, padding: '14px 12px', border: 0, borderRadius: 24, background: 'linear-gradient(145deg, #3d35d9, #5134dc)', color: '#fff', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'stretch', boxShadow: '0 12px 26px rgba(62,51,211,.2)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 15, fontWeight: 900, whiteSpace: 'nowrap' }}><ContestLeaderboardIcon /><span>High Earning Contest</span></span>
            <span style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '5px 4px', marginTop: 12, fontSize: 13, lineHeight: 1.25 }}><span>Weekly</span><strong style={{ color: '#ffd34f' }}>$0.50</strong><span>Monthly</span><strong style={{ color: '#ffd34f' }}>$5.00</strong><span>Referral</span><strong style={{ color: '#ffd34f' }}>$10.00</strong></span>
            <span style={{ marginTop: 10, padding: '7px 9px', borderRadius: 14, background: 'rgba(255,255,255,.16)', fontSize: 12, fontWeight: 800 }}>Today: 0/3 steps done</span>
            <span style={{ marginTop: 8, fontSize: 11, fontWeight: 700 }}>Weekly ends in 5d 20h</span>
            <span style={{ marginTop: 'auto', paddingTop: 10, color: '#ffd34f', fontSize: 14, fontWeight: 900 }}>View contest ›</span>
          </button>
          <button type="button" onClick={() => setLocation('/affiliates')} aria-label="Refer and Earn" className="home-shortcut-card home-shortcut-card--invite" style={{ minWidth: 0, minHeight: 220, padding: '14px 12px', border: 0, borderRadius: 24, background: 'linear-gradient(145deg, #ffd13d, #ffbd28)', color: '#251d0b', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'stretch', boxShadow: '0 12px 26px rgba(255,189,40,.22)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 15, fontWeight: 900, whiteSpace: 'nowrap' }}><FriendsShortcutIcon /><span>Refer &amp; Earn</span></span>
            <strong style={{ marginTop: 12, fontSize: 'clamp(48px, 14vw, 66px)', lineHeight: .95, letterSpacing: '-.06em' }}>{inviteCommissionPercent === null ? '—' : `${inviteCommissionPercent}%`}</strong>
            <span style={{ marginTop: 9, fontSize: 13, fontWeight: 800, lineHeight: 1.45 }}>of everything your friends earn, forever</span>
            <span style={{ marginTop: 'auto', paddingTop: 10, fontSize: 14, fontWeight: 900 }}>Invite friends ›</span>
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
    </Layout>
  );
}
