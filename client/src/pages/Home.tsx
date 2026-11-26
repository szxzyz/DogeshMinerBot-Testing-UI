import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import AutumnEventCard from '@/components/AutumnEventCard';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import PromoCodeInput from '@/components/PromoCodeInput';
import {
  ArrowRight,
  AtSign,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Flame,
  Github,
  Instagram,
  Lock,
  Star,
} from 'lucide-react';
import Layout from '@/components/Layout';
import { formatUserReward } from '@/lib/rewardFormat';

const noopButtonStyle: React.CSSProperties = { transform: 'none', cursor: 'default' };

const statCardStyle: React.CSSProperties = {
  flex: '1 1 0',
  minWidth: 0,
  padding: '8px 7px',
  background: 'linear-gradient(145deg, rgba(255,255,255,0.085), rgba(255,255,255,0.035))',
};

type NetworkIcon = 'instagram' | 'max' | 'github' | 'threads' | 'kick' | 'other';

function NetworkCard({ name, tasks, icon, accent, mark }: { name: string; tasks: number; icon: NetworkIcon; accent?: string; mark?: string }) {
  const iconTile = icon === 'instagram'
    ? <Instagram size={26} strokeWidth={2.2} />
    : icon === 'max'
      ? <span style={{ width: 26, height: 26, borderRadius: '50%', background: '#fff', color: '#1476ed', display: 'grid', placeItems: 'center', fontSize: 17, fontWeight: 950 }}>●</span>
      : icon === 'github'
        ? <Github size={28} fill="#fff" color="#fff" strokeWidth={1.8} />
        : icon === 'threads'
          ? <AtSign size={27} strokeWidth={2.2} />
          : icon === 'kick'
            ? <span style={{ fontSize: 22, fontWeight: 1000, letterSpacing: '-0.12em' }}>K<span style={{ fontSize: 13 }}>+</span></span>
            : <span style={{ fontSize: 19, lineHeight: 1, fontWeight: 950, letterSpacing: '-0.06em' }}>{mark ?? name.slice(0, 2)}</span>;
  const background = accent ?? (icon === 'instagram'
    ? 'linear-gradient(140deg, #f9ce34 0%, #ee2a7b 52%, #6228d7 100%)'
    : icon === 'max'
      ? 'linear-gradient(140deg, #148eff, #0860df)'
      : icon === 'kick'
        ? 'linear-gradient(145deg, #58f522, #32d800)'
        : 'linear-gradient(145deg, #303541, #171920)');

  return (
    <div className="angular-page-card angular-page-card--compact" style={{ minWidth: 0, minHeight: 92, padding: '8px 4px 7px', background: 'linear-gradient(145deg, #191b24, #151720)', border: '1px solid rgba(255,255,255,0.07)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
      <div className="angular-cut-control" style={{ width: 42, height: 42, display: 'grid', placeItems: 'center', marginBottom: 5, color: '#fff', background, boxShadow: '0 4px 12px rgba(0,0,0,0.28)' }}>{iconTile}</div>
      <div style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12, lineHeight: 1.2, fontWeight: 850, color: '#f7f7fa' }}>{name}</div>
      <div style={{ marginTop: 2, fontSize: 11, lineHeight: 1.1, fontWeight: 750, color: 'rgba(226,228,239,0.62)' }}>{tasks} {tasks === 1 ? 'task' : 'tasks'}</div>
      <span aria-hidden="true" className="angular-cut-control" style={{ position: 'absolute', right: '14%', top: 37, width: 21, height: 21, display: 'grid', placeItems: 'center', background: '#11131b', border: '1px solid rgba(255,255,255,0.18)', color: '#d8d9e0' }}><Lock size={11} /></span>
    </div>
  );
}

