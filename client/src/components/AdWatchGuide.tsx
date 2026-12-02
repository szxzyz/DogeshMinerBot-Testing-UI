import { AlertTriangle, ArrowRight, Bot, Clock3, Play, ShieldCheck, UserRound, WalletCards, WifiOff } from 'lucide-react';

const howSteps = [
  { title: 'Open the video', detail: 'Tap “Watch”: the ad opens in the Swag Bux app.', icon: Play },
  { title: 'Watch until the timer ends', detail: 'Watch for as long as shown above the button, following the ad timer.', icon: Clock3 },
  { title: 'Get your reward', detail: 'The view is counted and the reward goes to your balance. Start the next ad.', icon: WalletCards },
  { title: 'Come back too early?', detail: 'The view is not counted or paid.', icon: AlertTriangle },
];

const rules = [
  { title: 'Your main Telegram account', detail: 'Use the account you use every day.', icon: UserRound },
  { title: 'Do not overdo it', detail: 'Keep your viewing activity natural.', icon: ShieldCheck },
  { title: 'No VPNs, proxies or emulators', detail: 'Use your regular connection and device.', icon: WifiOff },
  { title: 'No IP changes or third-party automation', detail: 'Watch ads yourself from your usual network.', icon: Bot },
];

function GuideCard({ title, subtitle, icon: HeaderIcon, rows }: {
  title: string;
  subtitle: string;
  icon: typeof Play;
  rows: typeof howSteps;
}) {
  return (
    <section className="angular-page-card" aria-label={title} style={{ marginTop: 12, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 18, background: 'var(--history-surface, #1E1E26)', boxShadow: '0 8px 22px rgba(0,0,0,0.18)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px 10px' }}>
        <span className="angular-cut-control" aria-hidden="true" style={{ width: 38, height: 38, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#fff', background: 'linear-gradient(145deg, #4285f4, #5b4be7)', boxShadow: '0 4px 12px rgba(66,133,244,0.2)' }}>
          <HeaderIcon size={20} strokeWidth={2.1} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, color: '#fff', fontSize: 16, lineHeight: 1.1, fontWeight: 900 }}>{title}</h2>
          <p style={{ margin: '3px 0 0', color: 'rgba(255,255,255,0.48)', fontSize: 10, lineHeight: 1.3 }}>{subtitle}</p>
        </div>
      </div>
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        {rows.map((row, index) => {
          const Icon = row.icon;
          return (
            <article key={row.title} style={{ minHeight: 50, display: 'flex', alignItems: 'center', gap: 9, padding: '7px 11px', boxSizing: 'border-box', borderBottom: index === rows.length - 1 ? 0 : '1px solid rgba(255,255,255,0.06)' }}>
              <span className="angular-cut-control" aria-hidden="true" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#c4b5fd', background: 'rgba(91,75,231,0.14)' }}>
                <Icon size={15} strokeWidth={2} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: '#f5f5f7', fontSize: 11, lineHeight: 1.2, fontWeight: 800 }}>{row.title}</div>
                <div style={{ marginTop: 3, color: 'rgba(203,207,220,0.6)', fontSize: 9, lineHeight: 1.35 }}>{row.detail}</div>
              </div>
              <ArrowRight size={13} aria-hidden="true" style={{ flexShrink: 0, color: 'rgba(196,181,253,0.4)' }} />
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default function AdWatchGuide() {
  return (
    <div style={{ marginBottom: 20 }}>
      <GuideCard title="How it works" subtitle="Watch the full ad to receive your reward" icon={Play} rows={howSteps} />
      <GuideCard title="Rules" subtitle="This keeps views high quality and payouts steady" icon={ShieldCheck} rows={rules} />
    </div>
  );
}
