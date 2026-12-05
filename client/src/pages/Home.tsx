import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Eye, Gamepad2, Users } from 'lucide-react';
import BalanceDashboard from '@/components/BalanceDashboard';
import Layout from '@/components/Layout';
import DailyCheckinCard from '@/components/DailyCheckinCard';
import PromoCodeInput from '@/components/PromoCodeInput';
import FeaturedTasksSection from '@/components/FeaturedTasksSection';
import SpinSheet from '@/components/SpinSheet';

const AD_PROVIDERS = [
  { id: 'adsgram', dailyLimit: 40, rewardPerAd: 0.0005 },
  { id: 'monetag', dailyLimit: 30, rewardPerAd: 0.0003 },
  { id: 'gigapub', dailyLimit: 30, rewardPerAd: 0.0003 },
  { id: 'uslads', dailyLimit: 20, rewardPerAd: 0.0003 },
] as const;

function formatSpinCountdown(nextFreeSpinAt: string, now: number) {
  const seconds = Math.max(0, Math.floor((new Date(nextFreeSpinAt).getTime() - now) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function SpinPinwheelIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true" style={{ animation: 'spin 1.8s linear infinite' }}>
      <defs>
        <linearGradient id="spin-pinwheel-gradient" x1="9" y1="4" x2="24" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ff6875" />
          <stop offset="1" stopColor="#dc2626" />
        </linearGradient>
      </defs>
      <g fill="url(#spin-pinwheel-gradient)">
        <path d="M16 16C13.9 13.1 10.2 7.8 11.9 3.7c1.2-2.9 4.8-3 6.5-.4 2 3.2-.5 8.5-2.4 12.7Z" />
        <path d="M16 16C13.9 13.1 10.2 7.8 11.9 3.7c1.2-2.9 4.8-3 6.5-.4 2 3.2-.5 8.5-2.4 12.7Z" transform="rotate(120 16 16)" />
        <path d="M16 16C13.9 13.1 10.2 7.8 11.9 3.7c1.2-2.9 4.8-3 6.5-.4 2 3.2-.5 8.5-2.4 12.7Z" transform="rotate(240 16 16)" />
      </g>
      <path d="m16 12.8 3.2 3.2-3.2 3.2-3.2-3.2 3.2-3.2Z" fill="#ffb3b8" />
    </svg>
  );
}

export default function Home() {
  const [, setLocation] = useLocation();
  const [spinOpen, setSpinOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], staleTime: 15_000, refetchInterval: 30_000 });
  const { data: spinStatus } = useQuery<any>({ queryKey: ['/api/spin/status'], staleTime: 15_000, refetchInterval: 30_000 });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const freeSpinCountdown = spinStatus?.nextFreeSpinAt ? formatSpinCountdown(spinStatus.nextFreeSpinAt, now) : null;
  const spinsRemaining = Math.max(0, Number(spinStatus?.referralSpins || 0)) + (spinStatus?.freeSpinAvailable ? 1 : 0);
  const spinSubtitle = spinsRemaining > 0
    ? `${spinsRemaining} spin${spinsRemaining === 1 ? '' : 's'} left`
    : freeSpinCountdown || '0 spins left';

  const maxAdReward = appSettings ? AD_PROVIDERS.reduce((total, provider) => {
    if (appSettings[`${provider.id}Enabled`] === false) return total;
    const limit = Math.max(0, Number(appSettings[`${provider.id}AdLimit`] ?? provider.dailyLimit) || 0);
    const reward = Math.max(0, Number(appSettings[`${provider.id}RewardPerAd`] ?? provider.rewardPerAd) || 0);
    return total + limit * reward;
  }, 0) : null;
  const inviteJoinReward = Number(appSettings?.referralJoinRewardGold ?? 0.0005) || 0;
  const inviteActiveReward = Number(appSettings?.referralActiveRewardGold ?? 0.002) || 0;
  const inviteReward = inviteJoinReward + inviteActiveReward;

  const shortcutStyle = {
    minWidth: 0,
    minHeight: 102,
    padding: '9px 3px 8px',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    border: '1px solid rgba(168,85,247,0.24)',
    borderRadius: 14,
    background: 'linear-gradient(145deg, #21182e, #19151f)',
    color: '#fff',
    cursor: 'pointer',
    touchAction: 'manipulation' as const,
  };
  const shortcutLabelStyle = { fontSize: 14, fontWeight: 900, lineHeight: 1.05 };
  const shortcutMetaStyle = { minHeight: 12, color: 'rgba(255,255,255,0.68)', fontSize: 10, fontWeight: 700, lineHeight: 1, textAlign: 'center' as const, whiteSpace: 'nowrap' as const };

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <div style={{ marginBottom: 10 }}>
          <BalanceDashboard />
        </div>

        <section aria-label="Daily check-in" style={{ marginBottom: 10 }}>
          <DailyCheckinCard />
        </section>

        <section aria-label="Promo code" style={{ marginBottom: 10 }}>
          <PromoCodeInput />
        </section>

        <section aria-label="Quick actions" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 7, marginBottom: 16 }}>
          <button type="button" onClick={() => setSpinOpen(true)} aria-label="Open Spin" style={shortcutStyle}>
            <SpinPinwheelIcon />
            <span style={shortcutLabelStyle}>Spin</span>
            <span style={shortcutMetaStyle}>{spinSubtitle}</span>
          </button>
          <button type="button" onClick={() => setLocation('/game')} aria-label="Open Play" style={shortcutStyle}>
            <Gamepad2 size={32} strokeWidth={2.2} aria-hidden="true" style={{ color: '#c084fc' }} />
            <span style={shortcutLabelStyle}>Play</span>
            <span style={shortcutMetaStyle}>Catch</span>
          </button>
          <button type="button" onClick={() => setLocation('/mission?section=ad-watch')} aria-label="Open Watch Ads" style={shortcutStyle}>
            <Eye size={32} strokeWidth={2.2} aria-hidden="true" style={{ color: '#c084fc' }} />
            <span style={shortcutLabelStyle}>Watch</span>
            <span style={shortcutMetaStyle}>{maxAdReward === null ? '…' : `+$${maxAdReward.toFixed(4)}`}</span>
          </button>
          <button type="button" onClick={() => setLocation('/affiliates')} aria-label="Invite friends" style={shortcutStyle}>
            <Users size={32} strokeWidth={2.2} aria-hidden="true" style={{ color: '#c084fc' }} />
            <span style={shortcutLabelStyle}>Invite</span>
            <span style={shortcutMetaStyle}>+${inviteReward.toFixed(4)} each</span>
          </button>
        </section>

        <FeaturedTasksSection />

        <button type="button" onClick={() => setLocation('/mission')} className="angular-page-card home-card-surface" style={{ width: '100%', minHeight: 52, padding: '0 14px', border: 0, color: '#fff', fontSize: 13, fontWeight: 900, cursor: 'pointer' }}>
          Open daily quests and game missions
        </button>
      </main>
      <SpinSheet open={spinOpen} onClose={() => setSpinOpen(false)} status={spinStatus} />
    </Layout>
  );
}
