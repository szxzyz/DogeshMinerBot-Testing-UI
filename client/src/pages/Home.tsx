import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { CalendarCheck, Crown, Rocket, Settings, Trophy, Users } from 'lucide-react';
import DogsMiningCard from '@/components/DogsMiningCard';
import HomeReferenceSections from '@/components/HomeReferenceSections';
import Layout from '@/components/Layout';
import LiveWithdrawalsTicker from '@/components/LiveWithdrawalsTicker';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import PromoCodeInput from '@/components/PromoCodeInput';
import TelegramEarningsSection from '@/components/TelegramEarningsSection';

const SHORTCUTS = [
  { label: 'Referrals', path: '/affiliates', icon: <Users size={18} />, tone: 'green' },
  { label: 'Daily Check-in', path: '/tasks', icon: <CalendarCheck size={18} />, tone: 'amber' },
  { label: 'Mining Boosts', path: '/boosters', icon: <Rocket size={18} />, tone: '' },
  { label: 'VIP', path: '/vip', icon: <Crown size={18} />, tone: 'amber' },
  { label: 'Leaderboard', path: '/leaderboard', icon: <Trophy size={18} />, tone: 'amber' },
  { label: 'Settings', path: '/account', icon: <Settings size={18} />, tone: '' },
] as const;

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
      <main className="home-page game-page">
        <DogsMiningCard />

        {/* Game menu: additional sections */}
        <section aria-label="More sections" style={{ marginBottom: 12 }}>
          <div className="game-kicker" style={{ margin: '0 2px 8px' }}>BASE MENU</div>
          <div className="game-grid-3">
            {SHORTCUTS.map((item) => (
              <button
                key={item.path + item.label}
                type="button"
                onClick={() => setLocation(item.path)}
                className={`game-shortcut${item.tone === 'amber' ? ' game-shortcut--amber' : item.tone === 'green' ? ' game-shortcut--green' : ''}`}
                aria-label={item.label}
              >
                <span className="game-shortcut__icon">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        <HomeReferenceSections />
        <LiveWithdrawalsTicker />

        <FeaturedTasksSection />

        <PromoCodeInput />

        <section id="home-telegram-earnings" aria-label="Telegram earnings" style={{ marginTop: 16, marginBottom: 18 }}>
          <TelegramEarningsSection user={user} />
        </section>
      </main>
    </Layout>
  );
}