const additionalNetworks = [
  { name: 'Bluesky', tasks: 4, mark: '✦', accent: 'linear-gradient(145deg, #168df4, #0870df)' },
  { name: 'Dzen', tasks: 4, mark: '✦', accent: 'linear-gradient(145deg, #343743, #171920)' },
  { name: 'Discord', tasks: 3, mark: '●', accent: 'linear-gradient(145deg, #7478ff, #4d52df)' },
  { name: 'VK', tasks: 3, mark: 'ᴠκ', accent: 'linear-gradient(145deg, #168df4, #0870df)' },
  { name: 'Bilibili', tasks: 3, mark: 'TV', accent: 'linear-gradient(145deg, #ff78ae, #ed5395)' },
  { name: 'Snapchat', tasks: 3, mark: 'S', accent: 'linear-gradient(145deg, #fff21a, #ebd900)' },
  { name: 'SoundCloud', tasks: 2, mark: '≋', accent: 'linear-gradient(145deg, #ff7728, #f14b11)' },
  { name: 'LinkedIn', tasks: 2, mark: 'in', accent: 'linear-gradient(145deg, #168df4, #0870df)' },
  { name: 'X (Twitter)', tasks: 2, mark: 'X', accent: 'linear-gradient(145deg, #303541, #171920)' },
  { name: 'Quora', tasks: 1, mark: 'Q', accent: 'linear-gradient(145deg, #e33b45, #ad242b)' },
  { name: 'Twitch', tasks: 1, mark: '▣', accent: 'linear-gradient(145deg, #9b51f5, #7135d7)' },
  { name: 'OK', tasks: 1, mark: 'OK', accent: 'linear-gradient(145deg, #ff9a1f, #e57800)' },
  { name: 'Lemon8', tasks: 1, mark: 'L8', accent: 'linear-gradient(145deg, #fff21a, #e1d500)' },
  { name: 'Mastodon', tasks: 1, mark: 'm', accent: 'linear-gradient(145deg, #7766f4, #5846db)' },
  { name: 'TikTok', tasks: 1, mark: '♪', accent: 'linear-gradient(145deg, #303541, #171920)' },
];

