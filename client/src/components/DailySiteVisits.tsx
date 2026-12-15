import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock3, Link2, LoaderCircle } from 'lucide-react';
import { DAILY_SITE_VISIT_LINKS, DAILY_SITE_VISIT_MIN_SECONDS, DAILY_SITE_VISIT_REWARD_USD } from '@shared/constants';
import { apiRequest } from '@/lib/queryClient';
import { showNotification } from '@/components/AppNotification';
import { formatUserReward } from '@/lib/rewardFormat';

interface VisitStatus {
  dayKey: string;
  completedIds: string[];
  readyIds: string[];
  total: number;
  rewardPerVisit: string;
}
interface ActiveVisit {
  id: string;
  startedAt: number;
  departurePromise?: Promise<boolean>;
  verifying?: boolean;
}

export default function DailySiteVisits({ grouped = false }: { grouped?: boolean } = {}) {
  const queryClient = useQueryClient();
  const activeVisitRef = useRef<ActiveVisit | null>(null);
  const verifyingReturnRef = useRef(false);
  const [activeVisitId, setActiveVisitId] = useState<string | null>(null);
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const { data } = useQuery<VisitStatus>({
    queryKey: ['/api/daily-site-visits/status'],
    queryFn: async () => (await apiRequest('GET', '/api/daily-site-visits/status')).json(),
    retry: false,
  });
  const completedIds = new Set(data?.completedIds || []);
  const readyIds = new Set(data?.readyIds || []);
  const completedCount = DAILY_SITE_VISIT_LINKS.filter(({ id }) => completedIds.has(id)).length;

  const verifyReturn = useCallback(async () => {
    const active = activeVisitRef.current;
    if (verifyingReturnRef.current || active?.verifying) return;
    const cachedStatus = queryClient.getQueryData<VisitStatus>(['/api/daily-site-visits/status']);
    if (active && cachedStatus?.readyIds?.includes(active.id)) return;
    verifyingReturnRef.current = true;
    if (active) activeVisitRef.current = { ...active, verifying: true };
    try {
      if (active?.departurePromise && !(await active.departurePromise)) {
        throw new Error('The visit timer could not be verified. Please open the link again.');
      }
      await apiRequest('POST', '/api/daily-site-visits/return');
      const response = await apiRequest('GET', '/api/daily-site-visits/status');
      const status = await response.json() as VisitStatus;
      queryClient.setQueryData(['/api/daily-site-visits/status'], status);
      if (!active) return;
      if (status.completedIds?.includes(active.id)) {
        activeVisitRef.current = null;
        setActiveVisitId(null);
        return;
      }
      if (status.readyIds?.includes(active.id)) {
        activeVisitRef.current = { ...active, verifying: false };
        showNotification('10 seconds verified. Tap Claim to collect your reward.', 'success');
        return;
      }
      activeVisitRef.current = null;
      setActiveVisitId(null);
      showNotification('You returned before 10 seconds. No reward was added; please try this link again.', 'error');
    } catch (error: any) {
      if (active) {
        activeVisitRef.current = { ...active, verifying: false };
        showNotification(error?.message || 'Could not verify the visit. Return to the app and try again.', 'error');
      }
    } finally {
      verifyingReturnRef.current = false;
    }
  }, [queryClient]);

  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) void verifyReturn();
    };
    const onTgActivated = () => void verifyReturn();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onReturn();
    };
    const tg = (window as any).Telegram?.WebApp;
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onReturn);
    window.addEventListener('pageshow', onReturn);
    if (tg?.onEvent) tg.onEvent('activated', onTgActivated);
    void verifyReturn();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onReturn);
      window.removeEventListener('pageshow', onReturn);
      tg?.offEvent?.('activated', onTgActivated);
    };
  }, [verifyReturn]);

  useEffect(() => {
    if (!activeVisitId) {
      setCountdown(0);
      return;
    }
    const timer = window.setInterval(() => {
      const active = activeVisitRef.current;
      if (!active) return;
      setCountdown(Math.max(0, DAILY_SITE_VISIT_MIN_SECONDS - Math.floor((Date.now() - active.startedAt) / 1000)));
    }, 250);
    return () => window.clearInterval(timer);
  }, [activeVisitId]);

  const startVisit = async (id: string, url: string) => {
    if (busyVisitId || activeVisitId || completedIds.has(id) || readyIds.has(id)) return;
    setBusyVisitId(id);
    const telegram = (window as any).Telegram?.WebApp;
    const canOpenTelegramLink = typeof telegram?.openLink === 'function';
    // Reserve a browser tab synchronously in the click gesture. Telegram's
    // openLink must also be called before any await or its gesture can expire.
    const popup = canOpenTelegramLink ? null : window.open('about:blank', '_blank');
    const active: ActiveVisit = { id, startedAt: Date.now() };
    activeVisitRef.current = active;
    setActiveVisitId(id);
    let openedByTelegram = false;

    try {
      const startRequest = apiRequest('POST', `/api/daily-site-visits/${encodeURIComponent(id)}/start`);
      active.departurePromise = startRequest
        .then(async () => {
          const departureResponse = await apiRequest('POST', `/api/daily-site-visits/${encodeURIComponent(id)}/leave`);
          const departure = await departureResponse.json();
          const leftAt = new Date(departure.leftAppAt).getTime();
          const current = activeVisitRef.current;
          if (current?.id === id && Number.isFinite(leftAt)) {
            activeVisitRef.current = { ...current, startedAt: leftAt };
          }
          return true;
        })
        .catch(() => false);

      if (canOpenTelegramLink) {
        try {
          telegram.openLink(url, { try_instant_view: false });
          openedByTelegram = true;
        } catch {
          // If Telegram cannot open the external URL, use same-tab navigation below.
        }
      }

      await startRequest;
      const departureVerified = await active.departurePromise;
      if (!departureVerified) throw new Error('The visit timer could not be started. Please try again.');

      if (!openedByTelegram) {
        if (popup && !popup.closed) popup.location.href = url;
        else window.location.assign(url);
      }
    } catch (error: any) {
      activeVisitRef.current = null;
      setActiveVisitId(null);
      popup?.close();
      if (error?.alreadyCompleted) queryClient.invalidateQueries({ queryKey: ['/api/daily-site-visits/status'] });
      showNotification(error?.message || 'Could not open this daily visit.', 'error');
    } finally {
      setBusyVisitId(null);
    }
  };

  const claimVisit = async (id: string) => {
    if (!readyIds.has(id) || busyVisitId) return;
    setBusyVisitId(id);
    try {
      const result = await apiRequest('POST', `/api/daily-site-visits/${encodeURIComponent(id)}/complete`);
      const payload = await result.json();
      activeVisitRef.current = activeVisitRef.current?.id === id ? null : activeVisitRef.current;
      if (activeVisitId === id) setActiveVisitId(null);
      queryClient.invalidateQueries({ queryKey: ['/api/daily-site-visits/status'] });
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      queryClient.invalidateQueries({ queryKey: ['/api/leaderboard/ad-watch-weekly'] });
      showNotification(`Visit completed. $${Number(payload.reward).toFixed(4)} added to your balance.`, 'success', Number(payload.reward));
    } catch (error: any) {
      if (error?.secondsRemaining) {
        showNotification(`Wait ${error.secondsRemaining} more seconds before claiming.`, 'error');
      } else if (error?.alreadyCompleted) {
        queryClient.invalidateQueries({ queryKey: ['/api/daily-site-visits/status'] });
        showNotification('This daily link is already completed.', 'info');
      } else {
        showNotification(error?.message || 'Could not claim this visit. Please try again.', 'error');
      }
      queryClient.invalidateQueries({ queryKey: ['/api/daily-site-visits/status'] });
    } finally {
      setBusyVisitId(null);
    }
  };

  if (grouped) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {DAILY_SITE_VISIT_LINKS.map((link, index) => {
          const completed = completedIds.has(link.id);
          const ready = readyIds.has(link.id);
          const active = activeVisitId === link.id;
          const busy = busyVisitId === link.id;
          const disabled = completed || (!ready && (!!activeVisitId || !!busyVisitId)) || (ready && !!busyVisitId);
          return (
            <article key={link.id} className="daily-quest-card" style={{ width: '100%', boxSizing: 'border-box', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.10)', borderRadius: 0, background: 'transparent' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="angular-cut-control" style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', flexShrink: 0, borderRadius: 15, background: 'linear-gradient(145deg, #25527C, #326B9C)', color: '#fff', boxShadow: '0 5px 12px rgba(37,99,235,0.24)' }}><Link2 size={23} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: '#fff', fontSize: 15, fontWeight: 850, lineHeight: 1.2 }}>Visit site {index + 1}</div>
                  <div className="card-reward-amount" style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#E9B64D', marginTop: 5 }}>${formatUserReward(data?.rewardPerVisit ?? DAILY_SITE_VISIT_REWARD_USD)}</div>
                </div>
                <button type="button" onClick={() => ready ? void claimVisit(link.id) : void startVisit(link.id, link.url)} disabled={disabled || busy} style={{ minWidth: 92, height: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '0 10px', border: 0, borderRadius: 20, background: completed ? 'rgba(32,217,135,.15)' : ready ? 'linear-gradient(90deg, #11996B, #20B87B)' : active ? 'rgba(255,201,40,.14)' : disabled ? 'rgba(255,255,255,.08)' : 'linear-gradient(90deg, #25527C, #326B9C)', color: completed ? '#20D987' : ready ? '#fff' : active ? '#E9B64D' : disabled ? 'rgba(255,255,255,.38)' : '#fff', fontSize: 12, fontWeight: 850, cursor: disabled || busy ? 'default' : 'pointer', flexShrink: 0, whiteSpace: 'nowrap' }}>
                  {completed ? <><Check size={14} /> Completed</> : busy ? <><LoaderCircle size={14} /> {ready ? 'Claiming' : 'Opening'}</> : ready ? <><Check size={14} /> Claim</> : active ? <><Clock3 size={14} /> {countdown ? `${countdown}s left` : 'Waiting for return'}</> : <><Link2 size={14} /> Visit</>}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <section className="angular-page-card daily-site-visits" aria-label="Daily site visits" style={{ marginBottom: 18, padding: 14, border: 0, borderRadius: 18, background: '#1E2A36', boxShadow: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
          <span style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', flexShrink: 0, borderRadius: 12, color: '#fff', background: 'linear-gradient(135deg, #25527C, #326B9C)' }}><Link2 size={19} /></span>
          <div><h2 style={{ margin: 0, color: '#fff', fontSize: 15, lineHeight: 1.2, fontWeight: 900 }}>Daily site visits</h2><p style={{ margin: '3px 0 0', color: 'rgba(255,255,255,.48)', fontSize: 10 }}>Stay at each page for 10 seconds to earn</p></div>
        </div>
        <strong style={{ flexShrink: 0, color: '#E9B64D', fontSize: 13 }}>{completedCount}/{DAILY_SITE_VISIT_LINKS.length}</strong>
      </div>
      <p style={{ margin: '0 0 10px 45px', color: '#20D987', fontSize: 11, fontWeight: 800 }}>${DAILY_SITE_VISIT_REWARD_USD} per completed visit</p>
      <div style={{ display: 'grid', gap: 7 }}>
        {DAILY_SITE_VISIT_LINKS.map((link, index) => {
          const completed = completedIds.has(link.id);
          const ready = readyIds.has(link.id);
          const active = activeVisitId === link.id;
          const busy = busyVisitId === link.id;
          const disabled = completed || (!ready && (!!activeVisitId || !!busyVisitId)) || (ready && !!busyVisitId);
          return <div key={link.id} style={{ minHeight: 42, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '5px 8px 5px 11px', borderRadius: 12, background: 'rgba(255,255,255,.045)' }}>
            <span style={{ color: 'rgba(255,255,255,.78)', fontSize: 12, fontWeight: 750 }}>Visit {index + 1}</span>
            <button type="button" onClick={() => ready ? void claimVisit(link.id) : void startVisit(link.id, link.url)} disabled={disabled || busy} style={{ minWidth: 112, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '0 10px', border: 0, borderRadius: 999, background: completed ? 'rgba(32,217,135,.15)' : ready ? 'linear-gradient(90deg, #11996B, #20B87B)' : active ? 'rgba(255,201,40,.14)' : disabled ? 'rgba(255,255,255,.08)' : 'linear-gradient(90deg, #25527C, #326B9C)', color: completed ? '#20D987' : ready ? '#fff' : active ? '#E9B64D' : disabled ? 'rgba(255,255,255,.38)' : '#fff', fontSize: 11, fontWeight: 850, cursor: disabled || busy ? 'default' : 'pointer' }}>
              {completed ? <><Check size={14} /> Completed</> : busy ? <><LoaderCircle size={14} /> {ready ? 'Claiming' : 'Opening'}</> : ready ? <><Check size={14} /> Claim $0.0002</> : active ? <><Clock3 size={14} /> {countdown ? `${countdown}s left` : 'Waiting for return'}</> : <><Link2 size={14} /> Visit</>}
            </button>
          </div>;
        })}
      </div>
      <p style={{ margin: '10px 0 0', color: 'rgba(255,255,255,.42)', fontSize: 10, lineHeight: 1.35 }}>The app checks the server timer when you return. Claim appears only after 10 seconds; early returns earn nothing.</p>
    </section>
  );
}
