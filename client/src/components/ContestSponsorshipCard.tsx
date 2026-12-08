import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, BadgeCheck, Clock3, Loader2, Megaphone, Wallet, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { beginCell } from '@ton/core';
import { useTonAddress, useTonConnectUI } from '@tonconnect/ui-react';
import { apiRequest } from '@/lib/queryClient';

export type ContestSponsorInfo = {
  enabled: boolean;
  priceTon: number;
  durationDays: number;
  slotAvailable: boolean;
  paymentWalletAddress: string;
  sponsor: { link: string; expiresAt: string | Date; startedAt: string | Date | null } | null;
};

type ContestType = 'weekly' | 'referral';
type Props = { contestType: ContestType; sponsorship?: ContestSponsorInfo; hideNewOffer?: boolean };

function readSessionValue(key: string) {
  try { return sessionStorage.getItem(key) || ''; } catch { return ''; }
}

const cardSurface = 'var(--giveaway-card-surface)';
const border = '1px solid rgba(255,255,255,0.1)';
const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function validTelegramLink(value: string) {
  try {
    const candidate = /^(?:www\.)?(?:t\.me|telegram\.me)\//i.test(value.trim()) ? `https://${value.trim()}` : value.trim();
    const url = new URL(candidate);
    return url.protocol === 'https:' && ['t.me', 'www.t.me', 'telegram.me', 'www.telegram.me'].includes(url.hostname.toLowerCase()) && url.pathname.replace(/^\/+/, '').length > 0;
  } catch {
    return false;
  }
}

