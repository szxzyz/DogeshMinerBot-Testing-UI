import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Trophy, UsersRound, ChevronRight } from 'lucide-react';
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
          <h2 id="giveaways-heading" style={{ margin: '0 0 3px', color: '#fff', fontSize: 15, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', paddingLeft: 4 }}>
            Giveaways
          </h2>
          <p style={{ margin: '2px 0 8px', color: 'rgba(255,255,255,0.35)', fontSize: 12, paddingLeft: 4 }}>
            Take part in giveaways and get rewards.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {([
              { title: 'Weekly Contest', Icon: Trophy, href: '/leaderboard', accent: '#fbbf24' },
              { title: 'Referral Contest', Icon: UsersRound, href: '/leaderboard?contest=ref', accent: '#60a5fa' },
            ] as const).map(({ title, Icon, href, accent }) => (
              <button
                key={title}
                type="button"
                aria-label={`Open ${title}`}
                onClick={() => setLocation(href)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 68, padding: 12,
                  border: '1px solid rgba(255,255,255,0.045)', borderRadius: 16,
                  background: 'linear-gradient(145deg, #1a1c20 0%, #121317 100%)',
                  boxShadow: '0 8px 22px rgba(0,0,0,0.25)', color: '#fff', textAlign: 'left', cursor: 'pointer',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40, flexShrink: 0, borderRadius: 12, background: `${accent}18`, color: accent }}>
                  <Icon size={20} strokeWidth={2.2} aria-hidden="true" />
                </span>
                <span style={{ flex: 1, fontSize: 13, fontWeight: 800 }}>{title}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#60a5fa', fontSize: 11, fontWeight: 900, letterSpacing: '0.04em' }}>
                  Open <ChevronRight size={15} aria-hidden="true" />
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
