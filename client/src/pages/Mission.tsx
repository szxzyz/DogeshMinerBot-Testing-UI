import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { Plus } from 'lucide-react';
import Layout from '@/components/Layout';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import { StarterTasksSection } from '@/components/DailyMissionTasks';
import DailyMissionTasks from '@/components/DailyMissionTasks';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import PromoCodeInput from '@/components/PromoCodeInput';
import CreatePanel from '@/components/CreatePanel';
import GiveawaysSection from '@/components/GiveawaysSection';
import MiniGamesSection from '@/components/MiniGamesSection';

export default function Mission() {
  const [location] = useLocation();
  const [createTaskOpen, setCreateTaskOpen] = useState(() => new URLSearchParams(window.location.search).get('open') === 'create');

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    const targetId = section === 'daily-quests' ? 'daily-quests'
      : section === 'game-tasks' ? 'game-tasks'
      : section === 'social-tasks' ? 'social-tasks'
      : null;
    if (!targetId) return;
    window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [location]);

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-24 text-white">
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, margin: '0 0 10px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>TASK</h1>
            <button
              type="button"
              aria-label="Add Task"
              onClick={() => setCreateTaskOpen(true)}
              className="angular-cut-control"
              style={{ minHeight: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0, padding: '0 12px', borderRadius: 12, color: '#fff', background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 12, fontWeight: 900, cursor: 'pointer' }}
            >
              <Plus size={15} strokeWidth={3} aria-hidden="true" />Add Task
            </button>
        </header>

        <GiveawaysSection />
        <MiniGamesSection />

        <section aria-label="Promo Code" style={{ marginBottom: 20 }}>
          <h2 style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Promo code</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Enter promo codes and get rewards.</p>
          <PromoCodeInput />
        </section>

        <section id="daily-quests" aria-labelledby="daily-quests-title" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 id="daily-quests-title" style={{ margin: '0 0 8px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Daily Tasks</h2>
          <DailyCheckinCard />
          <DailyMissionTasks />
          <StarterTasksSection hideTitle />
        </section>

        <section id="game-tasks" aria-labelledby="game-tasks-title" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 id="game-tasks-title" style={{ margin: '0 0 8px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Game Tasks</h2>
          <AdvertiserTaskFeed kind="game" title="Game Tasks" hideTitle />
        </section>

        <section id="social-tasks" aria-labelledby="social-tasks-title" style={{ marginBottom: 12, scrollMarginTop: 12 }}>
          <h2 id="social-tasks-title" style={{ margin: '0 0 8px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Social Tasks</h2>
          <AdvertiserTaskFeed kind="social" title="Social Tasks" taskType="channel" hideTitle />
        </section>

        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
