import { useEffect } from 'react';
import { useLocation } from 'wouter';
import Layout from '@/components/Layout';
import MiningHomeScreen from '@/components/MiningHomeScreen';

// Home / Mine screen: colorful idle-mining game UI only (see
// MiningHomeScreen). Legacy ?section= deep links still resolve: task
// sections and the old ad-watch section now land on the Mission page,
// where those flows live. No dashboard/promo sections remain on Home.
export default function Home() {
  const [location, setLocation] = useLocation();

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'game-tasks' || section === 'social-tasks' || section === 'all-tasks' || section === 'ad-watch') {
      setLocation(`/mission?section=${section === 'ad-watch' ? 'all-tasks' : section}`);
    }
  }, [location, setLocation]);

  return (
    <Layout>
      <main className="home-page text-white">
        <MiningHomeScreen />
      </main>
    </Layout>
  );
}
