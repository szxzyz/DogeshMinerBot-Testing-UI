import { useState } from 'react';
import { CircleHelp, Headset, Shield } from 'lucide-react';
import Layout from '@/components/Layout';
import MenuPopup from '@/components/GameMenuPopup';
import { showNotification } from '@/components/AppNotification';
import { useSupportLink } from '@/hooks/useSupportLink';
import { useLanguage } from '@/hooks/useLanguage';

type AccountMenuView = 'faq' | 'legal';

export default function Account() {
  const [menuView, setMenuView] = useState<AccountMenuView | null>(null);
  const supportLink = useSupportLink();
  const { t } = useLanguage();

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
    { label: t('faqs'), icon: <CircleHelp className="w-5 h-5 text-sky-400" />, action: () => setMenuView('faq') },
    { label: t('support'), icon: <Headset className="w-5 h-5 text-pink-400" />, action: openSupport },
    { label: t('legal_info_short'), icon: <Shield className="w-5 h-5 text-purple-400" />, action: () => setMenuView('legal') },
  ];

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-3 bg-black min-h-full pb-[88px]">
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

      {menuView && <MenuPopup key={menuView} onClose={() => setMenuView(null)} initialView={menuView} fullScreen />}
    </Layout>
  );
}
