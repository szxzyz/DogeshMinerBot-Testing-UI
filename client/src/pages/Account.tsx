import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, ArrowUp, ChevronRight, FileCheck2, Gift, Globe, Loader2, Plus, Receipt, Shield, Star, User } from 'lucide-react';
import { RiBarChartFill } from 'react-icons/ri';
import { BsQuestionCircleFill } from 'react-icons/bs';
import { MdOutlineSupportAgent } from 'react-icons/md';
import { useAdmin } from '@/hooks/useAdmin';
import { useSupportLink } from '@/hooks/useSupportLink';
import { useLocation } from 'wouter';
import { useLanguage } from '@/hooks/useLanguage';
import { showNotification } from '@/components/AppNotification';
import Layout from '@/components/Layout';
import MenuPopup from '@/components/GameMenuPopup';
import DepositPopup from '@/components/DepositPopup';
import GameWithdrawPopup from '@/components/GameWithdrawPopup';
import WalletDialog from '@/components/WalletDialog';
import GoldExchangePopup from '@/components/GoldExchangePopup';
import { TonIcon } from '@/components/TonIcon';
import { GEMS_PER_TON } from '@/lib/tonPriceService';

type AccountMenuView = 'transactions' | 'stats' | 'faq' | 'legal' | 'language';
const ACCOUNT_CARD_BACKGROUND = 'var(--giveaway-card-surface)';

