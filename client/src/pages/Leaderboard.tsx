import { useLocation } from 'wouter';
import { useAuth } from '@/hooks/useAuth';
import Layout from '@/components/Layout';
import ReferralContestSection from '@/components/ReferralContestSection';
import AdWatchContestSection from '@/components/AdWatchContestSection';

export default function Leaderboard() {
  useAuth();
  const [location, setLocation] = useLocation();
  const params = new URLSearchParams(location.split('?')[1] || '');
  const activeTab = params.get('contest') === 'ref' || params.get('section') === 'referral-contest' ? 'ref' : 'ad';

  return (
    <Layout>
      <div style={{ background: 'transparent', minHeight: '100%', paddingBottom: 'calc(76px + max(var(--tg-content-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 6px))' }}>
        <div className="angular-contest-tabs" role="tablist" aria-label="Leaderboard contests" style={{ display: 'flex', gap: 8, overflow: 'hidden', margin: '12px 12px 0' }}>
          {([['ad', 'Weekly'], ['ref', 'Referral']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => setLocation(`/leaderboard?contest=${id}`)} className="angular-contest-tab angular-cut-control" style={{ flex: 1, minHeight: 42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 12px', color: activeTab === id ? '#fff' : 'rgba(255,255,255,0.68)', background: activeTab === id ? '#353540' : '#1E1E26', border: 'none', fontSize: 13, fontWeight: activeTab === id ? 800 : 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>{label}</button>
          ))}
        </div>
        {activeTab === 'ad' ? <AdWatchContestSection /> : <ReferralContestSection />}
      </div>
    </Layout>
  );
}
