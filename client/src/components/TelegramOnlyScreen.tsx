import { useEffect, useMemo, useState } from 'react';

/**
 * Shown when the app is opened outside the Telegram Mini App environment
 * (ordinary browser, webview without signed initData, ...).
 *
 * Both the QR code and the "Open in Telegram" button use the exact same
 * launch URL returned by GET /api/config/telegram-launch. Nothing is
 * hardcoded here: bot username and Mini App short name come from the
 * backend (getMe + server configuration).
 */
interface TelegramLaunchConfig {
  success?: boolean;
  configured?: boolean;
  reason?: string;
  botUsername?: string;
  miniAppShortName?: string;
  miniAppUrl?: string;
  qrDestination?: string;
}

const FALLBACK_MESSAGES: Record<string, string> = {
  bot_username_unavailable: 'Telegram bot information is unavailable right now. Please try again shortly.',
  mini_app_short_name_missing: 'The SwagBux Mini App link is not configured yet. Please open SwagBux from your Telegram bot.',
  invalid_url: 'The SwagBux Mini App link is invalid. Please open SwagBux from your Telegram bot.',
  telegram_unavailable: 'Telegram is temporarily unavailable. Please try again shortly.',
};

export default function TelegramOnlyScreen() {
  const [launch, setLaunch] = useState<TelegramLaunchConfig | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/config/telegram-launch', { credentials: 'include', cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((data: TelegramLaunchConfig) => { if (alive) setLaunch(data); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  const miniAppUrl = launch?.configured ? String(launch.miniAppUrl || '') : '';
  // Same URL for the QR code and the button; the QR regenerates whenever the
  // configured URL changes (keyed + memoized).
  const qrUrl = useMemo(
    () => (miniAppUrl
      ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(miniAppUrl)}`
      : ''),
    [miniAppUrl],
  );
  const fallbackMessage = failed
    ? 'Could not load the Telegram launch link. Please try again shortly.'
    : launch && !launch.configured
      ? (FALLBACK_MESSAGES[String(launch.reason)] || 'The SwagBux Mini App link is unavailable right now.')
      : '';

  return (
    <div
      role="main"
      aria-label="SwagBux is available only on Telegram"
      style={{
        minHeight: '100vh', boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 0, padding: '28px 20px',
        background: '#000000', color: '#F2F5F8', textAlign: 'center',
        fontFamily: 'Inter, ui-rounded, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <div style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        <div aria-hidden="true" style={{ width: 46, height: 46, borderRadius: 14, display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg, #25527C, #326B9C)', boxShadow: '0 8px 20px rgba(0,0,0,0.5)' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M21.5 3.5 2.9 10.9c-.9.35-.88 1.63.03 1.95l4.6 1.6 1.72 5.4c.26.8 1.28 1.02 1.85.4l2.55-2.77 4.55 3.35c.66.49 1.6.14 1.8-.66l3.1-13.9c.22-.98-.78-1.75-1.7-1.37Z" fill="#fff" />
          </svg>
        </div>

        <div style={{ fontSize: 22, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.02em' }}>
          <span style={{ color: '#fff' }}>Swag</span><span style={{ color: '#E9B64D' }}>Bux</span>
        </div>

        <h1 style={{ margin: 0, fontSize: 19, lineHeight: 1.25, fontWeight: 900, color: '#FFFFFF' }}>
          SwagBux is Available Only on Telegram
        </h1>
        <p style={{ margin: 0, color: '#9AA8B6', fontSize: 13, lineHeight: 1.55 }}>
          This application is designed exclusively for Telegram. Open SwagBux through Telegram to access your account and start earning.
        </p>

        {qrUrl && (
          <div key={qrUrl} style={{ marginTop: 6, padding: 10, borderRadius: 18, background: '#FFFFFF', boxShadow: '0 10px 28px rgba(0,0,0,0.55)', maxWidth: '100%', boxSizing: 'border-box' }}>
            <img
              src={qrUrl}
              alt="QR code to open SwagBux in Telegram"
              width={190}
              height={190}
              style={{ display: 'block', width: 190, height: 190, maxWidth: '100%', borderRadius: 8 }}
            />
          </div>
        )}

        {miniAppUrl ? (
          <a
            href={miniAppUrl}
            target="_blank"
            rel="noreferrer"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              width: '100%', maxWidth: 300, minHeight: 46, marginTop: 4, boxSizing: 'border-box',
              borderRadius: 999, textDecoration: 'none',
              background: 'linear-gradient(90deg, #25527C, #326B9C)', color: '#fff',
              fontSize: 14, fontWeight: 900, letterSpacing: '0.01em',
            }}
          >
            Open in Telegram
          </a>
        ) : (
          <div role="status" style={{ width: '100%', maxWidth: 300, marginTop: 4, padding: '12px 14px', boxSizing: 'border-box', borderRadius: 14, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', color: '#9AA8B6', fontSize: 12, lineHeight: 1.45 }}>
            {fallbackMessage}
          </div>
        )}

        <p style={{ margin: 0, color: 'rgba(255,255,255,0.42)', fontSize: 11, lineHeight: 1.4 }}>
          Scan the QR code or tap the button to continue.
        </p>
      </div>
    </div>
  );
}
