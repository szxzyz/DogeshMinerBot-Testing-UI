import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleHelp } from 'lucide-react';
import Layout from '@/components/Layout';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import { StarterTasksSection } from '@/components/DailyMissionTasks';
import AdWatchingSection from '@/components/AdWatchingSection';
import CreatePanel from '@/components/CreatePanel';

type MissionFilter = 'all' | 'ads' | 'partner' | 'social' | 'games' | 'special';
type TaskRecord = { taskType?: string; claimed?: boolean };

const FILTERS: { id: MissionFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'ads', label: 'Ads' },
  { id: 'partner', label: 'Partner' },
  { id: 'social', label: 'Social' },
  { id: 'games', label: 'Games' },
  { id: 'special', label: 'Special' },
];

export default function Mission() {
  const [filter, setFilter] = useState<MissionFilter>('all');
  const [showHelp, setShowHelp] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(() => new URLSearchParams(window.location.search).get('open') === 'create');
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: taskData } = useQuery<{ tasks?: TaskRecord[] }>({ queryKey: ['/api/tasks/home/unified'], retry: false });
  const { data: starterData } = useQuery<{ tasks?: TaskRecord[] }>({ queryKey: ['/api/starter-tasks'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], retry: false });
  const { data: appConfig } = useQuery<any>({ queryKey: ['/api/config/app'], retry: false });

  const tasks = taskData?.tasks ?? [];
  const starterTasks = starterData?.tasks ?? [];
  const adProviderCount = useMemo(() => {
    if (!appSettings || !appConfig) return 0;
    return [
      appSettings.adsgramEnabled !== false && Boolean(appConfig.adsgramRewardBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID),
      appSettings.monetagEnabled !== false && Boolean(appConfig.monetagZoneId || import.meta.env.VITE_MONETAG_ZONE_ID || import.meta.env.MONETAG_ZONE_ID),
      appSettings.gigapubEnabled !== false,
      appSettings.usladsEnabled !== false,
    ].filter(Boolean).length;
  }, [appSettings, appConfig]);

  const counts: Record<MissionFilter, number> = {
    all: 1 + adProviderCount + tasks.length + starterTasks.length,
    ads: 1 + adProviderCount,
    partner: tasks.filter(task => task.taskType === 'partner').length,
    social: tasks.filter(task => task.taskType === 'channel').length,
    games: tasks.filter(task => task.taskType === 'bot').length,
    special: starterTasks.length,
  };

  const showAll = filter === 'all';

  return (
    <Layout onAddTask={() => setCreateTaskOpen(true)}>
      <main className="max-w-md mx-auto px-4 pt-2 pb-24 text-white">
        <header style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h1 style={{ margin: 0, color: '#fff', fontSize: 27, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.025em' }}>TASKS</h1>
            <button
              type="button"
              aria-label="How tasks work"
              aria-expanded={showHelp}
              onClick={() => setShowHelp(value => !value)}
              style={{ width: 38, height: 38, borderRadius: 999, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#fff', background: '#23232d', border: '1px solid rgba(255,255,255,0.08)' }}
            >
              <CircleHelp size={19} aria-hidden="true" />
            </button>
          </div>
          {showHelp && (
            <div role="status" style={{ marginTop: 10, padding: '10px 12px', borderRadius: 14, color: 'rgba(255,255,255,0.68)', background: '#1E1E26', border: '1px solid rgba(65,205,157,0.28)', fontSize: 12, lineHeight: 1.45 }}>
              Choose a category, complete a task, and collect Gold when the app verifies it.
            </div>
          )}
        </header>

        <div role="tablist" aria-label="Task categories" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 5, margin: '0 -2px 14px', scrollbarWidth: 'none' }}>
          {FILTERS.map(item => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(item.id)}
                style={{ flex: '0 0 auto', minHeight: 42, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0 12px', borderRadius: 18, color: active ? '#fff' : 'rgba(255,255,255,0.58)', background: active ? '#252530' : 'transparent', border: active ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(255,255,255,0.13)', fontSize: 13, fontWeight: active ? 750 : 600, whiteSpace: 'nowrap' }}
              >
                <span>{item.label}</span>
                <span style={{ minWidth: 23, height: 21, padding: '0 5px', display: 'inline-grid', placeItems: 'center', borderRadius: 999, color: active ? '#fff' : 'rgba(255,255,255,0.58)', border: active ? '1px solid rgba(255,255,255,0.7)' : '1px solid rgba(255,255,255,0.26)', fontSize: 10, fontWeight: 800, lineHeight: 1 }}>{counts[item.id]}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(showAll || filter === 'ads') && <AdWatchingSection user={user} hideTitle sectionTitle="Ad Watch" />}
          {(showAll || filter === 'partner') && <AdvertiserTaskFeed kind="partner" title="Partner Tasks" hideTitle />}
          {(showAll || filter === 'social') && <AdvertiserTaskFeed kind="social" title="Social Tasks" hideTitle />}
          {(showAll || filter === 'games') && <AdvertiserTaskFeed kind="game" title="Game Tasks" hideTitle />}
          {(showAll || filter === 'special') && <StarterTasksSection hideTitle />}
        </div>

        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
