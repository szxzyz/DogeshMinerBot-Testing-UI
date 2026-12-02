import { useQuery } from '@tanstack/react-query';
import AdWatchingSection from '@/components/AdWatchingSection';
import Layout from '@/components/Layout';

export default function Ads() {
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <section id="available-tasks" aria-label="Ad Surfing" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <AdWatchingSection user={user} sectionTitle="Ad Surfing" subtitle="Watch available ads and earn rewards." />
        </section>
      </main>
    </Layout>
  );
}
