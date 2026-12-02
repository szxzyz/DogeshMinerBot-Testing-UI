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
import AdWatchingSection from '@/components/AdWatchingSection';
import AccountVerificationPopup from '@/components/AccountVerificationPopup';

function getTimeOfDay(date: Date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export default function Home() {
  const [location, setLocation] = useLocation();
  const [now, setNow] = useState(() => new Date());
  const [verificationOpen, setVerificationOpen] = useState(false);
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
    if (section === 'ad-watch') {
      window.requestAnimationFrame(() => document.getElementById('home-ad-watch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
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
        </section>
        <div style={{ marginBottom: 20 }}>
          <BalanceDashboard onFindTasks={() => setLocation('/mission')} />
        </div>
        <DailyActivityBonus user={user} />
        <section id="home-ad-watch" aria-label="Viewing Ads" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <header className="mb-3 text-center">
            <h2 style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Viewing Ads</h2>
            <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Get paid for watching short Ads on telegram</p>
          </header>
          <AdWatchingSection user={user} hideTitle />
        </section>
        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        <GiveawaysSection />

        <section aria-label="Promo Code" style={{ marginBottom: 20 }}>
          <h2 style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Promo code</h2>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Enter promo codes and get rewards.</p>
          <PromoCodeInput />
        </section>
        <MiniGamesSection />

      </main>
      <AccountVerificationPopup
        open={verificationOpen}
        onContinue={() => {
          setVerificationOpen(false);
          window.requestAnimationFrame(() => document.getElementById('home-ad-watch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        }}
      />
    </Layout>
  );
}
