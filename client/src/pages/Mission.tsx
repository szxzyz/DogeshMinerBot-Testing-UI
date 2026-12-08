import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import Layout from '@/components/Layout';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import CreatePanel from '@/components/CreatePanel';

type MissionTab = 'all' | 'game' | 'social';

export default function Mission() {
  const [location, setLocation] = useLocation();
  const [activeTaskTab, setActiveTaskTab] = useState<MissionTab>('all');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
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
    if (section === 'game-tasks') setActiveTaskTab('game');
    else if (section === 'social-tasks') setActiveTaskTab('social');
    else if (section === 'all-tasks') setActiveTaskTab('all');

    const targetId = section === 'daily-quests' ? 'daily-quests'
      : section === 'game-tasks' || section === 'social-tasks' || section === 'all-tasks' ? 'mission-tabs'
      : null;
    if (targetId) {
      window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [location]);

  return (
    <Layout>
      <main className="mission-page max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <header style={{ margin: '2px 4px 14px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 'clamp(27px, 7vw, 34px)', lineHeight: 1.02, fontWeight: 950, letterSpacing: '-0.05em' }}>
            Complete partner tasks<br />
            <span style={{ background: 'linear-gradient(90deg,#9657f5,#e143a7)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Get rewards to your balance</span>
          </h1>
          <p style={{ margin: '8px 0 0', color: 'rgba(235,232,242,0.68)', fontSize: 12, lineHeight: 1.4 }}>Rewards in dollars to your balance.</p>
        </header>

        <section id="daily-quests" className="section-group--daily" aria-label="Daily quests" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete daily quests and get rewards.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <DailyCheckinCard />
            <DailyMissionTasks />
            <StarterTasksSection hideTitle />
          </div>
        </section>

        <section id="mission-tabs" className="section-group--missions" aria-label="Mission categories" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <div role="tablist" aria-label="Mission category" style={{ display: 'flex', gap: 6, padding: 4, marginBottom: 12, background: '#101015', borderRadius: 16 }}>
            {(['all', 'game', 'social'] as const).map((tab) => {
              const selected = activeTaskTab === tab;
              const label = tab === 'all' ? 'All' : tab === 'game' ? 'Game' : 'Social';
              return <button key={tab} type="button" role="tab" aria-selected={selected} onClick={() => setActiveTaskTab(tab)} className="angular-cut-control" style={{ flex: 1, minHeight: 38, padding: '0 8px', border: 0, borderRadius: 12, background: selected ? 'linear-gradient(90deg, #4936D5, #5B48E8)' : '#15131F', color: selected ? '#fff' : 'rgba(255,255,255,0.68)', fontSize: 13, fontWeight: 850, cursor: 'pointer' }}>{label}</button>;
            })}
          </div>

          <button type="button" aria-label="Add your task" onClick={() => setCreateTaskOpen(true)} className="angular-cut-control mission-add-task-button" style={{ width: '100%', minHeight: 44, marginBottom: 12, padding: '0 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#fff', background: 'linear-gradient(90deg, #7565EA, #4936D5)', border: 0, fontSize: 13, fontWeight: 900, letterSpacing: '0.04em', cursor: 'pointer' }}>
            <Plus size={16} strokeWidth={3} aria-hidden="true" />ADD YOUR TASK
          </button>

          {activeTaskTab === 'all' && <AdvertiserTaskFeed kind="all" title="All Tasks" hideTitle />}
          {activeTaskTab === 'game' && <AdvertiserTaskFeed kind="game" title="Game Tasks" hideTitle />}
          {activeTaskTab === 'social' && <AdvertiserTaskFeed kind="social" title="Social Tasks" taskType="channel" hideTitle />}
        </section>

        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
