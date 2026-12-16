import { useQuery } from '@tanstack/react-query';
import AdWatchingSection from '@/components/AdWatchingSection';
import AdWatchGuide from '@/components/AdWatchGuide';
import Layout from '@/components/Layout';

export default function Ads() {
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <header className="mb-3 text-center">
          <h1 style={{ margin: '0 0 5px', background: 'linear-gradient(90deg,#9657f5,#e143a7)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', fontSize: 'clamp(27px, 7vw, 34px)', lineHeight: 1.02, fontWeight: 950, letterSpacing: '-0.05em' }}>Viewing Ads</h1>
          <p style={{ margin: '0 0 8px', color: 'rgba(235,232,242,0.68)', fontSize: 12, lineHeight: 1.4 }}>Get paid for watching short Ads on telegram</p>
        </header>
        <section id="available-tasks" aria-label="Viewing Ads" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <AdWatchingSection user={user} hideTitle />
        </section>
        <AdWatchGuide />
      </main>
    </Layout>
  );
}
