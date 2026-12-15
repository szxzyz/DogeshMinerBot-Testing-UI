import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { forwardRef, useImperativeHandle } from "react";
import { Bell } from "lucide-react";

interface HeaderProps {
  onInviteOpen?: () => void;
  onWithdrawOpen?: () => void;
  onSettingsOpen?: () => void;
  onTransactionsOpen?: () => void;
  onPromoOpen?: () => void;
  onShareOpen?: () => void;
}

function statusColor(status: string) {
  if (status === 'approved' || status === 'completed' || status === 'paid') return '#20D987';
  if (status === 'rejected') return '#f87171';
  return '#E9B64D';
}

const Header = forwardRef<HTMLDivElement, HeaderProps>(
  (_props, ref) => {
    const [overlayTop, setOverlayTop] = useState(0);
    const [notificationOpen, setNotificationOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const innerRef = useRef<HTMLDivElement>(null);

    useImperativeHandle(ref, () => innerRef.current!);

  // Read the shared auth snapshot without starting a second mount-time
  // request. useAuth owns refresh/authentication for this query.
  const { data: user } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
    staleTime: 30000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previousData: any) => previousData,
  });
  const { data: withdrawalsData } = useQuery<any>({ queryKey: ['/api/withdrawals'], staleTime: 30000 });
    const withdrawals = withdrawalsData?.withdrawals ?? [];
  useEffect(() => {
    if (withdrawals.length === 0) return;
    try {
      const seen = new Set<string>(JSON.parse(localStorage.getItem('paidadz_seen_transactions') || '[]'));
      setUnreadCount(withdrawals.filter((item: any) => !seen.has(String(item.id))).length);
    } catch {
      setUnreadCount(withdrawals.length);
    }
  }, [withdrawalsData]);

    const gramBalance = user?.gramBalance === undefined || user?.gramBalance === null
      ? null
      : parseFloat(String(user.gramBalance));

    useEffect(() => {
      const tg = (window as any).Telegram?.WebApp;
      if (!tg) return;

      const measure = () => {
        const st: number = tg.safeAreaInset?.top ?? 0;
        setOverlayTop(st);
        document.documentElement.style.setProperty('--tg-overlay-top', `${st}px`);
      };

      measure();
      tg.onEvent?.('safeAreaChanged', measure);
      tg.onEvent?.('viewportChanged', measure);

      const interval = setInterval(measure, 150);
      const stop = setTimeout(() => clearInterval(interval), 3000);
      return () => { clearInterval(interval); clearTimeout(stop); };
    }, []);

    useEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      const update = () => {
        const h = el.getBoundingClientRect().height;
        document.documentElement.style.setProperty('--header-height', `${Math.ceil(h)}px`);
      };
      update();
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }, [overlayTop]);

    return (
      <div
        ref={innerRef}
        className="fixed top-0 left-0 right-0 z-[1200]"
        style={{
          background: "#0F1621",
          paddingTop: `${overlayTop + 6}px`,
          borderBottomLeftRadius: 28,
          borderBottomRightRadius: 28,
          boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
        }}
      >
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 16px 10px",
          gap: 10,
        }}>

          {/* GRAM balance */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="angular-header-control" style={{ flex: '1 1 0%', minWidth: 0, maxWidth: 140, height: 36, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: 8, padding: '6px 10px', background: 'rgba(255,255,255,0.04)', borderRadius: 11 }}>
              <span aria-hidden="true" style={{ color: '#20D987', fontSize: 20, fontWeight: 950 }}>$</span>
              <span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#fff', fontSize: 14, fontWeight: 900, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                {gramBalance === null || !Number.isFinite(gramBalance) ? '—' : `${gramBalance.toFixed(4)} GRAM`}
              </span>
            </div>
          </div>

          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button onClick={() => { setNotificationOpen(v => !v); const ids = withdrawals.map((item: any) => String(item.id)); localStorage.setItem('paidadz_seen_transactions', JSON.stringify(ids)); setUnreadCount(0); }} aria-label="Notifications" style={{ width: 36, height: 36, borderRadius: '50%', background: 'none', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: notificationOpen ? '#326B9C' : 'rgba(255,255,255,0.65)', cursor: 'pointer', position: 'relative' }}>
              <Bell size={21} strokeWidth={2} />
              {unreadCount > 0 && <span style={{ position: 'absolute', top: 0, right: -1, minWidth: 17, height: 17, padding: '0 4px', boxSizing: 'border-box', borderRadius: 9, background: '#ef4444', border: '1.5px solid #0F1621', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 900, lineHeight: 1 }}>{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </button>
            {notificationOpen && (
              <div onClick={() => setNotificationOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'flex-end' }}>
                <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.75)', backdropFilter: 'blur(8px)' }} />
                <section onClick={event => event.stopPropagation()} style={{ position: 'relative', width: '100%', maxHeight: '90vh', overflowY: 'auto', background: '#0F1621', borderRadius: '20px 20px 0 0', padding: '0 16px max(32px, calc(env(safe-area-inset-bottom, 0px) + 16px))', boxSizing: 'border-box' }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, transparent, #326B9C, #25527C, #326B9C, transparent)' }} />
                  <div style={{ width: 32, height: 3, borderRadius: 2, background: 'rgba(255,255,255,.1)', margin: '12px auto 20px' }} />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20, color: '#fff', fontSize: 18, fontWeight: 800 }}>Transactions</div>
                  <div style={{ background: 'rgba(255,255,255,.07)', borderRadius: 14, overflow: 'hidden' }}>
                    {withdrawals.length === 0 ? <div style={{ padding: 26, textAlign: 'center', color: 'rgba(255,255,255,.3)', fontSize: 12 }}>No transactions yet</div> : withdrawals.slice(0, 5).map((item: any) => { const color = statusColor(String(item.status || '').toLowerCase()); const details = item.details || {}; const usd = Number(item.usdValue ?? details.usdValue ?? item.amount ?? 0); const date = new Date(item.createdAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); return <div key={item.id} style={{ padding: '13px 16px', borderBottom: '1px solid rgba(255,255,255,.05)' }}><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><span style={{ color: '#fff', fontSize: 13, fontWeight: 800 }}>${usd.toFixed(4)} GRAM</span><span style={{ fontSize: 9, fontWeight: 800, padding: '3px 9px', borderRadius: 50, background: `${color}18`, border: `1px solid ${color}40`, color, textTransform: 'uppercase', letterSpacing: '.04em' }}>{item.status || 'pending'}</span></div><div style={{ marginTop: 7, color: 'rgba(255,255,255,.35)', fontSize: 10 }}>{date}</div></div>; })}
                  </div>
                </section>
              </div>
            )}
          </div>

        </div>
      </div>
    );
  }
);
