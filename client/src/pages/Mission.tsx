import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import Layout from '@/components/Layout';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import TelegramEarningsSection from '@/components/TelegramEarningsSection';
import CreatePanel from '@/components/CreatePanel';
import PromoCodeInput from '@/components/PromoCodeInput';
import { useAdmin } from '@/hooks/useAdmin';


export default function Mission() {
  const [location, setLocation] = useLocation();
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const { isAdmin } = useAdmin();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const params = new URLSearchParams(location.split('?')[1] ?? '');
    const section = params.get('section');
    if (section === 'ad-watch') {
      setLocation('/?section=ad-watch');
      return;
    }
    if (params.get('create') === '1') {
      setCreateTaskOpen(true);
      params.delete('create');
      const query = params.toString();
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    }
  }, [location, setLocation]);

  return (
    <Layout>
      <main className="mission-page max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <header style={{ margin: '2px 4px 14px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 'clamp(27px, 7vw, 34px)', lineHeight: 1.02, fontWeight: 950, letterSpacing: '-0.05em' }}>
            Missions<br />
            <span style={{ background: 'linear-gradient(90deg,#326B9C,#55A8E8)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Earn rewards every day</span>
          </h1>
        </header>

        <PromoCodeInput />

        <section id="daily-quests" className="section-group--daily" aria-label="Daily quests" style={{ marginTop: 16, marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 4px 9px', color: '#fff', fontSize: 15, lineHeight: 1.1, fontWeight: 950, letterSpacing: '0.04em' }}>DAILY QUESTS</h2>
          <div className="angular-page-card" style={{ marginBottom: 11, padding: '3px 12px', background: 'linear-gradient(145deg, rgba(255,255,255,0.085), rgba(255,255,255,0.035))', border: 'none' }}>
            <DailyCheckinCard grouped />
            <DailyMissionTasks grouped />
            <StarterTasksSection hideTitle grouped />
          </div>
        </section>

        <section id="mission-telegram-earnings" aria-label="Telegram earnings" style={{ scrollMarginTop: 12 }}>
          <TelegramEarningsSection user={user} />
        </section>

        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        {isAdmin && <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />}
      </main>
    </Layout>
  );
}
