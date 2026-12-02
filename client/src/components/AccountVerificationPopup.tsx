import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Check, CircleAlert, CircleCheck, CircleHelp, Clock3, Globe2, Loader2, ShieldCheck, Video } from 'lucide-react';

type CheckState = 'checking' | 'passed' | 'review' | 'unavailable';
type CheckItem = {
  id: string;
  title: string;
  detail: string;
  state: CheckState;
  icon: typeof Video;
};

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

function stateLabel(state: CheckState) {
  if (state === 'checking') return 'Checking';
  if (state === 'passed') return 'Clear';
  if (state === 'review') return 'Review';
  return 'Unavailable';
}

function StateIcon({ state }: { state: CheckState }) {
  if (state === 'checking') return <Loader2 size={14} className="animate-spin" />;
  if (state === 'passed') return <Check size={14} />;
  if (state === 'review') return <CircleAlert size={14} />;
  return <CircleHelp size={14} />;
}

export default function AccountVerificationPopup({ open, onContinue }: { open: boolean; onContinue: () => void }) {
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
    retry: false, staleTime: 30_000, enabled: open,
  });

  const quota = useMemo(() => {
    if (!user || !settings) return null;
    const lastDate = user.lastAdDate ? new Date(user.lastAdDate) : null;
    const samePeriod = Boolean(lastDate && !Number.isNaN(lastDate.getTime()) && getResetPeriod(lastDate) === getResetPeriod(new Date()));
    const providers = providerDefinitions.map((provider) => {
      const enabled = settings[provider.enabled] !== false;
      const limit = Math.max(0, Number(settings[provider.limit]) || 0);
      const watched = samePeriod ? Math.max(0, Number(user[provider.watched]) || 0) : 0;
      return { ...provider, enabled, limit, watched, remaining: enabled ? Math.max(0, limit - watched) : 0 };
    });
    const enabledProviders = providers.filter((provider) => provider.enabled);
    return {
      providers,
      enabledCount: enabledProviders.length,
      remaining: enabledProviders.reduce((sum, provider) => sum + provider.remaining, 0),
      totalLimit: enabledProviders.reduce((sum, provider) => sum + provider.limit, 0),
    };
  }, [settings, user]);

  const telegramUser = (window as any).Telegram?.WebApp?.initDataUnsafe?.user;
  const registeredAt = user?.registeredAt ? new Date(user.registeredAt) : null;
  const accountDays = registeredAt && !Number.isNaN(registeredAt.getTime())
    ? Math.max(0, Math.floor((Date.now() - registeredAt.getTime()) / 86_400_000))
    : null;
  const botFlag = telegramUser?.is_bot;
  const userResolved = !userLoading && (Boolean(user) || userError);
  const settingsResolved = !settingsLoading && (Boolean(settings) || settingsError);
  const accountResolved = userResolved;
  const networkResolved = networkFetched && !networkLoading || networkError;
  const readyCount = [userResolved && settingsResolved, accountResolved, networkResolved, userResolved && settingsResolved].filter(Boolean).length;
  const scanDone = readyCount === 4;

  const accountDetail = userError
    ? 'We could not read your account profile.'
    : user?.flagged
      ? 'This account has a risk flag and may need a manual review.'
      : botFlag === true
        ? 'Telegram profile identifies this user as a bot. Telegram account creation date is unavailable.'
      : accountDays === null
        ? 'App registration date is unavailable. Telegram account age is not exposed to this app.'
        : `App account: ${accountDays} day${accountDays === 1 ? '' : 's'} old · ${Number(user?.adsWatched) || 0} lifetime ads. Telegram age is unavailable${botFlag === false ? '; bot flag not set' : ''}.`;
  const accountState: CheckState = userLoading ? 'checking' : userError ? 'unavailable' : user?.flagged ? 'review' : 'review';

  const duplicateFlag = Boolean(user?.secondaryAccountBlocked) || user?.isPrimaryAccount === false;
  const networkKnown = Boolean(network && network.country);
  const proxyDetected = Boolean(network?.isVPN || network?.isProxy || network?.isHosting);
  const networkDetail = userError
    ? 'Account-link check could not be loaded.'
    : duplicateFlag
      ? 'A duplicate/secondary account indicator was found.'
      : networkError || !networkKnown
        ? 'Network classification could not be verified right now.'
        : proxyDetected
          ? `Network flagged as ${network.isVPN ? 'VPN' : network.isProxy ? 'proxy' : 'hosting'}; duplicate-account flag is clear. ISP name is not provided.`
          : 'Network type and duplicate-account flag checked. ISP operator name is not provided.';
  const networkState: CheckState = userLoading || networkLoading
    ? 'checking'
    : duplicateFlag || proxyDetected
      ? 'review'
      : networkError || !networkKnown || userError
        ? 'unavailable'
        : 'passed';

  const items: CheckItem[] = [
    {
      id: 'availability', title: 'Ad availability', icon: Video,
      detail: settingsLoading || userLoading
        ? 'Checking enabled ad providers…'
        : settingsError || userError
          ? 'Could not read provider settings.'
          : `${quota?.enabledCount ?? 0} provider${quota?.enabledCount === 1 ? '' : 's'} enabled for this account.`,
      state: settingsLoading || userLoading ? 'checking' : settingsError || userError ? 'unavailable' : (quota?.enabledCount ?? 0) > 0 ? 'passed' : 'review',
    },
    { id: 'activity', title: 'Account activity', icon: Activity, detail: accountDetail, state: accountState },
    { id: 'network', title: 'ISP & duplicates', icon: Globe2, detail: networkDetail, state: networkState },
    {
      id: 'daily', title: 'Daily ad limit', icon: Clock3,
      detail: settingsLoading || userLoading
        ? 'Calculating your remaining ads…'
        : settingsError || userError
          ? 'Daily quota could not be calculated.'
          : `${quota?.remaining ?? 0} ads available this period (${quota?.totalLimit ?? 0} max across enabled providers).`,
      state: settingsLoading || userLoading ? 'checking' : settingsError || userError ? 'unavailable' : (quota?.remaining ?? 0) > 0 ? 'passed' : 'review',
    },
  ];

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#05020c]/80 px-3 pt-8 pb-0 backdrop-blur-[5px] sm:items-center sm:pb-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-verification-title"
        className="relative w-full max-w-md overflow-hidden border border-violet-300/20 bg-[#100a1d] text-white shadow-[0_0_60px_rgba(97,42,177,0.25)]"
        style={{ borderRadius: 22, clipPath: 'polygon(0 14px,14px 0,calc(100% - 14px) 0,100% 14px,100% calc(100% - 14px),calc(100% - 14px) 100%,14px 100%,0 calc(100% - 14px))' }}
      >
        <div className="h-1 w-full bg-white/5">
          <div className="h-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-500" style={{ width: `${(readyCount / 4) * 100}%` }} />
        </div>
        <div className="px-5 pt-5 pb-5">
          <div className="mb-3 flex justify-center">
            <div className="relative flex h-[62px] w-[62px] items-center justify-center rounded-full border border-violet-300/35 bg-gradient-to-br from-violet-500/20 to-blue-500/10 shadow-[0_0_28px_rgba(124,58,237,0.22)]">
              <ShieldCheck size={30} className="text-violet-200" strokeWidth={1.8} />
              {!scanDone && <span className="absolute inset-[-5px] rounded-full border border-violet-300/15 border-t-violet-300/80 animate-spin" style={{ animationDuration: '3s' }} />}
              {scanDone && <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#100a1d] bg-sky-400 text-[#100a1d]"><Check size={12} strokeWidth={3} /></span>}
            </div>
          </div>
          <div className="text-center">
            <div className="mb-1 text-[10px] font-black uppercase tracking-[0.22em] text-violet-200/75">Clover account scan</div>
            <h2 id="account-verification-title" className="m-0 text-[22px] font-black leading-tight tracking-[-0.03em]">Account verification</h2>
            <p className="mx-auto mt-1.5 max-w-[310px] text-[11px] leading-[1.45] text-white/55">
              {scanDone ? 'Here is your current ad access and account check.' : 'Checking your account and available ads…'}
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {items.map((item) => {
              const Icon = item.icon;
              const color = item.state === 'passed' ? '#5eead4' : item.state === 'review' ? '#fbbf24' : item.state === 'unavailable' ? '#c4b5fd' : '#a78bfa';
              return (
                <div key={item.id} className="min-h-[105px] border border-white/[0.09] bg-white/[0.035] px-3 py-2.5" style={{ clipPath: 'polygon(0 8px,8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%)' }}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Icon size={14} style={{ color }} />
                      <span className="truncate text-[10px] font-extrabold text-white/90">{item.title}</span>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-[8px] font-black uppercase tracking-wide" style={{ color }}><StateIcon state={item.state} />{stateLabel(item.state)}</span>
                  </div>
                  <p className="m-0 text-[9px] leading-[1.4] text-white/50">{item.detail}</p>
                </div>
              );
            })}
          </div>

          {quota && !settingsError && !userError && (
            <div className="mt-3 border border-violet-300/15 bg-violet-400/[0.06] px-3 py-2.5" style={{ clipPath: 'polygon(0 8px,8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%)' }}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="text-[10px] font-bold text-white/70">Provider quota</span>
                <span className="text-[12px] font-black tabular-nums text-violet-100">{quota.remaining} <span className="text-[9px] font-semibold text-white/50">ads left</span></span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                {quota.providers.map((provider) => (
                  <div key={provider.id} className="flex items-center justify-between gap-2 text-[9px]">
                    <span className={provider.enabled ? 'text-white/60' : 'text-white/30'}>{provider.title}</span>
                    <span className="font-bold tabular-nums text-white/75">{provider.enabled ? `${provider.remaining}/${provider.limit}` : 'Off'}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-[8px] leading-[1.35] text-white/35">Limits reset with the app's twice-daily ad period. Telegram account creation date cannot be verified from available Telegram data.</div>
            </div>
          )}

          <div className="mt-3 flex items-center justify-center gap-1.5 text-[9px] font-semibold text-white/45">
            {scanDone ? <><CircleCheck size={12} className="text-teal-300" />{readyCount}/4 checks completed</> : <><Loader2 size={11} className="animate-spin text-violet-300" />{readyCount}/4 checks complete</>}
          </div>
          <button
            type="button"
            onClick={onContinue}
            disabled={!scanDone}
            className="angular-cut-control mt-3 flex h-11 w-full items-center justify-center gap-2 border-0 bg-gradient-to-r from-[#54209b] to-[#315eaf] text-[12px] font-black text-white shadow-[0_8px_22px_rgba(92,52,177,0.22)] disabled:cursor-wait disabled:opacity-50"
          >
            {scanDone ? 'Go to Watch Ads' : <><Loader2 size={14} className="animate-spin" />Scanning…</>}
          </button>
          <p className="mb-0 mt-2 text-center text-[8px] leading-[1.4] text-white/35">A review or unavailable result does not automatically block you; final ad eligibility is checked securely by the server.</p>
        </div>
      </section>
    </div>
  );
}
