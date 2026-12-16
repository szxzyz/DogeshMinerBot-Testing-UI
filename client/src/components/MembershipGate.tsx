import { useState } from 'react';
import { Check, ExternalLink, Loader2, RefreshCw, ShieldAlert, Users } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';

export interface MembershipDestination { joined: boolean; link: string; name: string }
export interface MembershipState {
  required: boolean;
  verification: 'ok' | 'unavailable';
  channel: MembershipDestination;
  group: MembershipDestination;
  completed?: boolean;
  failure?: 'invalid_user_id' | 'timeout' | 'network' | 'chat_not_found' | 'bot_not_admin' | 'telegram_error';
}

function failureMessage(failure?: MembershipState['failure']): string {
  switch (failure) {
    case 'bot_not_admin': return 'The bot cannot verify membership: it must be an admin in both the channel and the payment group.';
    case 'chat_not_found': return 'Telegram could not find the channel or payment group. Check the configured links.';
    case 'timeout': return 'Telegram did not respond in time. Please retry.';
    case 'network': return 'Network error while contacting Telegram. Please retry.';
    case 'invalid_user_id': return 'Your Telegram account could not be identified. Reopen the app from Telegram.';
    default: return 'Verification is temporarily unavailable. Please retry.';
  }
}

// Join links are plain anchors: Telegram's WebView opens t.me links natively
// and browsers open a new tab, so no JS bridge can silently swallow the tap.

export default function MembershipGate({ membership, onVerified, initialError = '' }: { membership: MembershipState; onVerified: () => void; initialError?: string }) {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(initialError);
  const [latest, setLatest] = useState<MembershipState>(membership);

  // Never let an unexpected API shape crash the app: missing destinations
  // simply render as "not joined".
  const channel = latest.channel ?? { joined: false, link: 'https://t.me/SwagBux_channel', name: 'Channel' };
  const group = latest.group ?? { joined: false, link: 'https://t.me/SwagBux_payment', name: 'Payment group' };
  const destinations = [
    { key: 'channel' as const, label: 'Official Channel', data: channel },
    { key: 'group' as const, label: 'Payment Group', data: group },
  ];
  const missing = destinations.filter((entry) => !entry.data.joined);

  const check = async () => {
    if (checking) return;
    setChecking(true);
    setError('');
    try {
      const response = await apiRequest('POST', '/api/membership/check', {});
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.success === false) {
        if (data?.errorType === 'membership_verification_unavailable') {
          setError('Verification is temporarily unavailable. Please try again.');
        } else if (data?.errorType === 'rate_limit') {
          setError('Too many checks. Please wait a minute and try again.');
        } else {
          setError(data?.message || 'Could not verify membership. Please retry.');
        }
        return;
      }
      const next: MembershipState = {
        required: data.required,
        verification: data.verification,
        channel: data.channel,
        group: data.group,
        completed: data.completed,
        failure: data.failure,
      };
      setLatest(next);
      if (data.verification === 'unavailable') {
        setError(failureMessage(data.failure));
        return;
      }
      if (!data.required || (data.channel?.joined && data.group?.joined)) onVerified();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <main style={{ position: 'fixed', inset: 0, zIndex: 9000, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', padding: '22px 16px', background: '#000000', color: '#F2F5F8', fontFamily: 'Inter,system-ui,sans-serif' }}>
      <div className="angular-page-card" style={{ width: '100%', maxWidth: 400, boxSizing: 'border-box', padding: 18, background: '#17212C', borderRadius: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <span aria-hidden="true" style={{ width: 38, height: 38, flexShrink: 0, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg, #25527C, #326B9C)', color: '#fff' }}>
            <Users size={20} />
          </span>
          <h1 style={{ margin: 0, fontSize: 18, lineHeight: 1.15, fontWeight: 900 }}>Join to continue</h1>
        </div>
        <p style={{ margin: '0 0 14px', color: '#9AA8B6', fontSize: 12, lineHeight: 1.45 }}>
          Join the official channel and the payment group to use the app.
        </p>

        {destinations.map(({ key, label, data }) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderTop: '1px solid #26374A' }}>
            <span aria-hidden="true" style={{ width: 26, height: 26, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', background: data.joined ? 'rgba(32,217,135,0.16)' : 'rgba(233,182,77,0.16)', color: data.joined ? '#20D987' : '#E9B64D' }}>
              {data.joined ? <Check size={15} /> : <ShieldAlert size={15} />}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 800 }}>{label}</span>
              <span style={{ display: 'block', marginTop: 2, fontSize: 10, color: data.joined ? '#20D987' : '#9AA8B6' }}>{data.joined ? 'Joined' : 'Not joined yet'}</span>
            </span>
            {!data.joined && (
              // A real anchor always opens: Telegram handles t.me links
              // natively inside the Mini App, browsers open a new tab.
              <a
                href={data.link}
                target="_blank"
                rel="noreferrer"
                className="angular-cut-control"
                style={{ flexShrink: 0, minHeight: 32, padding: '0 12px', border: 0, borderRadius: 999, background: 'linear-gradient(90deg, #25527C, #326B9C)', color: '#fff', fontSize: 12, fontWeight: 850, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', textDecoration: 'none' }}
              >
                Join <ExternalLink size={12} />
              </a>
            )}
          </div>
        ))}

        {error && (
          <p role="alert" style={{ margin: '12px 0 0', padding: '8px 10px', borderRadius: 10, background: 'rgba(239,68,68,0.12)', color: '#fca5a5', fontSize: 11, lineHeight: 1.4 }}>
            {error}
          </p>
        )}

        <button type="button" onClick={() => void check()} disabled={checking} className="angular-cut-control" style={{ width: '100%', minHeight: 42, marginTop: 14, border: 0, borderRadius: 999, background: checking ? 'rgba(255,255,255,0.12)' : 'linear-gradient(90deg, #25527C, #326B9C)', color: '#fff', fontSize: 13, fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, cursor: checking ? 'default' : 'pointer' }}>
          {checking ? <><Loader2 size={15} className="animate-spin" /> Checking…</> : <><RefreshCw size={15} /> Check Membership</>}
        </button>

        {missing.length > 0 && !error && (
          <p style={{ margin: '10px 0 0', textAlign: 'center', color: '#9AA8B6', fontSize: 10, lineHeight: 1.4 }}>
            Still needed: {missing.map((entry) => entry.label).join(' · ')}
          </p>
        )}
      </div>
    </main>
  );
}
