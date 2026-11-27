import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import Layout from '@/components/Layout';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import { StarterTasksSection } from '@/components/DailyMissionTasks';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import PromoCodeInput from '@/components/PromoCodeInput';
import CreatePanel from '@/components/CreatePanel';

type MissionFilter = 'all' | 'social' | 'game' | 'surfing';
type TaskRecord = { taskType?: string; claimed?: boolean };

const FILTERS: { id: MissionFilter; label: string; taskType?: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'social', label: 'Social', taskType: 'channel' },
  { id: 'game', label: 'Game', taskType: 'bot' },
  { id: 'surfing', label: 'Surfing', taskType: 'partner' },
];

export default function Mission() {
  const [filter, setFilter] = useState<MissionFilter>('all');
  const [createTaskOpen, setCreateTaskOpen] = useState(() => new URLSearchParams(window.location.search).get('open') === 'create');
  const { data: taskData } = useQuery<{ tasks?: TaskRecord[] }>({ queryKey: ['/api/tasks/home/unified'], retry: false });
  const tasks = taskData?.tasks ?? [];
  const counts: Record<MissionFilter, number> = {
    all: tasks.length,
    social: tasks.filter(task => task.taskType === 'channel').length,
    game: tasks.filter(task => task.taskType === 'bot').length,
    surfing: tasks.filter(task => task.taskType === 'partner').length,
  };

  const selected = FILTERS.find(item => item.id === filter);
  const showAll = filter === 'all';

  return (
    <Layout>
      <main className="max-w-md mx-auto px-4 pt-2 pb-24 text-white">
        <header style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h1 style={{ margin: 0, color: '#fff', fontSize: 27, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>Tasks</h1>
            <button
              type="button"
              aria-label="Add Task"
              onClick={() => setCreateTaskOpen(true)}
              className="angular-cut-control"
              style={{ minHeight: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0, padding: '0 12px', borderRadius: 12, color: '#fff', background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 12, fontWeight: 900, cursor: 'pointer' }}
            >
              <Plus size={15} strokeWidth={3} aria-hidden="true" />Add Task
            </button>
          </div>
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
                className="angular-cut-control"
                style={{ flex: '0 0 auto', minHeight: 42, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0 12px', borderRadius: 18, color: active ? '#fff' : 'rgba(255,255,255,0.68)', background: active ? '#353540' : '#1E1E26', border: 'none', fontSize: 13, fontWeight: active ? 750 : 600, whiteSpace: 'nowrap' }}
              >
                <span>{item.label}</span>
                <span style={{ minWidth: 23, height: 21, padding: '0 5px', display: 'inline-grid', placeItems: 'center', borderRadius: 999, color: active ? '#fff' : 'rgba(255,255,255,0.68)', background: active ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.07)', border: 'none', fontSize: 10, fontWeight: 800, lineHeight: 1 }}>{counts[item.id]}</span>
              </button>
            );
          })}
        </div>

        <DailyCheckinCard />
        <div style={{ marginBottom: 10 }}>
          <PromoCodeInput />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {showAll && <AdvertiserTaskFeed kind="social" title="Channel Tasks" hideTitle />}
          {showAll && <AdvertiserTaskFeed kind="game" title="Bot Tasks" hideTitle />}
          {showAll && <AdvertiserTaskFeed kind="partner" title="Surfing Tasks" hideTitle />}
          {showAll && <StarterTasksSection hideTitle />}
          {!showAll && selected?.taskType && (
            <AdvertiserTaskFeed
              kind={selected.taskType === 'bot' ? 'game' : selected.taskType === 'partner' ? 'partner' : 'social'}
              taskType={selected.taskType}
              title={`${selected.label} Tasks`}
              hideTitle
            />
          )}
        </div>

        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
