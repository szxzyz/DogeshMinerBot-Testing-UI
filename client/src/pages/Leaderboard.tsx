import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import Layout from '@/components/Layout';
import ReferralContestSection from '@/components/ReferralContestSection';
import AdWatchContestSection from '@/components/AdWatchContestSection';
type ContestTab = 'weekly' | 'monthly' | 'ref';
const TAB_ACCENT: Record<ContestTab, string> = {
  weekly: 'linear-gradient(90deg, #4936D5, #5B48E8)',
  monthly: 'linear-gradient(90deg, #4936D5, #5B48E8)',
  ref: 'linear-gradient(90deg, #4936D5, #5B48E8)',
};
function getContestTab(): ContestTab {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('contest') || params.get('section');
  return tab === 'ref' || tab === 'referral-contest' ? 'ref' : tab === 'monthly' ? 'monthly' : 'weekly';
}
export default function Leaderboard() {
  useAuth();
  const [activeTab, setActiveTab] = useState<ContestTab>(getContestTab);
  useEffect(() => {
    const syncFromUrl = () => setActiveTab(getContestTab());
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);
  const selectContest = (tab: ContestTab) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('contest', tab);
    url.searchParams.delete('section');
    window.history.pushState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  };

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white" style={{ background: 'transparent', minHeight: '100%', paddingBottom: 'calc(76px + max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px))' }}>
        <header style={{ margin: '2px 4px 14px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 'clamp(27px, 7vw, 34px)', lineHeight: 1.02, fontWeight: 950, letterSpacing: '-0.05em' }}>
            Rise to the<br /><span style={{ background: 'linear-gradient(90deg,#9657f5,#e143a7)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Top</span>
          </h1>
          <p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,0.62)', fontSize: 13, lineHeight: 1.4, fontWeight: 500 }}>Weekly, monthly and referral contests. Compete, rank up, win.</p>
        </header>
        <div className="filter-button-group" role="tablist" aria-label="Leaderboard contests" style={{ display: 'flex', gap: 6, padding: 4, margin: '0 12px 10px', background: '#101015', borderRadius: 16 }}>
          {([['weekly', 'Weekly'], ['monthly', 'Monthly'], ['ref', 'Referral']] as const).map(([id, label]) => {
            const selected = activeTab === id;
            return <button key={id} type="button" role="tab" aria-selected={selected} onClick={() => selectContest(id)} className="angular-cut-control" style={{ flex: 1, minWidth: 0, minHeight: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 8px', color: selected ? '#fff' : 'rgba(255,255,255,0.68)', background: selected ? TAB_ACCENT[id] : '#15131F', border: 0, borderRadius: 12, fontSize: 13, fontWeight: 850, whiteSpace: 'nowrap', cursor: 'pointer' }}>{label}</button>;
          })}
        </div>
        {activeTab === 'ref' ? <ReferralContestSection /> : <AdWatchContestSection contestPeriod={activeTab} />}
      </main>
    </Layout>
  );
}
