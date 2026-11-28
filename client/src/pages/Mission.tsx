import { useState } from 'react';
import { Plus } from 'lucide-react';
import Layout from '@/components/Layout';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import { StarterTasksSection } from '@/components/DailyMissionTasks';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import PromoCodeInput from '@/components/PromoCodeInput';
import CreatePanel from '@/components/CreatePanel';

export default function Mission() {
  const [createTaskOpen, setCreateTaskOpen] = useState(() => new URLSearchParams(window.location.search).get('open') === 'create');

  return (
    <Layout>
      <main className="max-w-md mx-auto px-4 pt-2 pb-24 text-white">
        <header style={{ margin: '0 0 10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h1 style={{ margin: 0, color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>TASKS</h1>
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

        <DailyCheckinCard />
        <div style={{ marginBottom: 10 }}>
          <PromoCodeInput />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <AdvertiserTaskFeed kind="social" title="Channel Tasks" hideTitle hideEmptyState />
          <AdvertiserTaskFeed kind="game" title="Bot Tasks" hideTitle hideEmptyState />
          <AdvertiserTaskFeed kind="partner" title="Surfing Tasks" hideTitle hideEmptyState />
          <StarterTasksSection hideTitle />
        </div>

        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
