import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import BalanceDashboard from '@/components/BalanceDashboard';
import PromoCodeInput from '@/components/PromoCodeInput';
import GiveawaysSection from '@/components/GiveawaysSection';
import MiniGamesSection from '@/components/MiniGamesSection';
import Layout from '@/components/Layout';
import DailyActivityBonus from '@/components/DailyActivityBonus';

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
  const [location, setLocation] = useLocation();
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
    if (section === 'ad-watch') {
      setLocation('/ad-surfing');
    } else if (section === 'daily-quests' || section === 'game-tasks' || section === 'social-tasks') {
      setLocation(`/mission?section=${section}`);
    }
  }, [location, setLocation]);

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
          <BalanceDashboard onFindTasks={() => setLocation('/mission')} />
        </div>
        <DailyActivityBonus user={user} />
        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        <GiveawaysSection />

        <section aria-label="Promo Code" style={{ marginBottom: 20 }}>
          <h2 style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Promo code</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Enter promo codes and get rewards.</p>
          <PromoCodeInput />
        </section>
        <MiniGamesSection />

      </main>
    </Layout>
  );
}
