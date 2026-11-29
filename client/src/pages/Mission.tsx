import { useState } from 'react';
import { Plus } from 'lucide-react';
import Layout from '@/components/Layout';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import { StarterTasksSection } from '@/components/DailyMissionTasks';
import DailyMissionTasks from '@/components/DailyMissionTasks';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import PromoCodeInput from '@/components/PromoCodeInput';
import CreatePanel from '@/components/CreatePanel';
import { CLOVER_ACTION_BACKGROUND } from '@/lib/cardTheme';

export default function Mission() {
  const [createTaskOpen, setCreateTaskOpen] = useState(() => new URLSearchParams(window.location.search).get('open') === 'create');
  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-24 text-white">
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, margin: '0 0 10px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>TASKS</h1>
            <button
              type="button"
              aria-label="Add Task"
              onClick={() => setCreateTaskOpen(true)}
              className="angular-cut-control"
              style={{ minHeight: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0, padding: '0 12px', borderRadius: 12, color: '#fff', background: CLOVER_ACTION_BACKGROUND, border: 'none', fontSize: 12, fontWeight: 900, cursor: 'pointer', boxShadow: '0 5px 14px rgba(79,70,229,0.24)' }}
            >
              <Plus size={15} strokeWidth={3} aria-hidden="true" />Add Task
            </button>
        </header>

        <div style={{ marginBottom: 12 }}>
          <PromoCodeInput />
        </div>

        <section aria-labelledby="daily-quests-title" style={{ marginBottom: 16 }}>
          <h2 id="daily-quests-title" style={{ margin: '0 0 8px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Daily Quests</h2>
          <DailyCheckinCard />
          <DailyMissionTasks />
          <StarterTasksSection hideTitle />
        </section>

        <section aria-labelledby="community-tasks-title" style={{ marginBottom: 12 }}>
          <h2 id="community-tasks-title" style={{ margin: '0 0 10px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Community Tasks</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <AdvertiserTaskFeed kind="game" title="Bot Tasks" hideTitle hideEmptyState />
            <AdvertiserTaskFeed kind="social" title="Social Tasks" taskType="channel" hideTitle hideEmptyState />
          </div>
        </section>

        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
