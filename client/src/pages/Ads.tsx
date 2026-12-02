import { useQuery } from '@tanstack/react-query';
import AdWatchingSection from '@/components/AdWatchingSection';
import Layout from '@/components/Layout';
import DailyActivityBonus from '@/components/DailyActivityBonus';

export default function Ads() {
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <header className="mb-5 px-2 text-center">
          <h1 className="m-0 text-xl font-extrabold tracking-wide">Viewing Ads</h1>
          <p className="m-0 mt-1 text-sm text-white/50">Get paid for watching short Ads on telegram</p>
        </header>
        <DailyActivityBonus user={user} />
        <section id="available-tasks" aria-label="Viewing Ads" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <AdWatchingSection user={user} hideTitle />
        </section>
      </main>
    </Layout>
  );
}
