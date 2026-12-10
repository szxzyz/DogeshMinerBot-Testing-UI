import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Check, Clock3, ExternalLink, Link2, LoaderCircle } from 'lucide-react';
import { DAILY_SITE_VISIT_LINKS, DAILY_SITE_VISIT_MIN_SECONDS, DAILY_SITE_VISIT_REWARD_USD } from '@shared/constants';
import { apiRequest } from '@/lib/queryClient';
import { showNotification } from '@/components/AppNotification';

interface VisitStatus {
  dayKey: string;
  completedIds: string[];
  total: number;
  rewardPerVisit: string;
}
interface ActiveVisit {
  id: string;
  startedAt: number;
  leftApp: boolean;
  departurePromise?: Promise<boolean>;
}

export default function DailySiteVisits() {
  const queryClient = useQueryClient();
  const activeVisitRef = useRef<ActiveVisit | null>(null);
  const [activeVisitId, setActiveVisitId] = useState<string | null>(null);
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const { data } = useQuery<VisitStatus>({
    queryKey: ['/api/daily-site-visits/status'],
    queryFn: async () => (await apiRequest('GET', '/api/daily-site-visits/status')).json(),
    refetchInterval: 30000,
    retry: false,
  });
  const completedIds = new Set(data?.completedIds || []);
  const completedCount = completedIds.size;

  const finishVisit = useCallback(async () => {
    const active = activeVisitRef.current;
    if (!active) return;
    if (!active.leftApp) {
      activeVisitRef.current = { ...active, leftApp: true };
      return;
    }
    activeVisitRef.current = null;
    setActiveVisitId(null);
    try {
      if (active.departurePromise && !(await active.departurePromise)) throw new Error('Could not verify app departure. Please retry the link.');
      const result = await apiRequest('POST', `/api/daily-site-visits/${encodeURIComponent(active.id)}/complete`);
      const payload = await result.json();
      queryClient.invalidateQueries({ queryKey: ['/api/daily-site-visits/status'] });
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      queryClient.invalidateQueries({ queryKey: ['/api/leaderboard/ad-watch-weekly'] });
      showNotification(`Visit completed. $${Number(payload.reward).toFixed(4)} added to your balance.`, 'success', Number(payload.reward));
    } catch (error: any) {
      if (error?.secondsRemaining) {
        showNotification(`You returned too early. Stay on the link for at least ${DAILY_SITE_VISIT_MIN_SECONDS} seconds, then retry.`, 'error');
      } else if (error?.message?.includes('Leave the app')) {
        showNotification('Open the link first, then return after at least 10 seconds.', 'error');
      } else if (error?.alreadyCompleted) {
        queryClient.invalidateQueries({ queryKey: ['/api/daily-site-visits/status'] });
        showNotification('This daily link is already completed.', 'info');
      } else {
        showNotification(error?.message || 'Visit could not be verified. Please try again.', 'error');
      }
      queryClient.invalidateQueries({ queryKey: ['/api/daily-site-visits/status'] });
    }
  }, [queryClient]);

  useEffect(() => {
    const markAway = () => {
      const active = activeVisitRef.current;
      if (active) activeVisitRef.current = { ...active, leftApp: true };
    };
    const onReturn = () => {
      const active = activeVisitRef.current;
      if (!active) return;
      if (document.visibilityState === 'visible' && document.hasFocus()) void finishVisit();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') markAway();
      else onReturn();
    };
    const onBlur = () => markAway();
    const onFocus = () => onReturn();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [finishVisit]);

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
    if (busyVisitId || activeVisitId || completedIds.has(id)) return;
    setBusyVisitId(id);
    // Reserve the new tab during the user gesture so browsers don't block it
    // after the authenticated start request returns.
    const popup = window.open('about:blank', '_blank');
    try {
      const response = await apiRequest('POST', `/api/daily-site-visits/${encodeURIComponent(id)}/start`);
      const start = await response.json();
      activeVisitRef.current = { id, startedAt: Date.now(), leftApp: true };
      setActiveVisitId(id);
      const telegram = window.Telegram?.WebApp;
      if (popup && !telegram?.openLink) popup.location.href = url;
      else {
        popup?.close();
        if (telegram?.openLink) telegram.openLink(url);
        else window.open(url, '_blank', 'noopener,noreferrer');
      }
      // Send the departure event right after opening the target. If the user
      // returns before this request finishes, finishVisit waits for its server
      // acknowledgement before asking the server to credit the visit.
      const active = activeVisitRef.current;
      if (active?.id === id) {
        active.departurePromise = apiRequest('POST', `/api/daily-site-visits/${encodeURIComponent(id)}/leave`)
          .then(async (departureResponse) => {
            const departure = await departureResponse.json();
            const leftAt = new Date(departure.leftAppAt).getTime();
            const current = activeVisitRef.current;
            if (current?.id === id && Number.isFinite(leftAt)) {
              activeVisitRef.current = { ...current, startedAt: leftAt };
            }
            return true;
          })
          .catch((error) => {
            showNotification(error?.message || 'Could not verify app departure. Please retry the link.', 'error');
            return false;
          });
      }
      // Keep the server response timestamp authoritative for UI timing too.
      const serverStartedAt = new Date(start.startedAt).getTime();
      if (Number.isFinite(serverStartedAt)) {
        const active = activeVisitRef.current;
        if (active?.id === id) activeVisitRef.current = { ...active, startedAt: serverStartedAt };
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

  return (
    <section className="angular-page-card daily-site-visits" aria-label="Daily site visits" style={{ marginBottom: 18, padding: 14, border: 0, borderRadius: 18, background: '#15131F', boxShadow: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
          <span style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', flexShrink: 0, borderRadius: 12, color: '#fff', background: 'linear-gradient(135deg, #4936D5, #5B48E8)' }}><Link2 size={19} /></span>
          <div><h2 style={{ margin: 0, color: '#fff', fontSize: 15, lineHeight: 1.2, fontWeight: 900 }}>Daily site visits</h2><p style={{ margin: '3px 0 0', color: 'rgba(255,255,255,.48)', fontSize: 10 }}>Stay at each page for 10 seconds to earn</p></div>
        </div>
        <strong style={{ flexShrink: 0, color: '#FFC928', fontSize: 13 }}>{completedCount}/{DAILY_SITE_VISIT_LINKS.length}</strong>
      </div>
      <p style={{ margin: '0 0 10px 45px', color: '#20D987', fontSize: 11, fontWeight: 800 }}>${DAILY_SITE_VISIT_REWARD_USD} per completed visit</p>
      <div style={{ display: 'grid', gap: 7 }}>
        {DAILY_SITE_VISIT_LINKS.map((link, index) => {
          const completed = completedIds.has(link.id);
          const active = activeVisitId === link.id;
          const busy = busyVisitId === link.id;
          const disabled = completed || !!activeVisitId || !!busyVisitId;
          return <div key={link.id} style={{ minHeight: 42, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '5px 8px 5px 11px', borderRadius: 12, background: 'rgba(255,255,255,.045)' }}>
            <span style={{ color: 'rgba(255,255,255,.78)', fontSize: 12, fontWeight: 750 }}>Visit {index + 1}</span>
            <button type="button" onClick={() => void startVisit(link.id, link.url)} disabled={disabled} style={{ minWidth: 108, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '0 10px', border: 0, borderRadius: 999, background: completed ? 'rgba(32,217,135,.15)' : active ? 'rgba(255,201,40,.14)' : disabled ? 'rgba(255,255,255,.08)' : 'linear-gradient(90deg, #4936D5, #5B48E8)', color: completed ? '#20D987' : active ? '#FFC928' : disabled ? 'rgba(255,255,255,.38)' : '#fff', fontSize: 11, fontWeight: 850, cursor: disabled ? 'default' : 'pointer' }}>
              {completed ? <><Check size={14} /> Completed</> : busy ? <><LoaderCircle size={14} /> Opening</> : active ? <><Clock3 size={14} /> {countdown ? `${countdown}s left` : 'Return to app'}</> : <><ExternalLink size={13} /> Visit <ArrowUpRight size={13} /></>}
            </button>
          </div>;
        })}
      </div>
      <p style={{ margin: '10px 0 0', color: 'rgba(255,255,255,.42)', fontSize: 10, lineHeight: 1.35 }}>Reward is credited only after you return to the app and the server confirms at least {DAILY_SITE_VISIT_MIN_SECONDS} seconds elapsed. Each link pays once per day.</p>
    </section>
  );
}
