import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Gamepad2, Send } from 'lucide-react';
import { useLocation } from 'wouter';
import { formatUserReward } from '@/lib/rewardFormat';

interface FeaturedTask {
  id: string;
  taskType: string;
  title: string;
  rewardUSD?: number;
  rewardGems?: number;
  isAdminTask: boolean;
}

export default function FeaturedTasksSection() {
  const [, setLocation] = useLocation();
  const { data, isLoading } = useQuery<{ tasks?: FeaturedTask[] }>({
    queryKey: ['/api/tasks/home/unified'],
    queryFn: async () => {
      const response = await fetch('/api/tasks/home/unified', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load tasks');
      return response.json();
    },
    retry: false,
    staleTime: 30_000,
  });
  const tasks = (data?.tasks || [])
    .filter((task) => task.isAdminTask && (task.taskType === 'channel' || task.taskType === 'bot'))
    .slice(0, 1);

  const openTasks = (taskType?: string) => {
    const section = taskType === 'channel' ? 'social-tasks' : taskType === 'bot' ? 'game-tasks' : undefined;
    setLocation(section ? `/mission?section=${section}` : '/mission?section=daily-quests');
  };

  return (
    <section aria-labelledby="featured-tasks-title" style={{ marginBottom: 20 }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, margin: '0 2px 9px' }}>
        <h2 id="featured-tasks-title" style={{ margin: 0, color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.025em' }}>Featured tasks</h2>
        <button type="button" onClick={() => openTasks()} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '4px 0 4px 8px', border: 0, background: 'transparent', color: '#c084fc', fontSize: 12, fontWeight: 850, whiteSpace: 'nowrap', cursor: 'pointer' }}>All task <ChevronRight size={15} /></button>
      </header>
      {isLoading ? (
        <div role="status" style={{ padding: '16px 12px', color: 'rgba(255,255,255,0.48)', fontSize: 12, textAlign: 'center' }}>Loading tasks…</div>
      ) : tasks.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {tasks.map((task) => {
            const isGame = task.taskType === 'bot';
            const reward = Number(task.rewardUSD ?? task.rewardGems ?? 0);
            return (
              <button key={task.id} type="button" onClick={() => openTasks(task.taskType)} className="angular-page-card home-card-surface" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 58, padding: '9px 11px', border: '1px solid rgba(255,255,255,0.06)', color: '#fff', textAlign: 'left', cursor: 'pointer' }}>
                <span className="angular-cut-control" style={{ width: 34, height: 34, flexShrink: 0, display: 'grid', placeItems: 'center', background: isGame ? 'rgba(168,85,247,0.15)' : 'rgba(59,130,246,0.12)', color: isGame ? '#c084fc' : '#93c5fd' }}>
                  {isGame ? <Gamepad2 size={17} /> : <Send size={16} />}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', overflow: 'hidden', color: '#fff', fontSize: 13, lineHeight: 1.2, fontWeight: 850, textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{task.title}</span>
                  <span style={{ display: 'block', marginTop: 4, color: 'rgba(255,255,255,0.45)', fontSize: 10, fontWeight: 750 }}>{isGame ? 'Game task' : 'Social task'}</span>
                </span>
                <span style={{ flexShrink: 0, color: '#f4ce48', fontSize: 12, fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>${formatUserReward(reward)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="angular-page-card home-card-surface" style={{ padding: '13px 12px', color: 'rgba(255,255,255,0.48)', fontSize: 12, textAlign: 'center' }}>No featured tasks right now.</div>
      )}
    </section>
  );
}
