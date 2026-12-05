import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import PromoCodeInput from '@/components/PromoCodeInput';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';

export default function Home() {
  const [, setLocation] = useLocation();

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <div style={{ marginBottom: 20 }}>
          <BalanceDashboard />
        </div>

        <section aria-label="Daily check-in" style={{ marginBottom: 20 }}>
          <DailyCheckinCard />
        </section>

        <section aria-label="Promo code" style={{ marginBottom: 20 }}>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.62)', fontSize: 12, lineHeight: 1.4 }}>Enter promo codes and get rewards.</p>
          <PromoCodeInput />
        </section>

        <FeaturedTasksSection />

        <button type="button" onClick={() => setLocation('/mission')} className="angular-page-card home-card-surface" style={{ width: '100%', minHeight: 52, padding: '0 14px', border: 0, color: '#fff', fontSize: 13, fontWeight: 900, cursor: 'pointer' }}>
          Open daily quests and game missions
        </button>
      </main>
    </Layout>
  );
}
