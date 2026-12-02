import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import AdWatchingSection from '@/components/AdWatchingSection';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import BalanceDashboard from '@/components/BalanceDashboard';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import PromoCodeInput from '@/components/PromoCodeInput';
import GiveawaysSection from '@/components/GiveawaysSection';
import Layout from '@/components/Layout';

function getTimeOfDay(date: Date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

function toCount(value: unknown) {
  const count = Number(value);
  return Number.isFinite(count) ? Math.max(0, count) : 0;
}

export default function Home() {
  const [location] = useLocation();
  const [now, setNow] = useState(() => new Date());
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

  const displayName = String(user?.firstName || user?.username || user?.telegramUsername || '').trim().replace(/^@/, '') || 'there';
  const adProviders = [
    { enabled: appSettings?.adsgramEnabled !== false, limit: appSettings?.adsgramAdLimit ?? 40, watched: user?.adsWatchedToday ?? user?.adsWatched ?? 0 },
    { enabled: appSettings?.monetagEnabled !== false, limit: appSettings?.monetagAdLimit ?? 30, watched: user?.monetagAdsWatchedToday ?? 0 },
    { enabled: appSettings?.gigapubEnabled !== false, limit: appSettings?.gigapubAdLimit ?? 30, watched: user?.gigapubAdsWatchedToday ?? 0 },
    { enabled: appSettings?.usladsEnabled !== false, limit: appSettings?.usladsAdLimit ?? 20, watched: user?.usladsAdsWatchedToday ?? 0 },
  ];
  const totalViews = adProviders.reduce((total, provider) => total + (provider.enabled ? toCount(provider.limit) : 0), 0);
  const watchedViews = adProviders.reduce((total, provider) => total + (provider.enabled ? toCount(provider.watched) : 0), 0);
  const remainingViews = Math.max(0, totalViews - watchedViews);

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
        <section aria-label="Home overview" style={{ marginBottom: 16 }}>
          <h1 style={{ margin: '0 0 5px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Home</h1>
          <p style={{ margin: '0 0 11px', color: 'rgba(255,255,255,0.78)', fontSize: 15, lineHeight: 1.4, fontWeight: 700 }}>
            Good {getTimeOfDay(now)}, {displayName}!
          </p>
          <div className="angular-page-card" style={{ boxSizing: 'border-box', padding: '12px 14px', borderRadius: 16, background: '#1E1E26', boxShadow: '0 5px 14px rgba(0,0,0,0.16)' }}>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.82)', fontSize: 13, lineHeight: 1.4, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              Today {watchedViews.toLocaleString()} of {totalViews.toLocaleString()} views, {remainingViews.toLocaleString()} left.
            </p>
            <div
              role="progressbar"
              aria-label="Today's ad views"
              aria-valuemin={0}
              aria-valuemax={totalViews}
              aria-valuenow={Math.min(watchedViews, totalViews)}
              style={{ height: 5, marginTop: 9, overflow: 'hidden', borderRadius: 999, background: 'rgba(255,255,255,0.12)' }}
            >
              <div style={{ width: `${totalViews > 0 ? Math.min(100, (watchedViews / totalViews) * 100) : 0}%`, height: '100%', borderRadius: 999, background: 'linear-gradient(90deg, #8b5cf6, #c084fc)' }} />
            </div>
          </div>
        </section>
        <div style={{ marginBottom: 20 }}>
          <BalanceDashboard onFindTasks={() => document.getElementById('available-tasks')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
        </div>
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

        <section id="available-tasks" aria-label="Ad Networks" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <AdWatchingSection user={user} sectionTitle="Ad Watch" />
        </section>
      </main>
    </Layout>
  );
}
