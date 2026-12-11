import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import AdWatchingSection from '@/components/AdWatchingSection';
import LiveWithdrawalsTicker from '@/components/LiveWithdrawalsTicker';
import DailySiteVisits from '@/components/DailySiteVisits';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';

function ContestLeaderboardIcon({ size = 26 }: { size?: number }) {
  return (
    <svg className="home-shortcut-svg home-shortcut-contest-icon" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ width: size, height: size }}>
      <path d="m20 3.5 2.1 4.2 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7L20 3.5Z" fill="#facc15" stroke="#fde68a" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M5 21.5h9v12H5z" fill="#0e7490" stroke="#67e8f9" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M15.5 17h9v16.5h-9z" fill="#6d28d9" stroke="#c4b5fd" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M26 24h9v9.5h-9z" fill="#be185d" stroke="#f9a8d4" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M3.5 35h33" stroke="#e0e7ff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function Home() {
  const [location, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: weeklyContest } = useQuery<any>({ queryKey: ['/api/leaderboard/ad-watch-weekly'], staleTime: 15_000, refetchInterval: 30_000 });
  const [contestNow, setContestNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setContestNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remainingMs = weeklyContest?.endDate ? Math.max(0, new Date(weeklyContest.endDate).getTime() - contestNow) : 0;
  const remainingDays = Math.floor(remainingMs / 86400000);
  const remainingHours = Math.floor((remainingMs % 86400000) / 3600000);
  const remainingMinutes = Math.floor((remainingMs % 3600000) / 60000);
  const remainingSeconds = Math.floor((remainingMs % 60000) / 1000);
  const contestCountdown = weeklyContest?.endDate
    ? `${remainingDays}d ${remainingHours}h ${remainingMinutes}m ${remainingSeconds}s`
    : '—';

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'game-tasks' || section === 'social-tasks' || section === 'all-tasks') {
      setLocation(`/mission?section=${section}`);
      return;
    }
    const targetId = section === 'ad-watch' ? 'home-ad-watch'
      : null;
    if (targetId) window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [location]);



  return (
    <Layout>
      <main className="home-page max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <div style={{ marginBottom: 10 }}>
          <BalanceDashboard showEarnings={false} />
        </div>
        <LiveWithdrawalsTicker />

        <section aria-label="Weekly contest" style={{ margin: '10px 0 16px' }}>
          <button type="button" onClick={() => setLocation('/leaderboard')} aria-label="Open $0.5 USDT weekly contest ranking" style={{ boxSizing: 'border-box', width: '100%', minHeight: 46, padding: '5px 12px', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 16, background: 'linear-gradient(120deg, #075E54 0%, #0F766E 52%, #0D9488 100%)', color: '#fff', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, boxShadow: '0 6px 16px rgba(4,72,65,0.28)' }}>
            <ContestLeaderboardIcon size={30} />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: 1 }}>
              <strong style={{ fontSize: 14, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.01em' }}>$0.5 USDT Contest</strong>
              <span style={{ fontSize: 10, lineHeight: 1.15, fontWeight: 750, color: 'rgba(255,255,255,0.78)', fontVariantNumeric: 'tabular-nums' }}>Ending in {contestCountdown}</span>
            </span>
            <span style={{ flex: '0 0 auto', fontSize: 11, lineHeight: 1, fontWeight: 900, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>You #{weeklyContest?.userRank?.rank || '—'}</span>
          </button>
        </section>

        <FeaturedTasksSection />

        <section id="home-ad-watch" aria-label="Ad watch" style={{ marginBottom: 18, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 0 5px', textAlign: 'center', background: 'linear-gradient(90deg,#9657f5,#e143a7)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', fontSize: 'clamp(27px, 7vw, 34px)', lineHeight: 1.02, fontWeight: 950, letterSpacing: '-0.05em' }}>Viewing Ads</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(235,232,242,0.68)', fontSize: 12, lineHeight: 1.4, textAlign: 'center' }}>Get paid for watching short Ads on telegram</p>
          <AdWatchingSection user={user} hideTitle />
        </section>


        <DailySiteVisits />

        <button type="button" onClick={() => setLocation('/leaderboard')} className="angular-page-card home-card-surface" style={{ width: '100%', minHeight: 52, padding: '0 14px', border: 0, color: '#fff', fontSize: 13, fontWeight: 900, cursor: 'pointer' }}>
          View ranks
        </button>
      </main>
    </Layout>
  );
}
