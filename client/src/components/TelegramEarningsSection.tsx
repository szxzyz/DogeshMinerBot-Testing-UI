import { useState } from 'react';
import { Bot, Eye, LayoutGrid, ListChecks, Megaphone, Play, Send } from 'lucide-react';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import AdWatchingSection from '@/components/AdWatchingSection';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import DailyMissionTasks, { StarterTasksSection } from '@/components/DailyMissionTasks';

type TelegramTab = 'all' | 'ads' | 'channels' | 'bots' | 'views' | 'quests';

const TABS: { id: TelegramTab; label: string; Icon: typeof Send }[] = [
  { id: 'all', label: 'All', Icon: LayoutGrid },
  { id: 'ads', label: 'Ads', Icon: Play },
  { id: 'channels', label: 'Channels', Icon: Megaphone },
  { id: 'bots', label: 'Bots', Icon: Bot },
  { id: 'views', label: 'Views', Icon: Eye },
  { id: 'quests', label: 'Quests', Icon: ListChecks },
];

export default function TelegramEarningsSection({ user }: { user: any }) {
  const [activeTab, setActiveTab] = useState<TelegramTab>('all');

  return (
    <div style={{ marginBottom: 18 }}>
      <div className="angular-page-card" style={{ padding: '12px 12px 10px', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 11 }}>
          <span aria-hidden="true" style={{ width: 34, height: 34, flexShrink: 0, borderRadius: 10, display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg, #25527C, #326B9C)', color: '#fff' }}>
            <Send size={18} />
          </span>
          <h2 style={{ margin: 0, color: '#fff', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}>Telegram Earnings</h2>
        </div>
        <div role="tablist" aria-label="Telegram earning categories" className="scrollbar-hide" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
          {TABS.map(({ id, label, Icon }) => {
            const selected = activeTab === id;
            return (
              <button key={id} type="button" role="tab" aria-selected={selected} onClick={() => setActiveTab(id)} className="angular-cut-control" style={{ flex: '0 0 auto', minHeight: 36, padding: '0 13px', border: 0, borderRadius: 999, background: selected ? 'linear-gradient(90deg, #25527C, #326B9C)' : '#1E2A36', color: selected ? '#E9B64D' : 'rgba(255,255,255,0.68)', fontSize: 13, fontWeight: 850, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                <Icon size={15} strokeWidth={2.4} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'all' && <AdvertiserTaskFeed kind="all" title="All Tasks" hideTitle />}
      {activeTab === 'ads' && <AdWatchingSection user={user} hideTitle />}
      {activeTab === 'channels' && <AdvertiserTaskFeed kind="social" taskType="channel" title="Channels" hideTitle />}
      {activeTab === 'views' && <AdvertiserTaskFeed kind="social" taskType="view" title="Views" hideTitle />}
      {activeTab === 'bots' && <AdvertiserTaskFeed kind="game" taskType="bot" title="Bots" hideTitle />}
      {activeTab === 'quests' && (
        <section className="section-group--daily" aria-label="Daily quests">
          <div className="angular-page-card" style={{ padding: '3px 12px', background: 'linear-gradient(145deg, rgba(255,255,255,0.085), rgba(255,255,255,0.035))', border: 'none' }}>
            <DailyCheckinCard grouped />
            <DailyMissionTasks grouped />
            <StarterTasksSection hideTitle grouped />
          </div>
        </section>
      )}
    </div>
  );
}