export default function Home() {
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [showMoreNetworks, setShowMoreNetworks] = useState(false);
  const [period, setPeriod] = useState<7 | 30>(7);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: earnings } = useQuery<Array<{ date: string; amount: number }>>({
    queryKey: ['/api/earnings/chart', period],
    queryFn: async () => {
      const response = await fetch(`/api/earnings/chart?period=${period === 7 ? 'week' : '30days'}`, { credentials: 'include' });
      return response.ok ? response.json() : [];
    }, retry: false, staleTime: 60_000,
  });
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const balance = Math.max(0, Number(user?.usdBalance ?? user?.earningBalance ?? 0) || 0);
  const earned = (earnings ?? []).reduce((total, item) => total + (Number(item.amount) || 0), 0);
  const withdrawalMinimum = Math.max(0, Number(appSettings?.minimumWithdrawalUSD ?? 0.1) || 0.1);
  const progress = withdrawalMinimum > 0 ? Math.min(100, (balance / withdrawalMinimum) * 100) : 0;

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white" style={{ background: '#08090f' }}>
        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        <section className="angular-page-card" aria-label="Balance dashboard" style={{ position: 'relative', overflow: 'hidden', marginBottom: 10, padding: '14px 12px 7px', background: 'radial-gradient(circle at 8% 18%, rgba(255,255,255,0.08) 1px, transparent 1.4px) 0 0 / 28px 28px, linear-gradient(155deg, #3a1d10 0%, #20171b 26%, #100f16 52%, #090910 100%)', boxShadow: '0 12px 32px rgba(246,74,77,0.12), inset 0 1px 0 rgba(255,255,255,0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
            <span style={{ fontSize: 11, letterSpacing: '0.16em', fontWeight: 850, color: 'rgba(238,238,244,0.78)' }}>BALANCE</span>
            <span className="angular-cut-control" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 8px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', color: '#e8dfda', fontSize: 11, fontWeight: 750 }}><Flame size={13} fill="#ff8847" color="#ff8847" />1 day in a row</span>
          </div>

          <div style={{ fontSize: 'clamp(42px, 12vw, 54px)', lineHeight: 1, fontWeight: 950, letterSpacing: '-0.065em', fontVariantNumeric: 'tabular-nums', marginBottom: 10 }}>{formatUserReward(balance)}</div>
          <div style={{ height: 7, overflow: 'hidden', background: 'rgba(255,255,255,0.13)', marginBottom: 7 }}><div style={{ width: `${progress}%`, height: '100%', background: 'linear-gradient(90deg, #ff8b42 0%, #ff4c7b 100%)', boxShadow: '0 0 12px rgba(255,92,105,0.35)' }} /></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 11, color: 'rgba(234,232,237,0.7)', fontSize: 11, lineHeight: 1.3, fontWeight: 600 }}>
            <span>You can withdraw from <strong style={{ color: '#fff' }}>{formatUserReward(withdrawalMinimum)}</strong></span>
            <span style={{ whiteSpace: 'nowrap' }}><strong style={{ color: '#fff' }}>{formatUserReward(Math.max(0, withdrawalMinimum - balance))}</strong> to go</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            <button type="button" onClick={() => document.getElementById('available-tasks')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 42, border: '1px solid rgba(255,255,255,0.92)', background: 'linear-gradient(180deg, #fff, #e8e8ec)', color: '#17171b', fontSize: 13, fontWeight: 900, boxShadow: '0 3px 0 rgba(255,255,255,0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>Find tasks <ArrowRight size={18} /></button>
            <button type="button" onClick={() => setWithdrawOpen(true)} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 42, border: '1px solid rgba(255,255,255,0.24)', background: 'linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0.045))', color: '#f7f7fa', fontSize: 13, fontWeight: 850 }}>Withdraw</button>
          </div>

          <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
            <div className="angular-page-card" style={statCardStyle}><div style={{ color: 'rgba(238,239,245,0.63)', fontSize: 10, marginBottom: 3 }}>Today</div><div style={{ color: '#fff', fontSize: 16, lineHeight: 1.15, fontWeight: 900 }}>{formatUserReward(earned)}</div><div style={{ color: 'rgba(238,239,245,0.55)', fontSize: 10, marginTop: 3 }}>actual earnings</div></div>
            <div className="angular-page-card" style={statCardStyle}><div style={{ color: 'rgba(238,239,245,0.63)', fontSize: 10, marginBottom: 3 }}>On review</div><div style={{ color: '#fff', fontSize: 16, lineHeight: 1.15, fontWeight: 900 }}>0.0000</div><div style={{ color: 'rgba(238,239,245,0.55)', fontSize: 10, marginTop: 3 }}>pending</div></div>
            <div className="angular-page-card" style={statCardStyle}><div style={{ color: 'rgba(238,239,245,0.63)', fontSize: 10, marginBottom: 3 }}>Paid out</div><div style={{ color: '#fff', fontSize: 16, lineHeight: 1.15, fontWeight: 900 }}>0.0000</div><div style={{ color: 'rgba(238,239,245,0.55)', fontSize: 10, marginTop: 3 }}>payouts</div></div>
          </div>

          <div style={{ margin: '0 -12px -7px', padding: '9px 12px 11px', borderTop: '1px solid rgba(255,145,95,0.3)', background: 'linear-gradient(110deg, rgba(255,139,66,0.2), rgba(255,76,123,0.12) 58%, rgba(255,255,255,0.035))', boxShadow: 'inset 0 1px 10px rgba(255,117,67,0.1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 7 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ color: 'rgba(255,231,218,0.9)', fontSize: 10, fontWeight: 850, letterSpacing: '0.15em' }}>LAST {period} DAYS</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}><strong style={{ color: '#fff', fontSize: 21, lineHeight: 1.1, letterSpacing: '-0.045em' }}>+{formatUserReward(earned)}</strong><span style={{ color: 'rgba(255,238,229,0.78)', fontSize: 10 }}>earned</span></div>
              </div>
              <div style={{ display: 'flex', padding: 3, gap: 3, background: 'linear-gradient(145deg, rgba(246,119,62,0.3), rgba(173,66,93,0.24))', border: '1px solid rgba(255,145,95,0.35)', boxShadow: 'inset 0 1px 8px rgba(255,117,67,0.12)' }}>
              {([7, 30] as const).map(days => <button key={days} type="button" aria-pressed={period === days} onClick={() => setPeriod(days)} className="angular-cut-control" style={{ ...noopButtonStyle, minHeight: 30, padding: '0 8px', border: period === days ? '1px solid rgba(255,255,255,0.18)' : 0, background: period === days ? 'linear-gradient(180deg, #ff9a54, #e85f55)' : 'transparent', color: period === days ? '#fff' : 'rgba(255,245,240,0.8)', fontSize: 11, fontWeight: 800 }}>{days} days</button>)}
              </div>
            </div>
          </div>

        </section>

        <section className="angular-page-card" id="available-tasks" aria-label="Available tasks and networks" style={{ overflow: 'hidden', background: 'linear-gradient(145deg, #111218, #0d0e14)', boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
          <div style={{ padding: '10px 9px 9px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9 }}>
              <div className="angular-cut-control" style={{ width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center', color: '#e8ffff', background: 'linear-gradient(145deg, #20c6bd, #09a5c8)', boxShadow: '0 5px 14px rgba(0,191,202,0.2)' }}><CheckSquare size={22} strokeWidth={2.4} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 16, lineHeight: 1.2, fontWeight: 900, color: '#f8f8fb' }}>Available now</div>
                <div style={{ marginTop: 2, fontSize: 12, lineHeight: 1.2, color: 'rgba(230,232,240,0.57)' }}>71 tasks in 20 networks</div>
              </div>
              <button type="button" className="angular-cut-control" style={{ ...noopButtonStyle, display: 'inline-flex', alignItems: 'center', gap: 1, border: 0, padding: '5px 0 5px 2px', background: 'transparent', color: '#f3a04e', fontSize: 13, fontWeight: 850, whiteSpace: 'nowrap' }}>All tasks <ChevronRight size={16} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
              <NetworkCard name="Instagram" tasks={12} icon="instagram" />
              <NetworkCard name="MAX" tasks={11} icon="max" />
              <NetworkCard name="GitHub" tasks={6} icon="github" />
              <NetworkCard name="Threads" tasks={5} icon="threads" />
              <NetworkCard name="Kick" tasks={4} icon="kick" />
              {showMoreNetworks && additionalNetworks.map((network) => (
                <NetworkCard key={network.name} {...network} icon="other" />
              ))}
              <button type="button" aria-expanded={showMoreNetworks} onClick={() => setShowMoreNetworks((open) => !open)} className="angular-page-card angular-page-card--compact" style={{ minWidth: 0, minHeight: 92, padding: 7, background: 'linear-gradient(145deg, #191b24, #151720)', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#f5f5fa', cursor: 'pointer' }}>
                <strong style={{ fontSize: 22, lineHeight: 1.1, fontWeight: 950 }}>{showMoreNetworks ? '−' : '+15'}</strong>
                <span style={{ marginTop: 3, textAlign: 'center', color: 'rgba(226,228,239,0.62)', fontSize: 10, lineHeight: 1.2 }}>{showMoreNetworks ? 'show less' : 'more networks'}</span>
                {showMoreNetworks && <ChevronDown size={14} style={{ marginTop: 2, transform: 'rotate(180deg)' }} />}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 10, padding: '2px 1px' }}>
              <Lock size={15} color="rgba(174,179,198,0.7)" />
              <span style={{ flex: 1, color: 'rgba(174,179,198,0.8)', fontSize: 11, lineHeight: 1.35 }}>Link a social account to open its tasks.</span>
              <button type="button" className="angular-cut-control" style={{ ...noopButtonStyle, border: 0, padding: '5px 2px 5px 5px', background: 'transparent', color: '#f3a04e', fontSize: 12, fontWeight: 850, whiteSpace: 'nowrap' }}>Link account</button>
            </div>
          </div>

          <div style={{ borderTop: '1px solid rgba(255,255,255,0.09)', padding: '10px 9px', background: 'linear-gradient(100deg, rgba(107,54,176,0.24), rgba(67,35,110,0.12) 58%, rgba(255,255,255,0.015))', display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="angular-cut-control" style={{ width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center', color: '#fff', background: 'linear-gradient(145deg, #a855f7, #c026d3)', boxShadow: '0 4px 12px rgba(168,85,247,0.22)' }}><Star size={22} strokeWidth={2.3} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: '#f8f7fb', fontSize: 15, lineHeight: 1.2, fontWeight: 900 }}>Premium tasks</div>
              <div style={{ marginTop: 3, color: 'rgba(174,179,198,0.8)', fontSize: 11, lineHeight: 1.35 }}>Up to $0.80 a task. They open after your first withdrawal.</div>
            </div>
            <Lock size={18} color="#c5a6ff" />
          </div>
        </section>

        <DailyCheckinCard />

        <div style={{ marginBottom: 10 }}>
          <PromoCodeInput />
        </div>

        <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balance} />
      </main>
    </Layout>
  );
}
