import { useState } from 'react';
import { Bot, Eye, Heart, Megaphone, MessageCircle, Play, Send, Users } from 'lucide-react';
import AdWatchingSection from '@/components/AdWatchingSection';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';

type TelegramTab = 'ads' | 'channels' | 'groups' | 'views' | 'bots' | 'reactions' | 'comments';

const TABS: { id: TelegramTab; label: string; Icon: typeof Play }[] = [
  { id: 'ads', label: 'Ads', Icon: Play },
  { id: 'channels', label: 'Channels', Icon: Megaphone },
  { id: 'groups', label: 'Groups', Icon: Users },
  { id: 'views', label: 'Views', Icon: Eye },
  { id: 'bots', label: 'Bots', Icon: Bot },
  { id: 'reactions', label: 'Reactions', Icon: Heart },
  { id: 'comments', label: 'Comments', Icon: MessageCircle },
];

export default function TelegramEarningsSection({ user }: { user: any }) {
  const [activeTab, setActiveTab] = useState<TelegramTab>('ads');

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

      {activeTab === 'ads' && <AdWatchingSection user={user} hideTitle />}
      {activeTab === 'channels' && <AdvertiserTaskFeed kind="social" taskType="channel" title="Channels" hideTitle />}
      {activeTab === 'groups' && <AdvertiserTaskFeed kind="social" taskType="group" title="Groups" hideTitle />}
      {activeTab === 'views' && <AdvertiserTaskFeed kind="social" taskType="view" title="Views" hideTitle />}
      {activeTab === 'bots' && <AdvertiserTaskFeed kind="game" taskType="bot" title="Bots" hideTitle />}
      {activeTab === 'reactions' && <AdvertiserTaskFeed kind="social" taskType="reaction" title="Reactions" hideTitle />}
      {activeTab === 'comments' && <AdvertiserTaskFeed kind="social" taskType="comment" title="Comments" hideTitle />}
    </div>
  );
}
