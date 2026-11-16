import { useState } from 'react';
import { useLocation } from 'wouter';
import { ArrowUpFromLine, CircleHelp, Gift, Headset, Plus, Receipt, Shield } from 'lucide-react';
import Layout from '@/components/Layout';
import MenuPopup from '@/components/GameMenuPopup';
import BalanceSection from '@/components/BalanceSection';
import DepositPopup from '@/components/DepositPopup';
import CwalletSetupDialog from '@/components/CwalletSetupDialog';
import UsdWithdrawSheet from '@/components/UsdWithdrawSheet';
import { showNotification } from '@/components/AppNotification';
import { useSupportLink } from '@/hooks/useSupportLink';
import { useLanguage } from '@/hooks/useLanguage';

type AccountMenuView = 'transactions' | 'faq' | 'legal';

const actionTileBase: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  height: 100,
  padding: '8px 6px',
  borderRadius: 21,
  color: '#f8fafc',
  cursor: 'pointer',
  boxSizing: 'border-box',
};

export default function Account() {
  const [menuView, setMenuView] = useState<AccountMenuView | null>(null);
  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [walletSetupOpen, setWalletSetupOpen] = useState(false);
  const supportLink = useSupportLink();
  const { t } = useLanguage();
  const [, setLocation] = useLocation();

  const openSupport = () => {
    if (!supportLink) {
      showNotification('Support link is not configured', 'error');
      return;
    }
    const telegram = (window as any).Telegram?.WebApp;
    if (telegram?.openTelegramLink) telegram.openTelegramLink(supportLink);
    else window.open(supportLink, '_blank', 'noopener,noreferrer');
  };

  const menuItems = [
    { label: t('transactions'), icon: <Receipt className="w-5 h-5 text-yellow-400" />, action: () => setMenuView('transactions') },
    { label: t('faqs'), icon: <CircleHelp className="w-5 h-5 text-sky-400" />, action: () => setMenuView('faq') },
    { label: t('support'), icon: <Headset className="w-5 h-5 text-pink-400" />, action: openSupport },
    { label: t('legal_info_short'), icon: <Shield className="w-5 h-5 text-purple-400" />, action: () => setMenuView('legal') },
  ];

  const openWalletSetup = () => {
    setWithdrawOpen(false);
    setWalletSetupOpen(true);
  };

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-3 bg-black min-h-full pb-[88px]">
        <div style={{ marginBottom: 12 }}>
          <BalanceSection />
        </div>

        <section aria-label="Account actions" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 18 }}>
          <button type="button" onClick={() => setDepositOpen(true)} style={{ ...actionTileBase, border: '1px solid rgba(89,132,255,0.32)', background: 'linear-gradient(145deg, rgba(62,85,173,0.3), rgba(28,31,53,0.78))' }}>
            <span style={{ display: 'grid', placeItems: 'center', width: 46, height: 46, borderRadius: 15, background: 'rgba(88,117,230,0.38)', color: '#b9c8ff' }}><Plus size={25} strokeWidth={2} /></span>
            <span style={{ fontSize: 14, fontWeight: 850, lineHeight: 1 }}>Top up</span>
          </button>
          <button type="button" onClick={() => setWithdrawOpen(true)} style={{ ...actionTileBase, border: '1px solid rgba(63,193,143,0.33)', background: 'linear-gradient(145deg, rgba(28,111,82,0.31), rgba(22,44,42,0.8))' }}>
            <span style={{ display: 'grid', placeItems: 'center', width: 46, height: 46, borderRadius: 15, background: 'rgba(42,171,121,0.35)', color: '#83e0b7' }}><ArrowUpFromLine size={24} strokeWidth={2} /></span>
            <span style={{ fontSize: 14, fontWeight: 850, lineHeight: 1 }}>Withdraw</span>
          </button>
          <button type="button" onClick={() => setLocation('/mission')} style={{ ...actionTileBase, border: '1px solid rgba(224,104,164,0.32)', background: 'linear-gradient(145deg, rgba(125,54,95,0.32), rgba(48,30,47,0.8))' }}>
            <span style={{ display: 'grid', placeItems: 'center', width: 46, height: 46, borderRadius: 15, background: 'rgba(197,92,145,0.3)', color: '#f0b0d0' }}><Gift size={23} strokeWidth={2} /></span>
            <span style={{ fontSize: 14, fontWeight: 850, lineHeight: 1 }}>Earn</span>
          </button>
        </section>

        <section aria-label="Account options" style={{ display: 'grid', gap: 8 }}>
          {menuItems.map(({ label, icon, action }) => (
            <button
              key={label}
              type="button"
              onClick={action}
              className="w-full flex items-center justify-between rounded-2xl px-4 py-3 hover:brightness-110 transition-all active:scale-[0.99]"
              style={{ minHeight: 48, background: 'var(--giveaway-card-surface)', boxShadow: '0 5px 16px rgba(0,0,0,0.2)' }}
            >
              <span className="flex items-center gap-3">{icon}<span className="text-white font-bold text-sm">{label}</span></span>
              <span aria-hidden="true" className="text-white/30">›</span>
            </button>
          ))}
        </section>
      </main>

      <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />
      <UsdWithdrawSheet open={withdrawOpen} onClose={() => setWithdrawOpen(false)} onSetWallet={openWalletSetup} />
      <CwalletSetupDialog open={walletSetupOpen} onOpenChange={setWalletSetupOpen} initialWalletType="USDT" />
      {menuView && <MenuPopup key={menuView} onClose={() => setMenuView(null)} initialView={menuView} fullScreen />}
    </Layout>
  );
}
