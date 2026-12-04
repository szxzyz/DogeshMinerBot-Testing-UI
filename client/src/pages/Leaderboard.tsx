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
        <div className="angular-contest-tabs" role="tablist" aria-label="Leaderboard contests" style={{ display: 'flex', gap: 3, overflow: 'hidden', margin: '12px 12px 0', padding: 3, background: 'rgba(13,13,26,0.72)', border: '1px solid rgba(0,198,251,0.28)' }}>
          {([['ad', 'Weekly'], ['ref', 'Referral']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => selectContest(id)} className="angular-contest-tab angular-cut-control" style={{ flex: 1, minWidth: 0, minHeight: 34, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 8px', color: activeTab === id ? '#fff' : 'rgba(0,198,251,0.8)', background: activeTab === id ? 'linear-gradient(180deg, #00C6FB 0%, #005BEA 100%)' : 'transparent', border: activeTab === id ? '1px solid rgba(0,198,251,0.38)' : 0, fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap', cursor: 'pointer' }}>{label}</button>
          ))}
        </div>
        {activeTab === 'ad' ? <AdWatchContestSection /> : <ReferralContestSection />}
      </div>
    </Layout>
  );
}
