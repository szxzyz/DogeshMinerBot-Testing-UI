import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useLocation } from 'wouter';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import AdWatchingSection from '@/components/AdWatchingSection';
import LiveWithdrawalsTicker from '@/components/LiveWithdrawalsTicker';
import PromoCodeInput from '@/components/PromoCodeInput';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import CreatePanel from '@/components/CreatePanel';

type HomeTaskTab = 'all' | 'game' | 'social';

function ContestLeaderboardIcon({ size = 26 }: { size?: number }) {
  return (
    <svg className="home-shortcut-svg home-shortcut-contest-icon" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ width: size, height: size }}>
      <path d="m20 3.5 2.1 4.2 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7L20 3.5Z" fill="#F9D601" stroke="#FFE45C" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M5 21.5h9v12H5z" fill="#2F65D8" stroke="#9DB8FF" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M15.5 17h9v16.5h-9z" fill="#2C5CE0" stroke="#B7CCFF" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M26 24h9v9.5h-9z" fill="#3670FF" stroke="#6B94FF" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M3.5 35h33" stroke="#DCE6FF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function FriendsShortcutIcon({ size = 26 }: { size?: number }) {
  return (
    <svg className="home-shortcut-svg home-shortcut-friends-icon" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ width: size, height: size }}>
      <path d="M4 34c0-5.2 2.3-8.4 5.5-8.4 2.3 0 4.1 1.7 5 4.5-.8 1.7-1.3 3.7-1.4 5.9H4z" fill="#171717" />
      <path d="M26 30.1c.9-2.8 2.7-4.5 5-4.5 3.2 0 5.5 3.2 5.5 8.4h-9.1c-.1-2.2-.6-4.2-1.4-5.9Z" fill="#3670FF" />
      <path d="M12 34c0-7.2 3.4-11.7 8-11.7s8 4.5 8 11.7v2H12z" fill="#2F65D8" />
      <circle cx="9.5" cy="17" r="4" fill="#171717" />
      <circle cx="30.5" cy="17" r="4" fill="#3670FF" />
      <circle cx="20" cy="12.5" r="5" fill="#6B94FF" />
    </svg>
  );
}

