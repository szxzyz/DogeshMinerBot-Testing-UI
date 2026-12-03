import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import BalanceDashboard from '@/components/BalanceDashboard';
import GameFarmingSection from '@/components/GameFarmingSection';
import Layout from '@/components/Layout';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import AdWatchingSection from '@/components/AdWatchingSection';
import PromoCodeInput from '@/components/PromoCodeInput';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import CreatePanel from '@/components/CreatePanel';
import AccountVerificationPopup from '@/components/AccountVerificationPopup';

function getTimeOfDay(date: Date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export default function Home() {
  const [location] = useLocation();
  const [now, setNow] = useState(() => new Date());
  const [activeTaskTab, setActiveTaskTab] = useState<'all' | 'game' | 'social'>('all');
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const key = 'home_account_verification_shown_v1';
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, '1');
    } catch {
      // Keep the launch check available if storage is disabled in the webview.
    }
    setVerificationOpen(true);
  }, []);

  const displayName = String(user?.firstName || user?.username || user?.telegramUsername || '').trim().replace(/^@/, '') || 'there';

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    const targetId = section === 'ad-watch' ? 'home-ad-watch'
      : section === 'promo-code' ? 'promo-code'
      : section === 'daily-quests' ? 'daily-quests'
      : section === 'game-tasks' ? 'game-tasks'
      : section === 'social-tasks' ? 'social-tasks'
      : null;
    if (section === 'game-tasks') setActiveTaskTab('game');
    else if (section === 'social-tasks') setActiveTaskTab('social');
    else if (section === 'all-tasks') setActiveTaskTab('all');
    if (targetId) {
      window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [location]);

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <section aria-label="Home overview" style={{ marginBottom: 16 }}>
          <h1 style={{ margin: '0 0 5px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Earnings</h1>
          <p style={{ margin: '0 0 11px', color: 'rgba(255,255,255,0.78)', fontSize: 15, lineHeight: 1.4, fontWeight: 700 }}>
            Good {getTimeOfDay(now)}, {displayName}!
          </p>
        </section>
        <div style={{ marginBottom: 20 }}>
          <BalanceDashboard />
        </div>
        <FeaturedTasksSection />
        <GameFarmingSection />
        <section id="promo-code" aria-label="Promo code" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Enter promo codes and get rewards.</p>
          <PromoCodeInput />
        </section>
        <section id="home-ad-watch" aria-label="Viewing Ads" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <header className="mb-3">
            <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Get paid for watching short Ads on telegram</p>
          </header>
          <AdWatchingSection user={user} hideTitle />
        </section>
        <section id="daily-quests" aria-label="Daily quests" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete daily quests and get rewards.</p>
          <DailyCheckinCard />
          <DailyMissionTasks />
          <StarterTasksSection hideTitle />
        </section>
        <section id="game-tasks" aria-label="Game and social tasks" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <span id="social-tasks" style={{ display: 'block', height: 0, scrollMarginTop: 12 }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
            <p style={{ margin: '0 0 0 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete game and social tasks to get rewards.</p>
            <button type="button" aria-label="Add task" onClick={() => setCreateTaskOpen(true)} className="angular-cut-control" style={{ minHeight: 36, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0, padding: '0 12px', color: '#fff', background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 12, fontWeight: 900, cursor: 'pointer' }}>
              <Plus size={15} strokeWidth={3} aria-hidden="true" />Add Task
            </button>
          </div>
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
        </section>
        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}

        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
      <AccountVerificationPopup
        open={verificationOpen}
        onContinue={() => setVerificationOpen(false)}
      />
    </Layout>
  );
}
