import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import GameFarmingSection from '@/components/GameFarmingSection';
import Layout from '@/components/Layout';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import CreatePanel from '@/components/CreatePanel';

export default function Mission() {
  const [location] = useLocation();
  const [activeTaskTab, setActiveTaskTab] = useState<'all' | 'game' | 'social'>('all');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'game-tasks') setActiveTaskTab('game');
    else if (section === 'social-tasks') setActiveTaskTab('social');
    else if (section === 'all-tasks') setActiveTaskTab('all');

    const targetId = section === 'daily-quests' ? 'daily-quests'
      : section === 'game-tasks' ? 'game-tasks'
      : section === 'social-tasks' ? 'social-tasks'
      : null;
    if (targetId) {
      window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [location]);

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <section aria-label="Mission overview" style={{ marginBottom: 16 }}>
          <h1 style={{ margin: '0 0 5px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Mission</h1>
          <p style={{ margin: 0, color: 'rgba(255,255,255,0.62)', fontSize: 13, lineHeight: 1.4, fontWeight: 650 }}>
            Complete daily quests, game tasks and social missions to earn rewards.
          </p>
        </section>

        <section id="daily-quests" aria-label="Daily quests" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete daily quests and get rewards.</p>
          <DailyCheckinCard />
          <DailyMissionTasks />
          <StarterTasksSection hideTitle />
        </section>

        <FeaturedTasksSection />
        <GameFarmingSection />

        <section id="game-tasks" aria-label="Game and social tasks" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <span id="social-tasks" style={{ display: 'block', height: 0, scrollMarginTop: 12 }} />
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete game and social tasks to get rewards.</p>
          <div role="tablist" aria-label="Task category" style={{ display: 'flex', gap: 6, padding: 4, marginBottom: 12, background: '#1C1C1E', borderRadius: 16 }}>
            {(['all', 'game', 'social'] as const).map((tab) => {
              const selected = activeTaskTab === tab;
              const label = tab === 'all' ? 'All' : tab === 'game' ? 'Game' : 'Social';
              return <button key={tab} type="button" role="tab" aria-selected={selected} onClick={() => setActiveTaskTab(tab)} className="angular-cut-control" style={{ flex: 1, minHeight: 38, padding: '0 8px', border: 0, borderRadius: 12, background: selected ? 'linear-gradient(90deg, #3d1580, #6b21a8)' : '#323136', color: selected ? '#fff' : 'rgba(255,255,255,0.68)', fontSize: 13, fontWeight: 850, cursor: 'pointer' }}>{label}</button>;
            })}
          </div>
          {activeTaskTab === 'all' && <AdvertiserTaskFeed kind="all" title="All Tasks" hideTitle />}
          {activeTaskTab === 'game' && <AdvertiserTaskFeed kind="game" title="Game Tasks" hideTitle />}
          {activeTaskTab === 'social' && <AdvertiserTaskFeed kind="social" title="Social Tasks" taskType="channel" hideTitle />}
          <button type="button" aria-label="Add your task" onClick={() => setCreateTaskOpen(true)} className="angular-cut-control" style={{ width: '100%', minHeight: 44, marginTop: 4, padding: '0 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#fff', background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)', border: 0, fontSize: 13, fontWeight: 900, letterSpacing: '0.04em', cursor: 'pointer' }}>
            <Plus size={16} strokeWidth={3} aria-hidden="true" />ADD YOUR TASK
          </button>
        </section>

        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
