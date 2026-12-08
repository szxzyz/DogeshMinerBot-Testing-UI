import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import AdWatchingSection from '@/components/AdWatchingSection';
import LiveWithdrawalsTicker from '@/components/LiveWithdrawalsTicker';
import PromoCodeInput from '@/components/PromoCodeInput';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';

function FilmShortcutIcon() {
  return (
    <svg className="home-shortcut-svg home-shortcut-watch-icon" viewBox="0 0 40 40" aria-hidden="true" style={{ width: 22, height: 22 }}>
      <path d="M7 15h26v20H7z" fill="#15131F" stroke="#FFC928" strokeWidth="1.8" strokeLinejoin="round" />
      <g className="home-shortcut-watch-clapper">
        <path d="m5 12 25-7 4 8-25 7z" fill="#4936D5" stroke="#7565EA" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="m10 10.6 4.2 3.3m2-5 4.2 3.3m2-5 4.2 3.3" stroke="#A9A5B8" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d="m17 21 8 4.5-8 4.5z" fill="#FFC928" />
    </svg>
  );
}

function ContestLeaderboardIcon({ size = 26 }: { size?: number }) {
  return (
    <svg className="home-shortcut-svg home-shortcut-contest-icon" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ width: size, height: size }}>
      <path d="m20 3.5 2.1 4.2 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7L20 3.5Z" fill="#FFC928" stroke="#FFD84D" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M5 21.5h9v12H5z" fill="#4936D5" stroke="#7565EA" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M15.5 17h9v16.5h-9z" fill="#5B48E8" stroke="#7565EA" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M26 24h9v9.5h-9z" fill="#7565EA" stroke="#A9A5B8" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M3.5 35h33" stroke="#A9A5B8" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function FriendsShortcutIcon({ size = 26 }: { size?: number }) {
  return (
    <svg className="home-shortcut-svg home-shortcut-friends-icon" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ width: size, height: size }}>
      <path d="M4 34c0-5.2 2.3-8.4 5.5-8.4 2.3 0 4.1 1.7 5 4.5-.8 1.7-1.3 3.7-1.4 5.9H4z" fill="#FFC928" />
      <path d="M26 30.1c.9-2.8 2.7-4.5 5-4.5 3.2 0 5.5 3.2 5.5 8.4h-9.1c-.1-2.2-.6-4.2-1.4-5.9Z" fill="#7565EA" />
      <path d="M12 34c0-7.2 3.4-11.7 8-11.7s8 4.5 8 11.7v2H12z" fill="#4936D5" />
      <circle cx="9.5" cy="17" r="4" fill="#FFC928" />
      <circle cx="30.5" cy="17" r="4" fill="#7565EA" />
      <circle cx="20" cy="12.5" r="5" fill="#7565EA" />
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
          <button type="button" onClick={() => setLocation('/leaderboard')} aria-label="Open Earning Contest" style={{ boxSizing: 'border-box', width: '100%', height: 'auto', minHeight: 0, minWidth: 0, padding: '10px 10px', border: 0, borderRadius: 24, background: '#4936D5', color: '#fff', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'stretch', boxShadow: 'none', overflow: 'visible' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 'clamp(10px, 3.2vw, 14px)', lineHeight: 1.05, fontWeight: 900, whiteSpace: 'normal' }}><ContestLeaderboardIcon size={26} /><span>Earning Contest</span></span>
            <span style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 4px', marginTop: 8, fontSize: 12, lineHeight: 1.2 }}><span>Weekly</span><strong style={{ color: '#FFC928' }}>$0.50</strong><span>Monthly</span><strong style={{ color: '#FFC928' }}>$5.00</strong><span>Referral</span><strong style={{ color: '#FFC928' }}>$10.00</strong></span>
            <span style={{ marginTop: 7, padding: '6px 7px', borderRadius: 12, background: 'rgba(255,255,255,.16)', fontSize: 11, lineHeight: 1.15, fontWeight: 800 }}>Today: 0/3 steps done</span>
            <span style={{ marginTop: 5, fontSize: 10, lineHeight: 1.15, fontWeight: 700 }}>Weekly ends in 5d 20h</span>
            <span style={{ marginTop: 'auto', paddingTop: 5, color: '#FFC928', fontSize: 13, fontWeight: 900 }}>View contest ›</span>
          </button>
          <button type="button" onClick={() => setLocation('/affiliates')} aria-label="Refer and Earn" style={{ boxSizing: 'border-box', width: '100%', height: 'auto', minHeight: 0, minWidth: 0, padding: '10px 10px', border: 0, borderRadius: 24, background: '#FFC928', color: '#101015', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'stretch', boxShadow: 'none', overflow: 'visible' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 'clamp(11px, 3.5vw, 15px)', lineHeight: 1.05, fontWeight: 900, whiteSpace: 'normal' }}><FriendsShortcutIcon size={26} /><span>Refer &amp; Earn</span></span>
            <strong style={{ marginTop: 10, fontSize: 'clamp(42px, 13vw, 62px)', lineHeight: .9, letterSpacing: '-.06em' }}>{inviteCommissionPercent === null ? '—' : `${inviteCommissionPercent}%`}</strong>
            <span style={{ marginTop: 8, fontSize: 12, fontWeight: 800, lineHeight: 1.25 }}>of everything your friends earn, forever</span>
            <span style={{ marginTop: 'auto', paddingTop: 5, fontSize: 13, fontWeight: 900 }}>Invite friends ›</span>
          </button>
        </section>

        <section aria-label="Promo code" style={{ marginBottom: 12 }}>
          <PromoCodeInput />
        </section>

        <section id="home-ad-watch" aria-label="Ad watch" style={{ marginBottom: 18, scrollMarginTop: 12 }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 7, margin: '0 0 8px 4px', color: '#fff', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}><FilmShortcutIcon />Daily bonus and ads</h2>
          <AdWatchingSection user={user} hideTitle />
        </section>

        <section id="daily-quests" aria-label="Daily quests" style={{ marginBottom: 18, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 0 8px 4px', color: '#fff', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}>Daily quests</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <DailyCheckinCard />
            <DailyMissionTasks />
            <StarterTasksSection hideTitle />
          </div>
        </section>

        <button type="button" onClick={() => setLocation('/mission')} className="angular-page-card home-card-surface" style={{ width: '100%', minHeight: 52, padding: '0 14px', border: 0, color: '#fff', fontSize: 13, fontWeight: 900, cursor: 'pointer' }}>
          Open daily quests and game missions
        </button>
      </main>
    </Layout>
  );
}