export default function ContestSponsorshipCard({ contestType, sponsorship, hideNewOffer = false }: Props) {
  const pendingStorageKey = `cloverbounty-sponsor-${contestType}`;
  const [tonConnectUI] = useTonConnectUI();
  const connectedAddress = useTonAddress();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [link, setLink] = useState(() => readSessionValue(`${pendingStorageKey}-link`));
  const [pendingId, setPendingId] = useState<string | null>(() => readSessionValue(pendingStorageKey) || null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const title = contestType === 'weekly' ? 'Weekly Contest' : 'Referral Contest';
  const priceLabel = useMemo(() => Number(sponsorship?.priceTon || 0).toLocaleString(undefined, { maximumFractionDigits: 9 }), [sponsorship?.priceTon]);
  const sponsorLinkLabel = sponsorship?.sponsor?.link.replace(/^https:\/\/(?:www\.)?/, '') || '';

  const close = () => {
    if (busy) return;
    setIsOpen(false);
    setError('');
    if (!pendingId) {
      setMessage('');
      setLink('');
    }
  };

  const verifyPayment = async (id: string) => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await apiRequest('POST', `/api/contest-sponsorships/${encodeURIComponent(id)}/verify`);
      const result = await response.json();
      if (result.success) return result;
      if (!result.pending) throw new Error(result.error || result.message || 'Payment could not be verified.');
      setMessage('Transaction sent. Waiting for secure on-chain confirmation…');
      await wait(2500);
    }
    throw new Error('Payment is still confirming. Keep this window open and tap “Verify payment” to check again.');
  };

  const startSponsorship = async () => {
    setError('');
    setMessage('');
    if (!connectedAddress && !pendingId) {
      try {
        await tonConnectUI.openModal();
      } catch {
        setError('Connect your TON wallet to continue.');
      }
      return;
    }
    if (!pendingId && !validTelegramLink(link)) {
      setError('Paste a valid public Telegram channel or bot link (https://t.me/...).');
      return;
    }

    setBusy(true);
    let reservationId = pendingId;
    try {
      let amountTon = Number(sponsorship?.priceTon || 0);
      let walletAddress = sponsorship?.paymentWalletAddress || '';
      if (!reservationId) {
        const response = await apiRequest('POST', '/api/contest-sponsorships', { contestType, link });
        const reservation = await response.json();
        reservationId = String(reservation.id);
        setPendingId(reservationId);
        try {
          sessionStorage.setItem(pendingStorageKey, reservationId);
          sessionStorage.setItem(`${pendingStorageKey}-link`, link);
        } catch { /* state still works for this page session */ }
        amountTon = Number(reservation.amountTon);
        walletAddress = String(reservation.paymentWalletAddress || walletAddress);
      }

      if (!Number.isFinite(amountTon) || amountTon <= 0 || !walletAddress) throw new Error('Sponsorship payment details are unavailable. Please contact support.');
      if (!pendingId) {
        setMessage('Confirm the sponsorship payment in your TON wallet…');
        const amountNano = BigInt(Math.round(amountTon * 1_000_000_000));
        const payload = beginCell().storeUint(0, 32).storeStringTail(`CLOVER_SPONSOR:${reservationId}`).endCell().toBoc().toString('base64');
        await tonConnectUI.sendTransaction({
          validUntil: Math.floor(Date.now() / 1000) + 600,
          messages: [{ address: walletAddress, amount: amountNano.toString(), payload }],
        });
      }

      setMessage('Payment sent. Verifying it securely on-chain…');
      await verifyPayment(reservationId);
      queryClient.invalidateQueries({ queryKey: ['/api/leaderboard/weekly', 'current'] });
      queryClient.invalidateQueries({ queryKey: ['/api/leaderboard/referral'] });
      setMessage('Payment confirmed. Your sponsor link is now live!');
      try {
        sessionStorage.removeItem(pendingStorageKey);
        sessionStorage.removeItem(`${pendingStorageKey}-link`);
      } catch { /* ignore storage cleanup failures */ }
      setPendingId(null);
      setLink('');
      await wait(900);
      setIsOpen(false);
      setMessage('');
    } catch (cause: any) {
      const rejected = String(cause?.message || cause?.error || '').toLowerCase().includes('reject');
      if (cause?.status === 410) {
        try {
          sessionStorage.removeItem(pendingStorageKey);
          sessionStorage.removeItem(`${pendingStorageKey}-link`);
        } catch { /* ignore storage cleanup failures */ }
        setPendingId(null);
        setLink('');
      }
      if (rejected && reservationId) {
        try { await apiRequest('POST', `/api/contest-sponsorships/${encodeURIComponent(reservationId)}/cancel`); } catch { /* expires automatically if cancellation cannot be recorded */ }
        try {
          sessionStorage.removeItem(pendingStorageKey);
          sessionStorage.removeItem(`${pendingStorageKey}-link`);
        } catch { /* ignore storage cleanup failures */ }
        setPendingId(null);
        setError('Payment was cancelled in your wallet. No TON was charged.');
      } else {
        setError(cause?.error || cause?.message || 'Sponsorship payment failed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const formatRemaining = () => {
    const end = sponsorship?.sponsor?.expiresAt ? new Date(sponsorship.sponsor.expiresAt).getTime() : 0;
    if (!end || Number.isNaN(end)) return '';
    const days = Math.max(0, Math.ceil((end - Date.now()) / 86_400_000));
    return days <= 1 ? 'Ends within 24 hours' : `Ends in ${days} days`;
  };

  if (sponsorship?.sponsor) {
    return (
      <section className="angular-page-card" style={{ marginTop: 10, padding: 12, borderRadius: 16, background: cardSurface, border, boxShadow: '0 8px 22px rgba(0,0,0,0.22)' }} aria-label={`${title} sponsor`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span className="angular-contest-icon" style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', background: 'rgba(249, 214, 1,0.14)', color: '#FFE45C', flexShrink: 0 }}><Megaphone size={16} color="#FFE45C" /></span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#FFE45C', fontSize: 12, fontWeight: 900 }}><BadgeCheck size={13} color="#FFE45C" /> Sponsored</div>
            <div style={{ marginTop: 3, color: 'rgba(255,255,255,0.42)', fontSize: 10 }}>{formatRemaining()}</div>
            <a href={sponsorship.sponsor.link} target="_blank" rel="noopener noreferrer" style={{ display: 'block', maxWidth: '100%', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'rgba(255,255,255,0.72)', fontSize: 10, textDecoration: 'underline', textUnderlineOffset: 2 }}>{sponsorLinkLabel}</a>
          </div>
          <a href={sponsorship.sponsor.link} target="_blank" rel="noopener noreferrer" aria-label="Visit contest sponsor" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 10px', borderRadius: 10, border, background: 'rgba(255,255,255,0.08)', color: '#EFEFEF', fontSize: 11, fontWeight: 800, textDecoration: 'none', flexShrink: 0 }}>
            Visit <ArrowUpRight size={13} />
          </a>
        </div>
      </section>
    );
  }

  if (hideNewOffer && !pendingId) return null;

  if (!sponsorship?.enabled) return null;

  return (
    <>
      <section className="angular-page-card" style={{ marginTop: 10, padding: 12, borderRadius: 16, background: cardSurface, border, boxShadow: '0 8px 22px rgba(0,0,0,0.22)' }} aria-label={`${title} sponsorship`}>
        {sponsorship.slotAvailable && !pendingId ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span className="angular-contest-icon" style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.78)', flexShrink: 0 }}><Megaphone size={16} color="#FFE45C" /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: '#EFEFEF', fontSize: 12, fontWeight: 900 }}>Sponsor this contest</div>
              <div style={{ marginTop: 3, color: 'rgba(255,255,255,0.45)', fontSize: 10 }}>{priceLabel} TON · {sponsorship.durationDays} days</div>
            </div>
            <button className="angular-cut-control" type="button" onClick={() => { setIsOpen(true); setError(''); setMessage(''); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 10px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.1)', color: '#EFEFEF', fontSize: 11, fontWeight: 800, flexShrink: 0 }}>
              I want to sponsor
            </button>
          </div>
        ) : pendingId ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Clock3 size={15} style={{ color: '#FFE45C' }} />
            <span style={{ flex: 1, color: 'rgba(255,255,255,0.62)', fontSize: 11, fontWeight: 700 }}>Your sponsorship payment is awaiting confirmation.</span>
            <button className="angular-cut-control" type="button" onClick={() => setIsOpen(true)} style={{ padding: '8px 10px', borderRadius: 10, border, background: 'rgba(255,255,255,0.1)', color: '#EFEFEF', fontSize: 11, fontWeight: 800 }}>Verify</button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'rgba(255,255,255,0.62)', fontSize: 11, fontWeight: 700 }}>
            <Clock3 size={15} /> Sponsor slot is currently reserved. Check back when it becomes available.
          </div>
        )}
      </section>

      <AnimatePresence>
        {isOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(event) => { if (event.target === event.currentTarget) close(); }} style={{ position: 'fixed', inset: 0, zIndex: 120, display: 'grid', placeItems: 'center', padding: 18, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)' }}>
            <motion.div className="angular-page-card" initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ duration: 0.18 }} style={{ width: 'min(100%, 360px)', padding: 16, borderRadius: 22, background: 'linear-gradient(145deg, rgba(28, 28, 28,0.97), rgba(20, 20, 20,0.98))', border: '1px solid rgba(255,255,255,0.13)', boxShadow: '0 24px 80px rgba(0,0,0,0.65)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <span className="angular-contest-icon" style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', color: '#FFE45C', background: 'rgba(249, 214, 1,0.13)' }}><Megaphone size={17} color="#FFE45C" /></span>
                  <div><div style={{ color: '#EFEFEF', fontSize: 14, fontWeight: 900 }}>Sponsor {title}</div><div style={{ color: 'rgba(255,255,255,0.44)', fontSize: 10, marginTop: 3 }}>Your Telegram link will be shown in this contest</div></div>
                </div>
                <button className="angular-cut-control" type="button" onClick={close} disabled={busy} aria-label="Close sponsorship" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', borderRadius: 10, border, color: '#EFEFEF', background: 'rgba(255,255,255,0.07)' }}><X size={15} /></button>
              </div>

              <div style={{ display: 'grid', gap: 7, marginBottom: 13, padding: '11px 12px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.045)' }}>
                <div style={{ color: '#EFEFEF', fontSize: 12, fontWeight: 850 }}>How sponsorship works</div>
                <div style={{ color: 'rgba(255,255,255,0.62)', fontSize: 11, lineHeight: 1.45 }}>1. Add a public Telegram channel or bot link. 2. Pay {priceLabel} TON from your connected wallet. 3. After on-chain confirmation, your link appears on the {title} page for {sponsorship.durationDays} days.</div>
                <div style={{ color: 'rgba(255,255,255,0.44)', fontSize: 10, lineHeight: 1.4 }}>Only one sponsor can be shown at a time. Your link is not published until payment is verified.</div>
              </div>
              <label style={{ display: 'block', color: 'rgba(255,255,255,0.65)', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>Public Telegram channel or bot link</label>
              <input value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://t.me/yourchannel" disabled={busy || !!pendingId} style={{ width: '100%', height: 42, boxSizing: 'border-box', padding: '0 12px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', outline: 'none', background: 'rgba(255,255,255,0.055)', color: '#EFEFEF', fontSize: 12 }} />

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 11, padding: '10px 11px', borderRadius: 12, background: 'rgba(255,255,255,0.055)', border: '1px solid rgba(255,255,255,0.07)' }}>
                <span style={{ color: 'rgba(255,255,255,0.53)', fontSize: 11 }}>Sponsorship fee · {sponsorship.durationDays} days</span>
                <span style={{ color: '#EFEFEF', fontSize: 12, fontWeight: 900 }}>{priceLabel} TON</span>
              </div>

              {!connectedAddress && <button className="angular-cut-control" type="button" onClick={() => tonConnectUI.openModal()} style={{ width: '100%', height: 39, marginTop: 10, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 7, borderRadius: 12, border, color: '#EFEFEF', background: 'rgba(255,255,255,0.08)', fontWeight: 800, fontSize: 12 }}><Wallet size={14} /> Connect TON wallet</button>}
              {!!message && <p role="status" style={{ margin: '10px 0 0', color: 'rgba(255,255,255,0.72)', fontSize: 11, lineHeight: 1.45 }}>{message}</p>}
              {!!error && <p role="alert" style={{ margin: '10px 0 0', color: '#FF6B6B', fontSize: 11, lineHeight: 1.45 }}>{error}</p>}

              <button className="angular-cut-control" type="button" onClick={startSponsorship} disabled={busy} style={{ width: '100%', height: 42, marginTop: 12, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 7, borderRadius: 13, border: '1px solid rgba(255, 228, 92,0.35)', background: 'linear-gradient(135deg, rgba(110, 92, 0,0.66), rgba(60, 50, 10,0.85))', color: '#EFEFEF', fontWeight: 900, fontSize: 12, opacity: busy ? 0.72 : 1 }}>
                {busy ? <><Loader2 size={15} className="animate-spin" /> Processing…</> : pendingId ? 'Verify payment' : 'Pay & sponsor'}
              </button>
              <p style={{ margin: '9px 0 0', textAlign: 'center', color: 'rgba(255,255,255,0.33)', fontSize: 9, lineHeight: 1.45 }}>Link goes live only after your TON payment is verified on-chain.</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
