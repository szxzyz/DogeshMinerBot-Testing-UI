import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import Layout from '@/components/Layout';
import ReferralContestSection from '@/components/ReferralContestSection';
import AdWatchContestSection from '@/components/AdWatchContestSection';
type ContestTab = 'ad' | 'ref';
function getContestTab(): ContestTab {
  const params = new URLSearchParams(window.location.search);
  return params.get('contest') === 'ref' || params.get('section') === 'referral-contest' ? 'ref' : 'ad';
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
      <div style={{ background: 'transparent', minHeight: '100%', paddingBottom: 'calc(76px + max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px))' }}>
        <div className="angular-contest-tabs" role="tablist" aria-label="Leaderboard contests" style={{ display: 'flex', gap: 8, overflow: 'hidden', margin: '12px 12px 0' }}>
          {([['ad', 'Weekly'], ['ref', 'Referral']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => selectContest(id)} className="angular-contest-tab angular-cut-control" style={{ flex: 1, minHeight: 42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 12px', color: activeTab === id ? '#fff' : 'rgba(255,255,255,0.68)', background: activeTab === id ? '#353540' : '#1E1E26', border: 'none', fontSize: 13, fontWeight: activeTab === id ? 800 : 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>{label}</button>
          ))}
        </div>
        {activeTab === 'ad' ? <AdWatchContestSection /> : <ReferralContestSection />}
      </div>
    </Layout>
  );
}
