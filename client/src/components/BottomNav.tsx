import { useRef } from 'react';
import { useLocation } from 'wouter';
import { Gamepad2, House, ListChecks, UsersRound, WalletCards } from 'lucide-react';

const TABS = [
  { id: 'home', label: 'Home', path: '/', Icon: House },
  { id: 'earn', label: 'Earn', path: '/mission', Icon: ListChecks },
  { id: 'games', label: 'Games', path: '/game', Icon: Gamepad2 },
  { id: 'friends', label: 'Friends', path: '/affiliates', Icon: UsersRound },
  { id: 'wallet', label: 'Wallet', path: '/wallet', Icon: WalletCards },
] as const;

export default function BottomNav({ hidden = false }: { hidden?: boolean }) {
  const [location, setLocation] = useLocation();
  const lastHomeTapAt = useRef(0);
  const currentPath = location.split('?')[0];

  const handleTabClick = (tab: typeof TABS[number]) => {
    if (tab.id === 'home') {
      const now = Date.now();
      if (now - lastHomeTapAt.current <= 400) {
        lastHomeTapAt.current = 0;
        setLocation('/admin');
        return;
      }
      lastHomeTapAt.current = now;
    } else lastHomeTapAt.current = 0;
    setLocation(tab.path);
  };

  return <nav className="ad2cash-bottom-nav" aria-label="Main navigation" style={{ transform: `translate(-50%, ${hidden ? 'calc(100% + 18px)' : '0'})`, opacity: hidden ? 0 : 1, pointerEvents: hidden ? 'none' : 'auto' }}>
    {TABS.map(({ id, label, path, Icon }) => {
      const active = currentPath === path;
      return <button key={id} type="button" onClick={() => handleTabClick(TABS.find((tab) => tab.id === id)!)} aria-label={label} aria-current={active ? 'page' : undefined} className={`ad2cash-nav-item${active ? ' is-active' : ''}`}>
        <Icon size={19} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" /><span>{label}</span>
      </button>;
    })}
  </nav>;
}
