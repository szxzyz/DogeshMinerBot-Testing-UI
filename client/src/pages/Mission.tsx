import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Layout from '@/components/Layout';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import MissionDailyRewards from '@/components/MissionDailyRewards';
import { StarterTasksSection } from '@/components/DailyMissionTasks';
import PromoCodeInput from '@/components/PromoCodeInput';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import AdWatchingSection from '@/components/AdWatchingSection';
import CreatePanel from '@/components/CreatePanel';
import GiveawaysSection from '@/components/GiveawaysSection';
import EarnGoldSection from '@/components/EarnGoldSection';
import AutumnEventCard from '@/components/AutumnEventCard';

export default function Mission() {
  const [createTaskOpen, setCreateTaskOpen] = useState(() => new URLSearchParams(window.location.search).get('open') === 'create');
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  return (
    <Layout onAddTask={() => setCreateTaskOpen(true)}>
      <main className="max-w-md mx-auto px-4 pt-2 pb-24 text-white space-y-4">
        <EarnGoldSection />
        <AutumnEventCard />
        <DailyCheckinCard />
        <GiveawaysSection />
        <section style={{ marginBottom: 14 }} aria-label="Promo code">
          <h2 style={{ margin: '0 0 12px 4px', color: '#fff', fontSize: 27, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.025em' }}>
            PROMO CODE
          </h2>
          <PromoCodeInput />
        </section>
        <div id="earn-options" style={{ scrollMarginTop: 16 }}>
          <AdWatchingSection
            user={user}
            sectionTitle="Golden ad"
            subtitle="Watch ads to earn gold and boost your income."
          />
        </div>
        <section id="daily-task" style={{ scrollMarginTop: 18 }}>
          <h2 style={{ margin: '0 0 3px 4px', color: '#fff', fontSize: 15, fontWeight: 800 }}>Daily Task</h2>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.35)', fontSize: 12 }}>
            Complete daily task and get rewards
          </p>
          <MissionDailyRewards />
        </section>
        <StarterTasksSection />
        <AdvertiserTaskFeed kind="social" title="Social Tasks" />
        <AdvertiserTaskFeed kind="game" title="Game Tasks" />
        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
