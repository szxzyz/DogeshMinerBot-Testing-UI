import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, Check, CircleHelp, Eye, Globe2, Loader2, PlayCircle, ShieldCheck, TrendingUp } from 'lucide-react';

type CheckState = 'pending' | 'checking' | 'passed' | 'review' | 'unavailable';
type CheckItem = { id: string; title: string; detail: string; state: CheckState; icon: typeof PlayCircle };

const providerDefinitions = [
  { id: 'adsgram', title: 'AdsGram', enabled: 'adsgramEnabled', limit: 'adsgramAdLimit', watched: 'adsWatchedToday' },
  { id: 'monetag', title: 'Monetag', enabled: 'monetagEnabled', limit: 'monetagAdLimit', watched: 'monetagAdsWatchedToday' },
  { id: 'gigapub', title: 'GigaPub', enabled: 'gigapubEnabled', limit: 'gigapubAdLimit', watched: 'gigapubAdsWatchedToday' },
  { id: 'uslads', title: 'USL Ads', enabled: 'usladsEnabled', limit: 'usladsAdLimit', watched: 'usladsAdsWatchedToday' },
] as const;

function getResetPeriod(value: Date) {
  const minutes = value.getUTCHours() * 60 + value.getUTCMinutes();
  if (minutes >= 390 && minutes < 1110) return `${value.toISOString().slice(0, 10)}-pm`;
  if (minutes >= 1110) {
    const next = new Date(value);
    next.setUTCDate(next.getUTCDate() + 1);
    return `${next.toISOString().slice(0, 10)}-am`;
  }
  return `${value.toISOString().slice(0, 10)}-am`;
}

function StatusMark({ state }: { state: CheckState }) {
  if (state === 'checking') return <Loader2 size={16} className="av-spin" />;
  if (state === 'passed') return <Check size={18} strokeWidth={3} />;
  if (state === 'review') return <AlertTriangle size={16} />;
  return <CircleHelp size={16} />;
}

