import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import Layout from '@/components/Layout';
import ReferralContestSection from '@/components/ReferralContestSection';
import AdWatchContestSection from '@/components/AdWatchContestSection';
type ContestTab = 'weekly' | 'monthly' | 'ref';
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
      <div style={{ background: 'transparent', minHeight: '100%', paddingBottom: 'calc(76px + max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px))' }}>
        <header style={{ margin: '18px 16px 14px' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 30, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.04em' }}>Ranks</h1>
          <p style={{ margin: '8px 0 0', color: 'rgba(255,255,255,0.62)', fontSize: 15, lineHeight: 1.4, fontWeight: 600 }}>Weekly, monthly and referral contests. Compete, rank up, win.</p>
        </header>
        <div className="angular-contest-tabs" role="tablist" aria-label="Leaderboard contests" style={{ display: 'flex', gap: 3, overflow: 'hidden', margin: '0 12px 12px', padding: 4, borderRadius: 22, background: 'rgba(13,13,26,0.72)', border: '1px solid rgba(216,180,254,0.28)' }}>
          {([['weekly', 'Weekly'], ['monthly', 'Monthly'], ['ref', 'Referral']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => selectContest(id)} className="angular-contest-tab angular-cut-control" style={{ flex: 1, minWidth: 0, minHeight: 42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 8px', color: activeTab === id ? '#fff' : 'rgba(216,180,254,0.8)', background: activeTab === id ? 'linear-gradient(90deg, #4936D5, #5B48E8)' : 'transparent', border: activeTab === id ? '1px solid rgba(216,180,254,0.38)' : 0, borderRadius: 18, fontSize: 12, fontWeight: 850, whiteSpace: 'nowrap', cursor: 'pointer' }}>{label}</button>
          ))}
        </div>
        {activeTab === 'ref' ? <ReferralContestSection /> : <AdWatchContestSection contestPeriod={activeTab} />}
      </div>
    </Layout>
  );
}
