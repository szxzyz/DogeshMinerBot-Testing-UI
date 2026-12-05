import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import Layout from '@/components/Layout';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import AdWatchingSection from '@/components/AdWatchingSection';
import CreatePanel from '@/components/CreatePanel';
import PromoCodeInput from '@/components/PromoCodeInput';

type MissionTab = 'daily' | 'game' | 'social';

export default function Mission() {
  const [location] = useLocation();
  const [activeTaskTab, setActiveTaskTab] = useState<MissionTab>('daily');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'game-tasks') setActiveTaskTab('game');
    else if (section === 'social-tasks') setActiveTaskTab('social');
    else if (section === 'all-tasks' || section === 'daily-quests') setActiveTaskTab('daily');

    const targetId = section === 'daily-quests' ? 'daily-quests'
      : section === 'game-tasks' || section === 'social-tasks' || section === 'all-tasks' ? 'mission-tabs'
      : null;
    if (targetId) {
      window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [location]);

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <section aria-label="Promo code" style={{ marginBottom: 16 }}>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Enter promo codes and get rewards.</p>
          <PromoCodeInput />
        </section>

        <button type="button" aria-label="Add your task" onClick={() => setCreateTaskOpen(true)} className="angular-cut-control" style={{ width: '100%', minHeight: 44, marginBottom: 12, padding: '0 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#fff', background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)', border: 0, fontSize: 13, fontWeight: 900, letterSpacing: '0.04em', cursor: 'pointer' }}>
          <Plus size={16} strokeWidth={3} aria-hidden="true" />ADD YOUR TASK
        </button>

        <section id="mission-tabs" aria-label="Mission categories" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <div role="tablist" aria-label="Mission category" style={{ display: 'flex', gap: 6, padding: 4, marginBottom: 12, background: '#1C1C1E', borderRadius: 16 }}>
            {(['daily', 'game', 'social'] as const).map((tab) => {
              const selected = activeTaskTab === tab;
              const label = tab === 'daily' ? 'Daily' : tab === 'game' ? 'Game' : 'Social';
              return <button key={tab} type="button" role="tab" aria-selected={selected} onClick={() => setActiveTaskTab(tab)} className="angular-cut-control" style={{ flex: 1, minHeight: 38, padding: '0 8px', border: 0, borderRadius: 12, background: selected ? 'linear-gradient(90deg, #168cff, #2878df)' : '#323136', color: selected ? '#fff' : 'rgba(255,255,255,0.68)', fontSize: 13, fontWeight: 850, cursor: 'pointer' }}>{label}</button>;
            })}
          </div>

          {activeTaskTab === 'daily' && (
            <>
              <section id="daily-quests" aria-label="Daily quests" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
                <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete daily quests and get rewards.</p>
                <DailyCheckinCard />
                <DailyMissionTasks />
                <StarterTasksSection hideTitle />
              </section>
              <section aria-label="All tasks" style={{ marginBottom: 20 }}>
                <AdvertiserTaskFeed kind="all" title="All Tasks" hideTitle />
              </section>
              <section id="mission-ad-watch" aria-label="Viewing Ads" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
                <header className="mb-3">
                  <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Get paid for watching short Ads on telegram</p>
                </header>
                <AdWatchingSection user={user} hideTitle />
              </section>
            </>
          )}
          {activeTaskTab === 'game' && <AdvertiserTaskFeed kind="game" title="Game Tasks" hideTitle />}
          {activeTaskTab === 'social' && <AdvertiserTaskFeed kind="social" title="Social Tasks" taskType="channel" hideTitle />}
        </section>

        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
