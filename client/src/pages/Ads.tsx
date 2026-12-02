import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import AdWatchingSection from '@/components/AdWatchingSection';
import AccountVerificationPopup from '@/components/AccountVerificationPopup';
import Layout from '@/components/Layout';
import DailyActivityBonus from '@/components/DailyActivityBonus';

export default function Ads() {
  const [verificationOpen, setVerificationOpen] = useState(true);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <header className="mb-3 text-center">
          <h1 style={{ margin: '0 0 3px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Viewing Ads</h1>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Get paid for watching short Ads on telegram</p>
        </header>
        <section id="available-tasks" aria-label="Viewing Ads" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <AdWatchingSection user={user} hideTitle />
        </section>
        <DailyActivityBonus user={user} />
      </main>
      <AccountVerificationPopup open={verificationOpen} onContinue={() => setVerificationOpen(false)} />
    </Layout>
  );
}
