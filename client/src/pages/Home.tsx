import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import LiveWithdrawalsTicker from '@/components/LiveWithdrawalsTicker';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import PromoCodeInput from '@/components/PromoCodeInput';
import TelegramEarningsSection from '@/components/TelegramEarningsSection';

export default function Home() {
  const [location, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'game-tasks' || section === 'social-tasks' || section === 'all-tasks') {
      setLocation(`/mission?section=${section}`);
      return;
    }
    const targetId = section === 'ad-watch' ? 'home-telegram-earnings'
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

        <FeaturedTasksSection />

        <PromoCodeInput />

        <section id="home-telegram-earnings" aria-label="Telegram earnings" style={{ marginTop: 16, marginBottom: 18 }}>
          <TelegramEarningsSection user={user} />
        </section>


        <button type="button" onClick={() => setLocation('/leaderboard')} className="angular-page-card home-card-surface" style={{ width: '100%', minHeight: 52, padding: '0 14px', border: 0, color: '#fff', fontSize: 13, fontWeight: 900, cursor: 'pointer' }}>
          View ranks
        </button>
      </main>
    </Layout>
  );
}
