import { useEffect, useState } from 'react';
import { LoaderCircle, Plus } from 'lucide-react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import Layout from '@/components/Layout';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import AdWatchingSection from '@/components/AdWatchingSection';
import CreatePanel from '@/components/CreatePanel';
import SpinSheet from '@/components/SpinSheet';

type MissionTab = 'daily' | 'game' | 'social';
type Prize = { type: string; amount: number; label: string; oddsPercent: number };
type SpinStatus = { freeSpinAvailable: boolean; referralSpins: number; activeFriends: number; cooldownHours: number; nextFreeSpinAt: string | null; prizes: Prize[] };

function formatSpinCountdown(nextFreeSpinAt: string, now: number) {
  const seconds = Math.max(0, Math.floor((new Date(nextFreeSpinAt).getTime() - now) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function Mission() {
  const [location] = useLocation();
  const [activeTaskTab, setActiveTaskTab] = useState<MissionTab>('daily');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [spinOpen, setSpinOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: spinStatus } = useQuery<SpinStatus>({ queryKey: ['/api/spin/status'], staleTime: 15_000, refetchInterval: 30_000 });
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const freeSpinCountdown = spinStatus?.nextFreeSpinAt ? formatSpinCountdown(spinStatus.nextFreeSpinAt, now) : null;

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
        <button type="button" aria-label="Add your task" onClick={() => setCreateTaskOpen(true)} className="angular-cut-control" style={{ width: '100%', minHeight: 44, marginBottom: 12, padding: '0 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#fff', background: 'linear-gradient(90deg, #38bdf8, #0ea5e9)', border: 0, fontSize: 13, fontWeight: 900, letterSpacing: '0.04em', cursor: 'pointer' }}>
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
                <article className="angular-page-card" style={{ width: '100%', boxSizing: 'border-box', padding: '11px 12px', background: '#1E1E26', border: 'none', borderRadius: 18, boxShadow: '0 5px 14px rgba(0,0,0,0.16)', marginBottom: 9 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div aria-hidden="true" style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#ef4444' }}>
                      <LoaderCircle size={27} strokeWidth={2.4} style={{ animation: 'spin 1.2s linear infinite' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: '#fff', fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>Lucky Spin</div>
                      <div className="card-reward-amount" aria-label={freeSpinCountdown ? `Next free spin in ${freeSpinCountdown}` : 'Spin reward'} style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 5, color: '#22c55e', fontVariantNumeric: 'tabular-nums' }}>{freeSpinCountdown ?? 'Up to 0.05 USD or TON'}</div>
                    </div>
                    <button type="button" onClick={() => setSpinOpen(true)} className="angular-cut-control" style={{ background: 'linear-gradient(90deg, #168cff, #2878df)', color: '#fff', border: 'none', minWidth: 92, height: 38, padding: '0 10px', borderRadius: 20, fontSize: 12, fontWeight: 850, cursor: 'pointer', flexShrink: 0, whiteSpace: 'nowrap' }}>
                      Spin
                    </button>
                  </div>
                </article>
                <DailyMissionTasks />
                <StarterTasksSection hideTitle />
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
        <SpinSheet open={spinOpen} onClose={() => setSpinOpen(false)} status={spinStatus} />
      </main>
    </Layout>
  );
}