export default function AccountVerificationPopup({ open, onContinue }: { open: boolean; onContinue: () => void }) {
  const [completedStep, setCompletedStep] = useState(0);
  useEffect(() => {
    if (!open) setCompletedStep(0);
  }, [open]);

  const { data: user, isLoading: userLoading, isError: userError } = useQuery<any>({
    queryKey: ['/api/auth/user'], retry: false, staleTime: 15_000,
  });
  const { data: settings, isLoading: settingsLoading, isError: settingsError } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    queryFn: async () => {
      const response = await fetch('/api/app-settings', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load ad settings');
      return response.json();
    },
    retry: false, staleTime: 30_000, enabled: open,
  });
  const { data: network, isFetching: networkLoading, isError: networkError, isFetched: networkFetched } = useQuery<any>({
    queryKey: ['/api/check-country'],
    queryFn: async ({ signal }) => {
      const controller = new AbortController();
      const abortFromQuery = () => controller.abort();
      signal?.addEventListener('abort', abortFromQuery, { once: true });
      const timeout = window.setTimeout(() => controller.abort(), 8_000);
      try {
        const response = await fetch('/api/check-country', { credentials: 'include', signal: controller.signal });
        if (!response.ok) throw new Error('Network check failed');
        return response.json();
      } finally {
        window.clearTimeout(timeout);
        signal?.removeEventListener('abort', abortFromQuery);
      }
    },
    retry: false, staleTime: 30_000, enabled: open && completedStep >= 2,
  });

  const quota = useMemo(() => {
    if (!user || !settings) return null;
    const lastDate = user.lastAdDate ? new Date(user.lastAdDate) : null;
    const samePeriod = Boolean(lastDate && !Number.isNaN(lastDate.getTime()) && getResetPeriod(lastDate) === getResetPeriod(new Date()));
    const providers = providerDefinitions.map((provider) => {
      const enabled = settings[provider.enabled] !== false;
      const limit = Math.max(0, Number(settings[provider.limit]) || 0);
      const watched = samePeriod ? Math.max(0, Number(user[provider.watched]) || 0) : 0;
      return { ...provider, enabled, limit, remaining: enabled ? Math.max(0, limit - watched) : 0 };
    });
    const active = providers.filter((provider) => provider.enabled);
    return { providers, activeCount: active.length, remaining: active.reduce((sum, provider) => sum + provider.remaining, 0) };
  }, [settings, user]);

  const telegramUser = (window as any).Telegram?.WebApp?.initDataUnsafe?.user;
  const registeredAt = user?.registeredAt ? new Date(user.registeredAt) : null;
  const accountDays = registeredAt && !Number.isNaN(registeredAt.getTime())
    ? Math.max(0, Math.floor((Date.now() - registeredAt.getTime()) / 86_400_000)) : null;
  const userResolved = !userLoading && (Boolean(user) || userError);
  const settingsResolved = !settingsLoading && (Boolean(settings) || settingsError);
  const networkResolved = (networkFetched && !networkLoading) || networkError;
  const stepReady = [userResolved && settingsResolved, userResolved, networkResolved, userResolved && settingsResolved];
  useEffect(() => {
    if (!open || completedStep >= 4 || !stepReady[completedStep]) return;
    const timer = window.setTimeout(() => setCompletedStep((step) => Math.min(step + 1, 4)), 650);
    return () => window.clearTimeout(timer);
  }, [open, completedStep, userResolved, settingsResolved, networkResolved]);
  const scanDone = completedStep >= 4;

  const botFlag = telegramUser?.is_bot;
  const activityDetail = userError
    ? 'Could not check account activity'
    : user?.flagged
      ? 'Account flagged for review'
      : botFlag === true
        ? 'Bot profile detected; age unavailable'
        : `${accountDays ?? 0} app days · ${Number(user?.adsWatched) || 0} ads watched`;
  const activityState: CheckState = userLoading ? 'checking' : userError ? 'unavailable' : user?.flagged || botFlag === true || botFlag === undefined ? 'review' : 'passed';

  const duplicateFlag = Boolean(user?.secondaryAccountBlocked) || user?.isPrimaryAccount === false;
  const networkKnown = Boolean(network && network.country);
  const proxyDetected = Boolean(network?.isVPN || network?.isProxy || network?.isHosting);
  const networkDetail = userLoading || networkLoading
    ? 'Checking network and linked accounts…'
    : duplicateFlag
      ? 'Duplicate/secondary account indicator found'
      : networkError || !networkKnown
        ? 'Network check could not be completed'
        : proxyDetected
          ? `VPN / proxy signal detected${network.isHosting ? ' · hosting IP' : ''}`
          : 'Network and duplicate-account check complete';
  const networkState: CheckState = userLoading || networkLoading
    ? 'checking'
    : duplicateFlag || proxyDetected
      ? 'review'
      : networkError || !networkKnown || userError
        ? 'unavailable'
        : 'passed';

  const resultItems: CheckItem[] = [
    {
      id: 'availability', title: 'Ads availability', icon: PlayCircle,
      detail: settingsLoading || userLoading ? 'Checking…' : settingsError || userError ? 'Could not check' : `${quota?.activeCount ?? 0} providers available`,
      state: settingsLoading || userLoading ? 'checking' : settingsError || userError ? 'unavailable' : (quota?.activeCount ?? 0) > 0 ? 'passed' : 'review',
    },
    { id: 'activity', title: 'Account activity', icon: TrendingUp, detail: userLoading ? 'Checking…' : activityDetail, state: activityState },
    { id: 'network', title: 'ISP check', icon: Globe2, detail: networkDetail, state: networkState },
    {
      id: 'daily', title: 'Daily limit', icon: Eye,
      detail: settingsLoading || userLoading ? 'Checking…' : settingsError || userError ? 'Could not calculate' : `${quota?.remaining ?? 0} ads left this period`,
      state: settingsLoading || userLoading ? 'checking' : settingsError || userError ? 'unavailable' : (quota?.remaining ?? 0) > 0 ? 'passed' : 'review',
    },
  ];
  const items = resultItems.map((item, index) => {
    if (index < completedStep) return item;
    if (index === completedStep) return { ...item, state: 'checking' as const };
    return { ...item, state: 'pending' as const };
  });

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="av-overlay" role="presentation">
      <section className="av-sheet" role="dialog" aria-modal="true" aria-labelledby="av-title">
        <div className="av-hero">
          <div className={`av-emblem ${scanDone ? 'av-emblem-done' : 'av-emblem-scanning'}`}>
            <span className="av-orbit av-orbit-one" />
            <span className="av-orbit av-orbit-two" />
            <span className="av-emblem-core">{scanDone ? <Check size={45} strokeWidth={2.6} /> : <ShieldCheck size={38} strokeWidth={1.8} />}</span>
          </div>
          <h2 id="av-title">{scanDone ? 'All set' : 'Account verification'}</h2>
          <p>{scanDone ? 'Your account is fine, you can watch' : 'It will take no more than 30 seconds'}</p>
          <div className="av-count">{scanDone ? '4 of 4' : `${completedStep} of 4`}</div>
        </div>

        <div className="av-grid">
          {items.map((item) => {
            const Icon = item.icon;
            const tone = item.state === 'passed' ? 'passed' : item.state === 'review' ? 'review' : item.state === 'unavailable' ? 'unavailable' : item.state === 'checking' ? 'checking' : 'pending';
            return (
              <div className={`av-card av-card-${tone}`} key={item.id}>
                <div className="av-card-top">
                  <span className={`av-icon-box av-icon-${tone}`}><Icon size={22} strokeWidth={2.2} /></span>
                  <span className={`av-status av-status-${tone}`}><StatusMark state={item.state} /></span>
                </div>
                <div className="av-card-title">{item.title}</div>
                <div className="av-card-detail">{item.state === 'passed' ? 'Checked' : item.state === 'checking' ? 'Checking…' : item.state === 'pending' ? 'Waiting…' : item.state === 'review' ? item.detail : 'Could not verify'}</div>
                {(item.id === 'daily' || item.state !== 'passed' && item.state !== 'checking') && item.id !== 'daily' && <div className="av-card-extra">{item.detail}</div>}
              </div>
            );
          })}
        </div>

        <button className="av-button" type="button" onClick={onContinue} disabled={!scanDone}>
          {scanDone ? 'Go to section' : <><Loader2 size={19} className="av-spin" /> Scanning account…</>}
        </button>
        <div className="av-note">Telegram account creation date is not available to verify.</div>
      </section>
      <style>{`
        @keyframes av-rotate { to { transform: rotate(360deg); } }
        @keyframes av-pulse { 0%,100% { transform: scale(.94); opacity:.45 } 50% { transform:scale(1.06); opacity:.9 } }
        @keyframes av-scan { 0% { transform:rotate(0deg); } 100% { transform:rotate(360deg); } }
        .av-overlay { position:fixed; inset:0; z-index:2147483000; display:flex; align-items:flex-end; justify-content:center; background:rgba(0,0,0,.68); backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); }
        .av-sheet { box-sizing:border-box; width:100%; max-width:600px; max-height:calc(100dvh - 12px); overflow-y:auto; overscroll-behavior:contain; padding:8px 9px calc(10px + env(safe-area-inset-bottom, 0px)); background:#111D35; border:1px solid rgba(255,255,255,.09); border-bottom:0; clip-path:polygon(0 13px,13px 0,calc(100% - 13px) 0,100% 13px,100% calc(100% - 13px),calc(100% - 13px) 100%,13px 100%,0 calc(100% - 13px)); box-shadow:0 -8px 34px rgba(0,0,0,.45); color:#fff; }
        .av-hero { min-height:176px; box-sizing:border-box; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:12px 10px 11px; border-radius:24px; background:#030303; text-align:center; }
        .av-emblem { position:relative; width:72px; height:72px; margin:0 auto 10px; display:grid; place-items:center; border:1px solid rgba(255,255,255,.12); background:radial-gradient(circle,rgba(62,30,94,.33),rgba(3,3,3,.1) 67%); clip-path:polygon(22% 0,78% 0,100% 22%,100% 78%,78% 100%,22% 100%,0 78%,0 22%); }
        .av-orbit { position:absolute; inset:4px; border:1px solid rgba(142,91,202,.13); border-radius:50%; }
        .av-orbit-two { inset:-4px; border-color:rgba(255,255,255,.08); }
        .av-emblem-scanning .av-orbit-one { border-color:rgba(183,99,241,.26); border-top-color:#005BEA; border-right-color:#005BEA; animation:av-scan 1.2s linear infinite; }
        .av-emblem-scanning .av-orbit-two { border-top-color:rgba(215,68,185,.7); animation:av-rotate 2.4s linear infinite reverse; }
        .av-emblem-scanning .av-emblem-core { animation:av-pulse 1.5s ease-in-out infinite; }
        .av-emblem-core { position:relative; z-index:1; width:46px; height:46px; display:grid; place-items:center; color:#fff; background:linear-gradient(180deg,#00C6FB 0%,#005BEA 100%); clip-path:polygon(22% 0,78% 0,100% 22%,100% 78%,78% 100%,22% 100%,0 78%,0 22%); box-shadow:0 0 23px rgba(0,91,234,.28); }
        .av-emblem-done .av-emblem-core { width:46px; height:46px; background:#13a975; box-shadow:none; }
        .av-hero h2 { margin:0; font-size:21px; font-weight:850; line-height:1.2; letter-spacing:-.035em; }
        .av-hero p { margin:5px 0 0; color:#b5b3bd; font-size:13px; line-height:1.35; }
        .av-count { min-width:52px; margin-top:10px; padding:4px 10px; border-radius:18px; background:#111D35; color:#fff; font-size:12px; font-weight:800; line-height:1.35; }
        .av-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; margin-top:8px; }
        .av-card { position:relative; isolation:isolate; box-sizing:border-box; min-height:94px; padding:8px 10px 7px; background:transparent; }
        .av-card::before { content:''; position:absolute; z-index:-1; inset:0; border:1px solid rgba(255,255,255,.08); background:#252529; clip-path:polygon(0 9px,9px 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%); }
        .av-card-top { display:flex; align-items:center; justify-content:space-between; min-height:29px; margin-bottom:4px; }
        .av-icon-box { width:31px; height:31px; display:grid; place-items:center; border-radius:12px; background:#10172A; color:#00C6FB; }
        .av-icon-pending,.av-icon-checking { background:#1b1b1e; color:#888790; }
        .av-icon-review { color:#00C6FB; }
        .av-icon-unavailable { color:#92919a; }
        .av-status { min-width:23px; height:26px; display:grid; place-items:center; color:#00C6FB; }
        .av-status-review { color:#00C6FB; }
        .av-status-unavailable { color:#9e9da7; }
        .av-status-checking { color:#9b9aa3; }
        .av-status-pending { color:#74737b; }
        .av-card-title { overflow:hidden; color:#f7f7f8; font-size:12px; font-weight:750; line-height:1.3; text-overflow:ellipsis; white-space:nowrap; }
        .av-card-detail { overflow:hidden; margin-top:2px; color:#b7b6bf; font-size:10px; line-height:1.35; text-overflow:ellipsis; white-space:nowrap; }
        .av-card-pending .av-card-title,.av-card-checking .av-card-title { color:#aaa9b1; }
        .av-card-pending .av-card-detail,.av-card-checking .av-card-detail { color:#85848d; }
        .av-card-extra { display:-webkit-box; overflow:hidden; margin-top:2px; color:#888791; font-size:9px; line-height:1.25; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
        .av-button { box-sizing:border-box; width:calc(100% - 14px); height:44px; margin:10px 7px 0; display:flex; align-items:center; justify-content:center; gap:8px; border:0; background:#f7f7f9; color:#10172A; font-size:15px; font-weight:800; clip-path:polygon(0 10px,10px 0,calc(100% - 10px) 0,100% 10px,100% calc(100% - 10px),calc(100% - 10px) 100%,10px 100%,0 calc(100% - 10px)); box-shadow:none; }
        .av-button:disabled { background:#bbb9bf; color:#2d2c31; }
        .av-note { margin:5px 3px 0; color:#77757e; text-align:center; font-size:8px; line-height:1.25; }
        .av-spin { animation:av-rotate .9s linear infinite; }
        @media (max-height:620px) { .av-hero { min-height:148px; } .av-emblem { width:58px;height:58px;margin-bottom:6px; } .av-emblem-core,.av-emblem-done .av-emblem-core { width:38px;height:38px; } .av-card { min-height:84px;padding:6px 8px; } .av-button { margin-top:7px;height:40px; } }
      `}</style>
    </div>,
    document.body,
  );
}