function valueOf(...values: unknown[]): number {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function fixed4(value: number): string {
  return value.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
}

export default function Account() {
  const { isAdmin } = useAdmin();
  const supportLink = useSupportLink();
  const [, setLocation] = useLocation();
  const [menuView, setMenuView] = useState<AccountMenuView | null>(null);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [giftsOpen, setGiftsOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const { t } = useLanguage();

  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: appConfig } = useQuery<any>({ queryKey: ['/api/config/app'], retry: false, staleTime: 300000 });
  const { data: historyData, isLoading: historyLoading } = useQuery<any>({ queryKey: ['/api/withdrawals'], retry: false });

  const telegramUser = typeof window !== 'undefined' ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user : null;
  const profilePhoto = telegramUser?.photo_url || user?.profileImageUrl || null;
  const displayName = user?.firstName || telegramUser?.first_name || 'User';
  const username = user?.telegramUsername || telegramUser?.username || null;
  const telegramId = user?.telegramId || telegramUser?.id?.toString() || null;
  const proofOfPaymentLink = String(appConfig?.payoutChannelUrl || appConfig?.proofOfPaymentLink || '').trim();

  const goldBalance = Math.max(0, Math.floor(valueOf(user?.balance, user?.balanceGold, user?.balance_gold, user?.gemBalance)));
  const tonBalance = Math.max(0, valueOf(user?.tonBalance));
  const usdtBalance = Math.max(0, valueOf(user?.usdBalance, user?.usdtBalance));
  const starsBalance = Math.max(0, valueOf(user?.starBalance, user?.starsBalance, user?.telegramStarsBalance));
  const tonEquivalent = goldBalance / GEMS_PER_TON;
  const withdrawals = Array.isArray(historyData?.withdrawals) ? historyData.withdrawals : [];

  const openSupport = () => {
    if (!supportLink) {
      showNotification('Support link is not configured', 'error');
      return;
    }
    const tgWebApp = (window as any).Telegram?.WebApp;
    if (tgWebApp?.openTelegramLink) tgWebApp.openTelegramLink(supportLink);
    else window.open(supportLink, '_blank', 'noopener,noreferrer');
  };

  const openPaymentProof = () => {
    if (!proofOfPaymentLink) {
      showNotification('Payment proof link is not configured', 'error');
      return;
    }
    const tgWebApp = (window as any).Telegram?.WebApp;
    if (/^https?:\/\/t\.me\//i.test(proofOfPaymentLink) && tgWebApp?.openTelegramLink) {
      tgWebApp.openTelegramLink(proofOfPaymentLink);
    } else if (tgWebApp?.openLink) {
      tgWebApp.openLink(proofOfPaymentLink);
    } else {
      window.open(proofOfPaymentLink, '_blank', 'noopener,noreferrer');
    }
  };

  const menuActions = [
    { label: t('change_language'), icon: <Globe className="w-5 h-5 text-sky-400" />, action: () => setMenuView('language') },
    { label: t('proof_of_payment'), icon: <FileCheck2 className="w-5 h-5 text-purple-400" />, action: openPaymentProof },
    { label: t('transactions'), icon: <Receipt className="w-5 h-5 text-yellow-400" />, action: () => setMenuView('transactions') },
    { label: t('project_statistics'), icon: <RiBarChartFill className="w-5 h-5 text-blue-400" />, action: () => setMenuView('stats') },
    { label: t('faqs'), icon: <BsQuestionCircleFill className="w-5 h-5 text-sky-400" />, action: () => setMenuView('faq') },
    { label: t('support'), icon: <MdOutlineSupportAgent className="w-5 h-5 text-pink-400" />, action: openSupport },
    { label: t('legal_info_short'), icon: <Shield className="w-5 h-5 text-purple-400" />, action: () => setMenuView('legal') },
  ];

  const walletActions = [
    { label: 'Top up', icon: <Plus size={25} strokeWidth={2.2} />, onClick: () => setTopUpOpen(true), background: 'linear-gradient(150deg, rgba(57,67,126,0.44), rgba(30,30,38,0.96))', border: 'rgba(111,125,231,0.42)', iconBackground: 'rgba(82,103,210,0.34)', iconColor: '#a8b7ff' },
    { label: 'Withdraw', icon: <ArrowUp size={25} strokeWidth={2.2} />, onClick: () => setWithdrawOpen(true), background: 'linear-gradient(150deg, rgba(25,91,72,0.46), rgba(30,30,38,0.96))', border: 'rgba(70,190,145,0.40)', iconBackground: 'rgba(48,171,126,0.30)', iconColor: '#78e0b3' },
    { label: 'Gifts', icon: <Gift size={25} strokeWidth={2.1} />, onClick: () => setGiftsOpen(true), background: 'linear-gradient(150deg, rgba(103,48,77,0.42), rgba(30,30,38,0.96))', border: 'rgba(198,103,151,0.38)', iconBackground: 'rgba(195,93,145,0.27)', iconColor: '#f3a3c4' },
  ];

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-3 bg-[#0f0f0f] pb-[108px]">
        <section
          aria-label="Wallet balance"
          className="rounded-[26px] mb-4"
          style={{ background: ACCOUNT_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.11)', boxShadow: '0 10px 26px rgba(0,0,0,0.28)', padding: '18px 16px 14px' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="m-0 mb-2 text-[14px] font-semibold text-white/65">Gold balance</p>
              <div className="flex items-center gap-2 min-w-0">
                <img src="/assets/gold-icon.png" alt="Gold" className="w-9 h-9 shrink-0 rounded-full object-contain" />
                <span className="min-w-0 truncate text-white font-black leading-none tracking-[-0.05em] tabular-nums" style={{ fontSize: 'clamp(30px, 8vw, 40px)' }}>
                  {goldBalance.toLocaleString()}
                </span>
              </div>
              <p className="m-0 mt-2 text-[14px] font-bold text-white/75 tabular-nums">≈ {tonEquivalent.toFixed(4)} TON</p>
            </div>
            <button
              type="button"
              onClick={() => setExchangeOpen(true)}
              aria-label="Exchange Gold"
              className="flex h-[54px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#f7f7fb] px-4 text-[15px] font-extrabold text-[#191a20] transition-transform active:scale-[0.97]"
            >
              <ArrowDownUp size={19} strokeWidth={2.4} aria-hidden="true" />
              <span>Exchange</span>
            </button>
          </div>

          <div className="my-4 h-px bg-white/10" />
          <div className="grid grid-cols-3">
            <div className="min-w-0 border-r border-white/10 pr-2">
              <div className="flex min-h-7 items-center gap-2">
                <TonIcon size={24} />
                <span className="truncate text-[15px] font-extrabold text-white tabular-nums">{fixed4(tonBalance)}</span>
              </div>
              <p className="m-0 mt-1 pl-8 text-[12px] font-medium text-white/50">TON</p>
            </div>
            <div className="min-w-0 border-r border-white/10 px-2">
              <div className="flex min-h-7 items-center gap-2">
                <img src="/usdt.png" alt="USDT" className="h-6 w-6 shrink-0 object-contain" />
                <span className="truncate text-[15px] font-extrabold text-white tabular-nums">{fixed4(usdtBalance)}</span>
              </div>
              <p className="m-0 mt-1 pl-8 text-[12px] font-medium text-white/50">USDT</p>
            </div>
            <div className="min-w-0 pl-2">
              <div className="flex min-h-7 items-center gap-2">
                <Star size={25} fill="#f4bd36" stroke="#f4bd36" className="shrink-0" />
                <span className="truncate text-[15px] font-extrabold text-white tabular-nums">{starsBalance.toLocaleString()}</span>
              </div>
              <p className="m-0 mt-1 pl-8 text-[12px] font-medium text-white/50">STARS</p>
            </div>
          </div>
        </section>

        <section aria-label="Wallet actions" className="mb-7 grid grid-cols-3 gap-2.5">
          {walletActions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className="flex min-w-0 flex-col items-center justify-center gap-3 rounded-[26px] px-2 py-4 text-white transition-transform active:scale-[0.97]"
              style={{ height: 132, background: action.background, border: `1px solid ${action.border}`, boxShadow: '0 8px 20px rgba(0,0,0,0.20)' }}
            >
              <span className="grid h-[54px] w-[54px] place-items-center rounded-[19px]" style={{ background: action.iconBackground, color: action.iconColor }}>{action.icon}</span>
              <span className="truncate text-[15px] font-extrabold">{action.label}</span>
            </button>
          ))}
        </section>

        <section aria-label="History" className="mb-7">
          <div className="mb-3 flex items-center justify-between px-1">
            <h2 className="m-0 text-[23px] font-black tracking-tight text-white">History</h2>
            <button type="button" onClick={() => setMenuView('transactions')} className="flex items-center gap-1 text-[12px] font-bold text-white/55 transition-colors hover:text-white">
              View all <ChevronRight size={16} />
            </button>
          </div>
          <div className="overflow-hidden rounded-[22px]" style={{ background: ACCOUNT_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.09)' }}>
            {historyLoading ? (
              <div className="flex items-center justify-center gap-2 px-4 py-6 text-[12px] font-semibold text-white/45"><Loader2 size={15} className="animate-spin" /> Loading history</div>
            ) : withdrawals.length === 0 ? (
              <div className="px-4 py-6 text-center text-[13px] font-medium text-white/45">No transactions yet</div>
            ) : withdrawals.slice(0, 3).map((item: any, index: number) => {
              const details = item.details || {};
              const method = String(item.payoutCurrency || item.method || '').toUpperCase();
              const currency = method === 'TON' ? 'TON' : method === 'USDT' ? 'USDT' : ['STAR', 'STARS'].includes(method) ? 'Stars' : 'Gold';
              const amount = currency === 'Gold'
                ? valueOf(item.goldAmount, details.goldAmount, details.grmAmount, item.amount)
                : valueOf(item.cryptoAmount, details.cryptoAmount, details[`${currency.toLowerCase()}Amount`], item.amount);
              const amountLabel = currency === 'Gold' ? amount.toLocaleString() : amount.toLocaleString(undefined, { maximumFractionDigits: 6 });
              const status = String(item.status || 'pending');
              const normalizedStatus = status.toLowerCase();
              const statusColor = ['approved', 'completed', 'paid'].includes(normalizedStatus) ? '#50d89a' : normalizedStatus === 'rejected' ? '#f47b83' : '#f2c15c';
              const date = item.createdAt ? new Date(item.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
              return (
                <div key={item.id ?? `${date}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3.5" style={{ borderBottom: index < Math.min(withdrawals.length, 3) - 1 ? '1px solid rgba(255,255,255,0.07)' : 'none' }}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-white/[0.06]"><ArrowUp size={18} className="text-white/75" /></span>
                    <div className="min-w-0">
                      <p className="m-0 truncate text-[13px] font-bold text-white">{currency} withdrawal</p>
                      <p className="m-0 mt-1 text-[11px] font-medium text-white/40">{date}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="m-0 text-[13px] font-extrabold text-white tabular-nums">−{amountLabel} {currency}</p>
                    <span className="mt-1 inline-flex rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide" style={{ background: `${statusColor}1A`, color: statusColor }}>{status}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section aria-label="Account and settings" className="space-y-3">
          <h2 className="m-0 px-1 text-[18px] font-black tracking-tight text-white">Account &amp; settings</h2>
          <div className="flex items-center gap-3 rounded-2xl p-3.5" style={{ background: ACCOUNT_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.08)' }}>
            <button
              type="button"
              onClick={() => { if (isAdmin) setLocation('/admin'); }}
              disabled={!isAdmin}
              aria-label={isAdmin ? 'Open admin panel' : 'Profile'}
              className={`grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white/5 ${isAdmin ? 'cursor-pointer active:scale-95 transition-transform' : 'cursor-default'}`}
            >
              {profilePhoto ? <img src={profilePhoto} alt="Profile" className="h-full w-full object-cover" /> : <User className="h-5 w-5 text-white/45" />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-[14px] font-extrabold text-white">{displayName}</p>
              {username && <p className="m-0 mt-0.5 truncate text-[11px] font-medium text-white/45">@{username}</p>}
              {telegramId && <p className="m-0 mt-1 truncate font-mono text-[9px] text-white/30">ID: {telegramId}</p>}
            </div>
          </div>
          <div className="space-y-2">
            {menuActions.map(({ label, icon, action }) => (
              <button key={label} type="button" onClick={action} className="flex w-full items-center justify-between rounded-2xl p-3.5 transition-all hover:brightness-110 active:scale-[0.99]" style={{ background: ACCOUNT_CARD_BACKGROUND, border: '1px solid rgba(255,255,255,0.07)' }}>
                <span className="flex items-center gap-3">{icon}<span className="text-[13px] font-bold text-white">{label}</span></span>
                <ChevronRight size={16} className="text-white/35" />
              </button>
            ))}
          </div>
        </section>
      </main>

      <DepositPopup open={topUpOpen} onClose={() => setTopUpOpen(false)} />
      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={goldBalance} />
      <WalletDialog open={giftsOpen} onOpenChange={setGiftsOpen} initialPaymentType="stars" />
      <GoldExchangePopup open={exchangeOpen} onClose={() => setExchangeOpen(false)} />
      {menuView && <MenuPopup key={menuView} onClose={() => setMenuView(null)} initialView={menuView} fullScreen />}
    </Layout>
  );
}
