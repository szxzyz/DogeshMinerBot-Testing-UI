import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import AutumnEventCard from '@/components/AutumnEventCard';
import Layout from '@/components/Layout';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import CreatePanel from '@/components/CreatePanel';
import PromoCodeInput from '@/components/PromoCodeInput';
import { useAdmin } from '@/hooks/useAdmin';

type TaskTab = 'all' | 'game' | 'social';

export default function Mission() {
  const [location, setLocation] = useLocation();
  const [activeTaskTab, setActiveTaskTab] = useState<TaskTab>('all');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const { isAdmin } = useAdmin();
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
    if (section === 'game-tasks' || section === 'social-tasks' || section === 'all-tasks') {
      setActiveTaskTab(section === 'game-tasks' ? 'game' : section === 'social-tasks' ? 'social' : 'all');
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
          <p style={{ margin: '8px 0 0', color: 'rgba(235,232,242,0.68)', fontSize: 12, lineHeight: 1.4 }}>Complete quests, play games, and explore social tasks.</p>
        </header>

        <PromoCodeInput />

        <section id="daily-quests" className="section-group--daily" aria-label="Daily quests" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 4px 9px', color: '#fff', fontSize: 15, lineHeight: 1.1, fontWeight: 950, letterSpacing: '0.04em' }}>DAILY QUESTS</h2>
          <div className="angular-page-card" style={{ marginBottom: 11, padding: '3px 12px', background: 'linear-gradient(145deg, rgba(255,255,255,0.085), rgba(255,255,255,0.035))', border: 'none' }}>
            <DailyCheckinCard grouped />
            <DailyMissionTasks grouped />
            <StarterTasksSection hideTitle grouped />
          </div>
        </section>

        <section id="mission-tasks" aria-label="Game and social tasks" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 0 9px 4px', color: '#fff', fontSize: 17, fontWeight: 900 }}>Game &amp; social tasks</h2>
          <div role="tablist" aria-label="Task category" style={{ display: 'flex', gap: 6, padding: 4, marginBottom: 10, background: '#17212C', borderRadius: 16 }}>
            {(['all', 'game', 'social'] as const).map((tab) => {
              const selected = activeTaskTab === tab;
              const label = tab === 'all' ? 'All' : tab === 'game' ? 'Game' : 'Social';
              return <button key={tab} type="button" role="tab" aria-selected={selected} onClick={() => setActiveTaskTab(tab)} className="angular-cut-control" style={{ flex: 1, minHeight: 38, padding: '0 8px', border: 0, borderRadius: 12, background: selected ? 'linear-gradient(90deg, #25527C, #326B9C)' : '#1E2A36', color: selected ? '#fff' : 'rgba(255,255,255,0.68)', fontSize: 13, fontWeight: 850, cursor: 'pointer' }}>{label}</button>;
            })}
          </div>
          {isAdmin && (
            <button type="button" aria-label="Add your task" onClick={() => setCreateTaskOpen(true)} className="angular-cut-control mission-add-task-button" style={{ width: '100%', minHeight: 42, marginBottom: 10, padding: '0 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#fff', background: 'linear-gradient(90deg, #326B9C, #25527C)', border: 0, fontSize: 13, fontWeight: 900, letterSpacing: '0.04em', cursor: 'pointer' }}>
              <Plus size={16} strokeWidth={3} aria-hidden="true" />ADD YOUR TASK
            </button>
          )}
          {activeTaskTab === 'all' && <AdvertiserTaskFeed kind="all" title="All Tasks" hideTitle />}
          {activeTaskTab === 'game' && <AdvertiserTaskFeed kind="game" title="Game Tasks" hideTitle />}
          {activeTaskTab === 'social' && <AdvertiserTaskFeed kind="social" title="Social Tasks" taskType="channel" hideTitle />}
        </section>

        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        {isAdmin && <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />}
      </main>
    </Layout>
  );
}
