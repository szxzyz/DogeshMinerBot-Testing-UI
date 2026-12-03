import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import AdWatchingSection from '@/components/AdWatchingSection';
import PromoCodeInput from '@/components/PromoCodeInput';
import AccountVerificationPopup from '@/components/AccountVerificationPopup';

function getTimeOfDay(date: Date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export default function Home() {
  const [, setLocation] = useLocation();
  const [now, setNow] = useState(() => new Date());
  const [verificationOpen, setVerificationOpen] = useState(false);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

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

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'ad-watch') {
      window.requestAnimationFrame(() => document.getElementById('home-ad-watch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, []);

  const displayName = String(user?.firstName || user?.username || user?.telegramUsername || '').trim().replace(/^@/, '') || 'there';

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
          <BalanceDashboard />
        </div>

        <FeaturedTasksSection />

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

        <button type="button" onClick={() => setLocation('/mission')} className="angular-page-card home-card-surface" style={{ width: '100%', minHeight: 52, padding: '0 14px', border: 0, color: '#fff', fontSize: 13, fontWeight: 900, cursor: 'pointer' }}>
          Open daily quests and game missions
        </button>
      </main>
      <AccountVerificationPopup
        open={verificationOpen}
        onContinue={() => setVerificationOpen(false)}
      />
    </Layout>
  );
}