export default function Home() {
  const [location, setLocation] = useLocation();
  const [activeTaskTab, setActiveTaskTab] = useState<HomeTaskTab>('all');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 15_000, refetchInterval: 30_000 });
  const inviteCommissionPercent = appSettings && Number.isFinite(Number(appSettings.l1CommissionPercent))
    ? Number(appSettings.l1CommissionPercent)
    : null;

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'game-tasks') setActiveTaskTab('game');
    else if (section === 'social-tasks') setActiveTaskTab('social');
    else if (section === 'all-tasks') setActiveTaskTab('all');
    const targetId = section === 'ad-watch' ? 'home-ad-watch'
      : section === 'game-tasks' || section === 'social-tasks' || section === 'all-tasks' ? 'home-advertiser-tasks'
      : null;
    if (targetId) window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [location]);



  return (
    <Layout>
      <main className="home-page max-w-md mx-auto px-3 pt-2 pb-28 text-white xmethod-page">
        <div style={{ marginBottom: 10 }}>
          <BalanceDashboard showEarnings={false} />
        </div>
        <LiveWithdrawalsTicker />

        <section aria-label="Contest and referrals" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, margin: '10px 0 16px' }}>
          <button type="button" onClick={() => setLocation('/leaderboard')} aria-label="Open Earning Contest" style={{ boxSizing: 'border-box', width: '100%', height: 'auto', minHeight: 0, minWidth: 0, padding: '10px 10px', border: '1px solid rgba(54, 112, 255,0.42)', borderRadius: 24, background: 'radial-gradient(ellipse at 88% -8%, rgba(54, 112, 255,0.28), transparent 52%), linear-gradient(150deg, #202B45 0%, #1B2333 58%, #1A1E28 100%)', color: '#EFEFEF', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'stretch', boxShadow: '0 8px 20px rgba(15, 15, 15,0.28)', overflow: 'visible' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 'clamp(10px, 3.2vw, 14px)', lineHeight: 1.05, fontWeight: 900, whiteSpace: 'normal' }}><ContestLeaderboardIcon size={26} /><span>Earning Contest</span></span>
            <span style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 4px', marginTop: 8, fontSize: 12, lineHeight: 1.2 }}><span>Weekly</span><strong style={{ color: '#F9D601' }}>$0.50</strong><span>Monthly</span><strong style={{ color: '#F9D601' }}>$5.00</strong><span>Referral</span><strong style={{ color: '#F9D601' }}>$10.00</strong></span>
            <span style={{ marginTop: 7, padding: '6px 7px', borderRadius: 12, background: 'rgba(54, 112, 255,0.16)', fontSize: 11, lineHeight: 1.15, fontWeight: 800, color: '#EFEFEF' }}>Today: 0/3 steps done</span>
            <span style={{ marginTop: 5, fontSize: 10, lineHeight: 1.15, fontWeight: 700 }}>Weekly ends in 5d 20h</span>
            <span style={{ marginTop: 'auto', paddingTop: 5, color: '#F9D601', fontSize: 13, fontWeight: 900 }}>View contest ›</span>
          </button>
          <button type="button" onClick={() => setLocation('/affiliates')} aria-label="Refer and Earn" style={{ boxSizing: 'border-box', width: '100%', height: 'auto', minHeight: 0, minWidth: 0, padding: '10px 10px', border: 0, borderRadius: 24, background: '#F9D601', color: '#1E1E1E', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'stretch', boxShadow: 'none', overflow: 'visible' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 'clamp(11px, 3.5vw, 15px)', lineHeight: 1.05, fontWeight: 900, whiteSpace: 'normal' }}><FriendsShortcutIcon size={26} /><span>Refer &amp; Earn</span></span>
            <strong style={{ marginTop: 10, fontSize: 'clamp(42px, 13vw, 62px)', lineHeight: .9, letterSpacing: '-.06em' }}>{inviteCommissionPercent === null ? '—' : `${inviteCommissionPercent}%`}</strong>
            <span style={{ marginTop: 8, fontSize: 12, fontWeight: 800, lineHeight: 1.25 }}>of everything your friends earn, forever</span>
            <span style={{ marginTop: 'auto', paddingTop: 5, fontSize: 13, fontWeight: 900 }}>Invite friends ›</span>
          </button>
        </section>

        <section aria-label="Promo code" style={{ marginBottom: 12 }}>
          <PromoCodeInput />
        </section>

        <section id="home-ad-watch" aria-label="Ad watch" style={{ marginBottom: 18, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 0 8px 4px', color: '#EFEFEF', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}>Daily bonus and ads</h2>
          <AdWatchingSection user={user} hideTitle />
        </section>

        <section id="daily-quests" aria-label="Daily quests" style={{ marginBottom: 18, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 0 8px 4px', color: '#EFEFEF', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}>Daily quests</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <DailyCheckinCard />
            <DailyMissionTasks />
            <StarterTasksSection hideTitle />
          </div>
        </section>

        <section id="home-advertiser-tasks" aria-label="Game and social tasks" style={{ marginBottom: 18, scrollMarginTop: 12 }}>
          <h2 style={{ margin: '0 0 8px 4px', color: '#EFEFEF', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}>Game &amp; Social Tasks</h2>
          <div role="tablist" aria-label="Task category" style={{ display: 'flex', gap: 6, padding: 4, marginBottom: 10, background: '#1E1E1E', borderRadius: 16 }}>
            {(['all', 'game', 'social'] as const).map((tab) => {
              const selected = activeTaskTab === tab;
              const label = tab === 'all' ? 'All' : tab === 'game' ? 'Game' : 'Social';
              return <button key={tab} type="button" role="tab" aria-selected={selected} onClick={() => setActiveTaskTab(tab)} className="angular-cut-control" style={{ flex: 1, minHeight: 38, padding: '0 8px', border: 0, borderRadius: 12, background: selected ? 'linear-gradient(90deg, #3670FF, #4A82FF)' : '#242424', color: selected ? '#EFEFEF' : 'rgba(255,255,255,0.68)', fontSize: 13, fontWeight: 850, cursor: 'pointer' }}>{label}</button>;
            })}
          </div>
          <button type="button" aria-label="Add your task" onClick={() => setCreateTaskOpen(true)} className="angular-cut-control mission-add-task-button" style={{ width: '100%', minHeight: 42, marginBottom: 10, padding: '0 14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#EFEFEF', background: 'linear-gradient(90deg, #6B94FF, #3670FF)', border: 0, fontSize: 13, fontWeight: 900, letterSpacing: '0.04em', cursor: 'pointer' }}>
            <Plus size={16} strokeWidth={3} aria-hidden="true" />ADD YOUR TASK
          </button>
          {activeTaskTab === 'all' && <AdvertiserTaskFeed kind="all" title="All Tasks" hideTitle />}
          {activeTaskTab === 'game' && <AdvertiserTaskFeed kind="game" title="Game Tasks" hideTitle />}
          {activeTaskTab === 'social' && <AdvertiserTaskFeed kind="social" title="Social Tasks" taskType="channel" hideTitle />}
        </section>

        <button type="button" onClick={() => setLocation('/leaderboard')} className="angular-page-card home-card-surface" style={{ width: '100%', minHeight: 52, padding: '0 14px', border: 0, color: '#EFEFEF', fontSize: 13, fontWeight: 900, cursor: 'pointer' }}>
          View ranks
        </button>
        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
