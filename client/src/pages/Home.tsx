import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import AdWatchingSection from '@/components/AdWatchingSection';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import PromoCodeInput from '@/components/PromoCodeInput';
import GiveawaysSection from '@/components/GiveawaysSection';
import Layout from '@/components/Layout';

export default function Home() {
  const [location] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    const targetId = section === 'ad-watch' ? 'available-tasks'
      : section === 'game-tasks' ? 'game-tasks'
      : section === 'social-tasks' ? 'social-tasks'
      : null;
    if (!targetId) return;
    let frame = 0;
    let attempts = 0;
    const scrollToAdSection = () => {
      const target = document.getElementById(targetId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (attempts++ < 60) frame = window.requestAnimationFrame(scrollToAdSection);
    };
    frame = window.requestAnimationFrame(scrollToAdSection);
    return () => window.cancelAnimationFrame(frame);
  }, [location]);

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        <GiveawaysSection />

        <section aria-label="Promo Code" style={{ marginBottom: 20 }}>
          <h2 style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Promo code</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Enter promo codes and get rewards.</p>
          <PromoCodeInput />
        </section>

        <section id="daily-quests" aria-labelledby="daily-quests-title" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 id="daily-quests-title" style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Daily tasks</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete daily tasks and get rewards.</p>
          <DailyCheckinCard />
          <DailyMissionTasks />
          <StarterTasksSection hideTitle />
        </section>
        <section id="game-tasks" aria-labelledby="game-tasks-title" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 id="game-tasks-title" style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Game tasks</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Launch games and get rewards</p>
          <AdvertiserTaskFeed kind="game" title="Game tasks" hideTitle />
        </section>

        <section id="social-tasks" aria-labelledby="social-tasks-title" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 id="social-tasks-title" style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Social tasks</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Complete social tasks and get rewards</p>
          <AdvertiserTaskFeed kind="social" title="Social tasks" taskType="channel" hideTitle />
        </section>

        <section id="website-tasks" aria-labelledby="website-tasks-title" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <h2 id="website-tasks-title" style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Visit website</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Explore websites and earn rewards</p>
          <AdvertiserTaskFeed kind="website" title="Visit website" hideTitle />
        </section>

        <section id="available-tasks" aria-label="Ad Networks" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <AdWatchingSection user={user} sectionTitle="Ad Networks" subtitle="Watch sponsored ads and earn free USDT" />
        </section>

      </main>
    </Layout>
  );
}
