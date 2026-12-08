import { AlertTriangle, ArrowRight, Bot, Clock3, Play, ShieldCheck, UserRound, WalletCards, WifiOff } from 'lucide-react';

const howSteps = [
  { title: 'Open the video', detail: 'Tap “Watch”: the ad opens in the Ad2Cash app.', icon: Play },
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
    <section className="angular-page-card" aria-label={title} style={{ marginTop: 14, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 18, background: 'var(--history-surface, #242424)', boxShadow: '0 8px 22px rgba(0,0,0,0.18)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 14px 12px' }}>
        <span className="angular-cut-control" aria-hidden="true" style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#EFEFEF', background: 'linear-gradient(145deg, #3670FF, #4A82FF)', boxShadow: '0 4px 12px rgba(54, 112, 255,0.2)' }}>
          <HeaderIcon size={23} strokeWidth={2.1} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, color: '#EFEFEF', fontSize: 18, lineHeight: 1.15, fontWeight: 900 }}>{title}</h2>
          <p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,0.56)', fontSize: 12, lineHeight: 1.35 }}>{subtitle}</p>
        </div>
      </div>
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        {rows.map((row, index) => {
          const Icon = row.icon;
          return (
            <article key={row.title} style={{ minHeight: 68, display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', boxSizing: 'border-box', borderBottom: index === rows.length - 1 ? 0 : '1px solid rgba(255,255,255,0.06)' }}>
              <span className="angular-cut-control" aria-hidden="true" style={{ width: 38, height: 38, display: 'grid', placeItems: 'center', flexShrink: 0, color: '#B7CCFF', background: 'rgba(74, 130, 255,0.14)' }}>
                <Icon size={19} strokeWidth={2} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: '#EFEFEF', fontSize: 13, lineHeight: 1.25, fontWeight: 800 }}>{row.title}</div>
                <div style={{ marginTop: 4, color: 'rgba(163, 163, 163,0.68)', fontSize: 11, lineHeight: 1.4 }}>{row.detail}</div>
              </div>
              <ArrowRight size={16} aria-hidden="true" style={{ flexShrink: 0, color: 'rgba(183, 204, 255,0.5)' }} />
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
