import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Gift, Trophy, Users, ChevronRight } from 'lucide-react';
import Layout from '@/components/Layout';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import MissionDailyRewards from '@/components/MissionDailyRewards';
import { StarterTasksSection } from '@/components/DailyMissionTasks';
import PromoCodeInput from '@/components/PromoCodeInput';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import AdWatchingSection from '@/components/AdWatchingSection';
import CreatePanel from '@/components/CreatePanel';

export default function Mission() {
  const [createTaskOpen, setCreateTaskOpen] = useState(() => new URLSearchParams(window.location.search).get('open') === 'create');
  const [, setLocation] = useLocation();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });

  return (
    <Layout onAddTask={() => setCreateTaskOpen(true)}>
      <main className="max-w-md mx-auto px-4 pt-2 pb-24 text-white space-y-4">
        <AdWatchingSection
          user={user}
          sectionTitle="Golden ad"
          subtitle="Watch ads to earn gold and boost your income."
        />
        <section aria-labelledby="giveaways-heading" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 3px 4px' }}>
            <Gift size={17} color="#fbbf24" aria-hidden="true" />
            <h2 id="giveaways-heading" style={{ margin: 0, color: '#fff', fontSize: 15, fontWeight: 800 }}>Giveaways</h2>
          </div>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>
            Take part in giveaways and get rewards.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {([
              { title: 'Weekly Ad Contest', action: 'Open ad contest', icon: Trophy, query: '' },
              { title: 'Referral Contest', action: 'Open ref contest', icon: Users, query: '?contest=ref' },
            ] as const).map(({ title, action, icon: Icon, query }) => (
              <button
                key={title}
                type="button"
                onClick={() => setLocation(`/leaderboard${query}`)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 11,
                  minHeight: 98, padding: 12, border: '1px solid rgba(255,255,255,0.06)', borderRadius: 15,
                  background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)',
                  boxShadow: '0 8px 22px rgba(0,0,0,0.22)', color: '#fff', textAlign: 'left', cursor: 'pointer',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, borderRadius: 9, background: 'rgba(251,191,36,0.12)', color: '#fbbf24' }}>
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, width: '100%' }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 11, lineHeight: 1.25, fontWeight: 800 }}>{title}</span>
                    <span style={{ display: 'block', marginTop: 4, color: 'rgba(255,255,255,0.48)', fontSize: 9, fontWeight: 700 }}>{action}</span>
                  </span>
                  <ChevronRight size={15} color="rgba(255,255,255,0.55)" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </section>
        <section style={{ marginBottom: 14 }} aria-label="Promo code">
          <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '0.12em', textTransform: 'uppercase', paddingLeft: 4 }}>
            Promo Code
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', marginTop: 2, marginBottom: 8, paddingLeft: 4 }}>
            Enter promo code and get rewards.
          </div>
          <div style={{ padding: 12, borderRadius: 16, background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)', boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
            <PromoCodeInput />
          </div>
        </section>
        <section>
          <h2 style={{ margin: '0 0 3px 4px', color: '#fff', fontSize: 15, fontWeight: 800 }}>Daily Task</h2>
          <p style={{ margin: '0 0 8px 4px', color: 'rgba(255,255,255,0.35)', fontSize: 12 }}>
            Complete daily task and get rewards
          </p>
          <DailyCheckinCard />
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
