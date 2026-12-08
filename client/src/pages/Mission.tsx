import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, ClipboardList, Gift, Link2, PlaySquare, Users } from 'lucide-react';
import Layout from '@/components/Layout';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import AdWatchingSection from '@/components/AdWatchingSection';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import CreatePanel from '@/components/CreatePanel';

type MissionTab = 'game' | 'social';

const DAILY_TARGET_USD = 0.0092;
const DAILY_VISITS_TARGET = 43;
const ADS_TARGET = 3;

function formatUsd(value: number) {
  return `$${Math.max(0, value).toFixed(4)}`;
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function SummaryRow({
  icon,
  title,
  progress,
  reward,
  tone,
  onClick,
  muted = false,
}: {
  icon: React.ReactNode;
  title: string;
  progress: string;
  reward: string;
  tone: string;
  onClick?: () => void;
  muted?: boolean;
}) {
  return (
    <button
      type="button"
      className={`mission-summary-row${muted ? ' mission-summary-row--muted' : ''}`}
      onClick={onClick}
      disabled={!onClick}
      aria-label={onClick ? `Open ${title}` : title}
    >
      <span className="mission-summary-row__title">
        <span className="mission-summary-row__icon" style={{ color: tone }} aria-hidden="true">{icon}</span>
        <span>{title} <span className="mission-summary-row__progress">{progress}</span></span>
      </span>
      <span className="mission-summary-row__reward">{reward}</span>
    </button>
  );
}

function TaskSummary({
  checkinDone,
  adsDone,
  sponsoredDone,
}: {
  checkinDone: boolean;
  adsDone: number;
  sponsoredDone: number;
}) {
  const earnedToday = useMemo(() => {
    const dailyBonus = checkinDone ? 0.0001 : 0;
    const rewardAds = Math.min(ADS_TARGET, adsDone) * 0.0001;
    const sponsored = sponsoredDone > 0 ? 0.0002 : 0;
    return dailyBonus + rewardAds + sponsored;
  }, [adsDone, checkinDone, sponsoredDone]);
  const leftToday = Math.max(0, DAILY_TARGET_USD - earnedToday);
  const completion = Math.min(100, (earnedToday / DAILY_TARGET_USD) * 100);

  return (
    <section className="mission-summary-card" aria-labelledby="mission-summary-title">
      <div className="mission-summary-card__heading">
        <div>
          <h1 id="mission-summary-title"><span aria-hidden="true">💰</span> Complete all tasks</h1>
          <p>Bonus + 3 ads + 1 sponsored + {DAILY_VISITS_TARGET} channel visits</p>
        </div>
        <div className="mission-summary-card__daily-total">
          <strong>{formatUsd(DAILY_TARGET_USD)}</strong>
          <span>per day</span>
        </div>
      </div>

      <div className="mission-summary-card__progress-track" aria-label={`${Math.round(completion)} percent of daily target completed`}>
        <span style={{ width: `${completion}%` }} />
      </div>
      <div className="mission-summary-card__totals">
        <strong>Earned today {formatUsd(earnedToday)}</strong>
        <strong>{formatUsd(leftToday)} left</strong>
      </div>

      <div className="mission-summary-list">
        <SummaryRow
          icon={<Gift size={24} strokeWidth={2.4} />}
          title="Daily Bonus"
          progress={checkinDone ? '(1/1)' : '(0/1)'}
          reward={formatUsd(0.0001)}
          tone="#e63946"
          onClick={() => scrollToSection('daily-checkin')}
        />
        <SummaryRow
          icon={<PlaySquare size={24} strokeWidth={2.4} />}
          title="Reward ads"
          progress={`(${Math.min(ADS_TARGET, adsDone)}/${ADS_TARGET})`}
          reward={formatUsd(0.0003)}
          tone="#f28c28"
          onClick={() => scrollToSection('reward-ads')}
        />
        <SummaryRow
          icon={<ClipboardList size={24} strokeWidth={2.4} />}
          title="Sponsored tasks"
          progress={`(${sponsoredDone > 0 ? 1 : 0}/1)`}
          reward={formatUsd(0.0002)}
          tone="#5b7890"
          onClick={() => scrollToSection('sponsored-tasks')}
        />
        <SummaryRow
          icon={<Link2 size={24} strokeWidth={2.4} />}
          title="Daily visits"
          progress={`(0/${DAILY_VISITS_TARGET})`}
          reward={formatUsd(0.0086)}
          tone="#438da5"
          muted
        />
      </div>

      <div className="mission-summary-divider" />
      <p className="mission-summary-note">Do this every day: ≈ $0.0644 per week · ≈ $0.2760 per month</p>
      <p className="mission-summary-note">Plus <strong>$0.0086</strong> one-time for joining {DAILY_VISITS_TARGET} more channels.</p>
      <p className="mission-summary-note">Invite friends to earn an extra 10% of what they earn.</p>

      <div className="mission-summary-callout">
        <strong>🏆 Finish all of these to count today as a full contest day:</strong>
        <span>🎁 Bonus × · ▶️ Ads {Math.min(ADS_TARGET, adsDone)}/{ADS_TARGET} · 🔗 Visits 0/{DAILY_VISITS_TARGET}</span>
      </div>
    </section>
  );
}

function SectionHeader({ icon, title, trailing }: { icon: React.ReactNode; title: string; trailing?: React.ReactNode }) {
  return (
    <div className="mission-section-header">
      <h2><span aria-hidden="true">{icon}</span>{title}</h2>
      {trailing}
    </div>
  );
}

export default function Mission() {
  const [location] = useLocation();
  const [activeTaskTab, setActiveTaskTab] = useState<MissionTab>('game');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [sponsoredDone, setSponsoredDone] = useState(0);

  const { data: user } = useQuery<any>({
    queryKey: ['/api/auth/user'],
    retry: false,
    staleTime: 15_000,
  });
  const { data: checkinStatus } = useQuery<any>({
    queryKey: ['/api/daily-checkin/status'],
    retry: false,
    staleTime: 15_000,
  });
  const { data: missionStatus } = useQuery<any>({
    queryKey: ['/api/missions/status'],
    retry: false,
    staleTime: 15_000,
  });

  const adsDone = useMemo(() => {
    const total = Number(user?.adsWatchedToday || 0)
      + Number(user?.monetagAdsWatchedToday || 0)
      + Number(user?.gigapubAdsWatchedToday || 0)
      + Number(user?.usladsAdsWatchedToday || 0);
    return Number.isFinite(total) ? total : 0;
  }, [user]);
  const checkinDone = Boolean(checkinStatus?.alreadyClaimedToday || missionStatus?.dailyCheckin?.claimed);

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'ad-watch') {
      scrollToSection('reward-ads');
      return;
    }
    if (section === 'game-tasks') setActiveTaskTab('game');
    if (section === 'social-tasks') setActiveTaskTab('social');
    if (section === 'game-tasks' || section === 'social-tasks') {
      window.requestAnimationFrame(() => scrollToSection('sponsored-tasks'));
    }
  }, [location]);

  return (
    <Layout>
      <main className="mission-reference-page">
        <div className="mission-reference-page__inner">
          <TaskSummary checkinDone={checkinDone} adsDone={adsDone} sponsoredDone={sponsoredDone} />

          <section className="mission-reference-section" aria-label="Daily Bonus and Ads">
            <SectionHeader icon="🎁" title="Daily Bonus & Ads" trailing={<span className="mission-section-count">{Math.min(ADS_TARGET, adsDone)}/{ADS_TARGET} ads</span>} />
            <div id="daily-checkin" className="mission-reference-section__body mission-anchor">
              <div className="mission-subsection-label"><span>🎁</span><strong>Daily Bonus</strong><span className="mission-subsection-caption">Daily check-in reward</span></div>
              <DailyCheckinCard referenceStyle />
            </div>
            <div id="reward-ads" className="mission-reference-section__body mission-anchor">
              <div className="mission-subsection-label"><span>▶️</span><strong>Reward ads ({Math.min(ADS_TARGET, adsDone)}/{ADS_TARGET})</strong><span className="mission-subsection-caption">Watch ads to complete today’s bonus</span></div>
              <AdWatchingSection user={user} hideTitle lightMode sectionTitle="Reward ads" />
            </div>
          </section>

          <section id="sponsored-tasks" className="mission-reference-section mission-anchor" aria-label="Sponsored tasks">
            <SectionHeader icon="📋" title="Sponsored tasks" trailing={<span className="mission-section-count">{sponsoredDone}/1</span>} />
            <div className="mission-reference-section__body">
              <div className="mission-sponsored-intro">Complete one game or social task to finish this daily requirement.</div>
              <div className="mission-task-tabs" role="tablist" aria-label="Sponsored task type">
                {(['game', 'social'] as const).map((tab) => (
                  <button key={tab} type="button" role="tab" aria-selected={activeTaskTab === tab} onClick={() => setActiveTaskTab(tab)}>
                    {tab === 'game' ? <BarChart3 size={15} /> : <Users size={15} />}
                    {tab === 'game' ? 'Game tasks' : 'Social tasks'}
                  </button>
                ))}
              </div>
              <AdvertiserTaskFeed
                kind={activeTaskTab}
                title={activeTaskTab === 'game' ? 'Game tasks' : 'Social tasks'}
                hideTitle
                lightMode
                onTaskCompleted={() => setSponsoredDone(1)}
              />
            </div>
          </section>

          <section className="mission-reference-section mission-visits-placeholder" aria-label="Daily visits">
            <SectionHeader icon="🔗" title="Daily visits" trailing={<span className="mission-section-count mission-section-count--muted">0/{DAILY_VISITS_TARGET}</span>} />
            <div className="mission-reference-section__body">
              <div className="mission-visits-placeholder__content">
                <Link2 size={20} aria-hidden="true" />
                <div>
                  <strong>Channel visits will appear here</strong>
                  <p>Daily visits are ready for the next step once you share the visit rules.</p>
                </div>
              </div>
            </div>
          </section>

          <button type="button" className="mission-add-task-link" onClick={() => setCreateTaskOpen(true)}>
            <span>＋</span> Add your task
          </button>
        </div>
        <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
      </main>
    </Layout>
  );
}
