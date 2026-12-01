import { useQuery } from '@tanstack/react-query';
import Layout from '@/components/Layout';
import AdWatchingSection from '@/components/AdWatchingSection';

export default function Ads() {
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  return (
    <Layout>
      <main className="max-w-md mx-auto px-4 pt-3 pb-28 text-white">
        <section id="available-tasks" aria-label="Ad Surfing" style={{ scrollMarginTop: 12 }}>
          <h1 style={{ margin: '0 0 4px', color: '#fff', fontSize: 22, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em', textTransform: 'uppercase' }}>Ad Surfing</h1>
          <p style={{ margin: '0 0 12px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Watch ads and earn rewards.</p>
          <AdWatchingSection user={user} hideTitle />
        </section>
      </main>
    </Layout>
  );
}
