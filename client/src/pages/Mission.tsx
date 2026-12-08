import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import Layout from '@/components/Layout';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import DailyCheckinCard from '@/components/DailyCheckinCard';

export default function Mission() {
  const [location, setLocation] = useLocation();
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'ad-watch') {
      setLocation('/?section=ad-watch');
      return;
    }
    if (section === 'game-tasks' || section === 'social-tasks' || section === 'all-tasks') {
      setLocation(`/?section=${section}`);
      return;
    }

    const targetId = section === 'daily-quests' ? 'daily-quests'
      : null;
    if (targetId) {
      window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [location]);

  return (
    <Layout>
      <main className="mission-page max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <header style={{ margin: '2px 4px 14px' }}>
          <h1 style={{ margin: 0, color: '#EFEFEF', fontSize: 'clamp(27px, 7vw, 34px)', lineHeight: 1.02, fontWeight: 950, letterSpacing: '-0.05em' }}>
            Daily quests<br />
            <span style={{ background: 'linear-gradient(90deg,#F9D601,#FFE45C)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Earn rewards every day</span>
          </h1>
          <p style={{ margin: '8px 0 0', color: 'rgba(239, 239, 239,0.68)', fontSize: 12, lineHeight: 1.4 }}>Complete daily quests and get rewards.</p>
        </header>

        <section id="daily-quests" className="section-group--daily" aria-label="Daily quests" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <DailyCheckinCard />
            <DailyMissionTasks />
            <StarterTasksSection hideTitle />
          </div>
        </section>

        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
      </main>
    </Layout>
  );
}
