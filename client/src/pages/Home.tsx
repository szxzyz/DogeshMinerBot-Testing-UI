import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import AdWatchingSection from '@/components/AdWatchingSection';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import PromoCodeInput from '@/components/PromoCodeInput';
import GiveawaysSection from '@/components/GiveawaysSection';
import { Lock, Star } from 'lucide-react';
import Layout from '@/components/Layout';

export default function Home() {
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}

        <section aria-label="Promo Code" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: '0 0 3px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Promo code</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Enter promo codes and get rewards.</p>
          <PromoCodeInput />
        </section>

        <section id="daily-quests" aria-labelledby="daily-quests-title" style={{ marginBottom: 16, scrollMarginTop: 12 }}>
          <h2 id="daily-quests-title" style={{ margin: '0 0 3px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Daily tasks</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete daily tasks and get rewards.</p>
          <DailyCheckinCard />
          <DailyMissionTasks />
          <StarterTasksSection hideTitle />
        </section>

        <GiveawaysSection />

        <section aria-labelledby="game-tasks-title" style={{ marginBottom: 12 }}>
          <h2 id="game-tasks-title" style={{ margin: '0 0 3px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Game tasks</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Launch games and get rewards</p>
          <AdvertiserTaskFeed kind="game" title="Game tasks" hideTitle hideEmptyState />
        </section>

        <section aria-labelledby="social-tasks-title" style={{ marginBottom: 12 }}>
          <h2 id="social-tasks-title" style={{ margin: '0 0 3px', color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.02em' }}>Social tasks</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Subscribe &amp; get rewards</p>
          <AdvertiserTaskFeed kind="social" title="Social tasks" taskType="channel" hideTitle hideEmptyState />
        </section>

        <section id="available-tasks" aria-label="Ad Networks" style={{ marginBottom: 10 }}>
          <AdWatchingSection user={user} sectionTitle="Ad Networks" />
        </section>

        <section className="angular-page-card" aria-label="Premium tasks" style={{ overflow: 'hidden', background: 'linear-gradient(145deg, #111218, #0d0e14)', boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.09)', padding: '10px 9px', background: 'linear-gradient(100deg, rgba(107,54,176,0.24), rgba(67,35,110,0.12) 58%, rgba(255,255,255,0.015))', display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="angular-cut-control" style={{ width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center', color: '#fff', background: 'linear-gradient(145deg, #a855f7, #c026d3)', boxShadow: '0 4px 12px rgba(168,85,247,0.22)' }}><Star size={22} strokeWidth={2.3} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: '#f8f7fb', fontSize: 15, lineHeight: 1.2, fontWeight: 900 }}>Premium tasks</div>
              <div style={{ marginTop: 3, color: 'rgba(174,179,198,0.8)', fontSize: 11, lineHeight: 1.35 }}>Up to $0.80 a task. They open after your first withdrawal.</div>
            </div>
            <Lock size={18} color="#c5a6ff" />
          </div>
        </section>
      </main>
    </Layout>
  );
}
