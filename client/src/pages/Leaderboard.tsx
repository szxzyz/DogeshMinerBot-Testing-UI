import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import Layout from '@/components/Layout';
import ReferralContestSection from '@/components/ReferralContestSection';
import AdWatchContestSection from '@/components/AdWatchContestSection';
type ContestTab = 'weekly' | 'monthly' | 'ref';
const TAB_ACCENT: Record<ContestTab, string> = {
  weekly: 'linear-gradient(90deg, #25527C, #326B9C)',
  monthly: 'linear-gradient(90deg, #25527C, #326B9C)',
  ref: 'linear-gradient(90deg, #25527C, #326B9C)',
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
      <main style={{ background: 'transparent', minHeight: '100%', paddingBottom: 'calc(76px + max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px))' }}>
        <header style={{ maxWidth: 448, margin: '10px auto 14px', padding: '0 16px', color: '#fff' }}>
          <h1 style={{ margin: 0, color: '#fff', fontSize: 'clamp(27px, 7vw, 34px)', lineHeight: 1.02, fontWeight: 950, letterSpacing: '-0.05em' }}>
            Rank<br /><span style={{ background: 'linear-gradient(90deg,#326B9C,#55A8E8)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Rise to the top</span>
          </h1>
        </header>
        <div className="filter-button-group" role="tablist" aria-label="Leaderboard contests" style={{ display: 'flex', gap: 6, padding: 4, margin: '0 12px 10px', background: '#17212C', borderRadius: 16 }}>
          {([['weekly', 'Weekly'], ['monthly', 'Monthly'], ['ref', 'Referral']] as const).map(([id, label]) => {
            const selected = activeTab === id;
            return <button key={id} type="button" role="tab" aria-selected={selected} onClick={() => selectContest(id)} className="angular-cut-control" style={{ flex: 1, minWidth: 0, minHeight: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 8px', color: selected ? '#fff' : 'rgba(255,255,255,0.68)', background: selected ? TAB_ACCENT[id] : '#1E2A36', border: 0, borderRadius: 12, fontSize: 13, fontWeight: 850, whiteSpace: 'nowrap', cursor: 'pointer' }}>{label}</button>;
          })}
        </div>
        {activeTab === 'ref' ? <ReferralContestSection /> : <AdWatchContestSection contestPeriod={activeTab} />}
      </main>
    </Layout>
  );
}
