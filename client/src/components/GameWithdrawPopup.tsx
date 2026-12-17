import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { showNotification } from '@/components/AppNotification';

type Props = { open: boolean; onClose: () => void; userBalance: number };
const border = '1px solid rgba(255,255,255,0.09)';
const amountPresets = [25, 50, 75];

export default function GameWithdrawPopup({ open, onClose }: Props) {
  const queryClient = useQueryClient();
  const [amountUsd, setAmountUsd] = useState('');
  const [walletAddress, setWalletAddress] = useState('');
  const [walletAddressDirty, setWalletAddressDirty] = useState(false);
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], enabled: open, retry: false });
  const { data: settings } = useQuery<any>({ queryKey: ['/api/app-settings'], enabled: open, retry: false, staleTime: 60000 });
  const { data: eligibility, isLoading: eligibilityLoading } = useQuery<any>({
    queryKey: ['/api/withdrawal-eligibility'], enabled: open, retry: false, refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!open) {
      setWalletAddressDirty(false);
      return;
    }
    setAmountUsd('');
  }, [open]);

  useEffect(() => {
    if (!open || walletAddressDirty) return;
    const savedUsdtAddress = user?.payoutCurrency?.toUpperCase() === 'GRAM' ? user?.payoutWalletAddress : '';
    setWalletAddress(savedUsdtAddress || user?.usdtWalletAddress || '');
  }, [open, user?.payoutCurrency, user?.payoutWalletAddress, user?.usdtWalletAddress, walletAddressDirty]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  const savedAddress = (user?.payoutCurrency?.toUpperCase() === 'GRAM' ? user?.payoutWalletAddress : '') || user?.usdtWalletAddress || '';
  const minimumUsd = Math.max(0.0001, Number(settings?.minimumWithdrawalGRAM || 500));
  const feePercent = Math.max(0, Math.min(100, Number(settings?.withdrawalFeeGRAM ?? 7)));
  const secondaryAccountBlocked = Boolean(user?.secondaryAccountBlocked);
  const availableUsd = Math.max(0, Number(user?.gramBalance || 0));
  const requestedUsd = Number(amountUsd) || 0;
  const netUsd = requestedUsd * (1 - feePercent / 100);

  const persistPayoutAddress = async (address: string) => {
    const response = await apiRequest('PATCH', '/api/wallet/payout', { currency: 'GRAM', address });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Could not save DOGS address');
    queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
    return result;
  };

  const saveWallet = useMutation({
    mutationFn: () => persistPayoutAddress(walletAddress.trim()),
    onSuccess: () => showNotification('TON wallet address saved successfully', 'success'),
    onError: (error: any) => showNotification(error.message || 'Could not save DOGS address', 'error'),
  });

  const withdrawal = useMutation({
    mutationFn: async () => {
      const normalizedAddress = walletAddress.trim();
      if (normalizedAddress !== savedAddress) await persistPayoutAddress(normalizedAddress);
      return apiRequest('POST', '/api/payouts', { usdAmount: requestedUsd }).then(response => response.json());
    },
    onSuccess: (data) => {
      if (!data.success) throw new Error(data.message || 'Could not create withdrawal request');
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      queryClient.invalidateQueries({ queryKey: ['/api/withdrawals'] });
      queryClient.invalidateQueries({ queryKey: ['/api/withdrawal-eligibility'] });
      showNotification('DOGS withdrawal request sent to admin', 'success');
      onClose();
    },
    onError: (error: any) => showNotification(error.message || 'Could not create withdrawal request', 'error'),
  });

  const normalizedWalletAddress = walletAddress.trim();
  const validWalletAddress = normalizedWalletAddress.length >= 8 && normalizedWalletAddress.length <= 180;
  const canSaveWallet = validWalletAddress && normalizedWalletAddress !== savedAddress && !saveWallet.isPending && !withdrawal.isPending;
  const canSubmit = !secondaryAccountBlocked && validWalletAddress && Number.isFinite(requestedUsd) && requestedUsd >= minimumUsd && requestedUsd <= availableUsd && !withdrawal.isPending;
  const fillPercent = (percent: number) => setAmountUsd((availableUsd * percent / 100).toFixed(8));

  return createPortal(<AnimatePresence>
    {open && (
      <div role="dialog" aria-modal="true" aria-labelledby="withdraw-heading" style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
        <motion.button
          type="button"
          aria-label="Close withdrawal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, background: 'rgba(0,0,0,0.65)' }}
        />
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 320 }}
          onClick={event => event.stopPropagation()}
          style={{ position: 'relative', width: 'min(100%, 430px)', maxHeight: '82dvh', overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box', padding: '12px 16px max(16px, env(safe-area-inset-bottom, 0px))', border: border, borderBottom: 0, borderRadius: '24px 24px 0 0', background: 'var(--dashboard-earnings-card-bg)', color: '#fff', boxShadow: '0 -12px 40px rgba(0,0,0,0.48)' }}
        >
          <div style={{ width: 48, height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.2)', margin: '0 auto 12px' }} />
          <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, margin: '0 0 14px' }}>
            <h2 id="withdraw-heading" style={{ margin: 0, paddingRight: 44, fontSize: 23, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.035em' }}>Withdraw</h2>
            <button type="button" onClick={onClose} aria-label="Close" style={{ position: 'absolute', top: 10, right: 12, display: 'grid', placeItems: 'center', width: 32, height: 32, padding: 0, border: 0, borderRadius: 999, background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.75)', cursor: 'pointer' }}><X size={20} /></button>
          </header>

          <div style={{ margin: '0 2px 10px', padding: '9px 11px', borderRadius: 12, background: 'rgba(32,217,135,0.08)', border: '1px solid rgba(32,217,135,0.25)' }}>
            <div style={{ fontSize: 12, fontWeight: 850 }}>1 · Payout method</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 2 }}>DOGS payout to your TON wallet via admin review · up to 24 hours</div>
          </div>

          <label htmlFor="withdraw-usdt-address" style={{ display: 'block', margin: '0 2px 5px', color: 'rgba(255,255,255,0.68)', fontSize: 12, fontWeight: 750 }}>2 · DOGS payout address</label>
          <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
            <input id="withdraw-usdt-address" className="withdraw-input" type="text" autoComplete="off" spellCheck={false} value={walletAddress} onChange={event => { setWalletAddress(event.target.value); setWalletAddressDirty(true); }} placeholder="Enter your TON wallet address" aria-label="TON wallet address" style={{ flex: 1, minWidth: 0, height: 40, boxSizing: 'border-box', padding: '0 12px', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, outline: 'none', background: '#1E2A36', color: '#fff', fontSize: 12 }} />
            <button type="button" onClick={() => saveWallet.mutate()} disabled={!canSaveWallet} style={{ flexShrink: 0, height: 40, padding: '0 14px', border: 0, borderRadius: 999, background: canSaveWallet ? 'linear-gradient(90deg, #25527C, #326B9C)' : 'rgba(255,255,255,0.08)', color: canSaveWallet ? '#fff' : 'rgba(255,255,255,0.38)', fontSize: 11, fontWeight: 850, cursor: canSaveWallet ? 'pointer' : 'not-allowed' }}>{saveWallet.isPending ? 'Saving…' : 'Save'}</button>
          </div>
          {!validWalletAddress && <p style={{ margin: '0 2px 10px', color: '#E9B64D', fontSize: 10 }}>Add your DOGS address before withdrawing. It will be sent to the payout admin.</p>}

          {secondaryAccountBlocked && <div role="alert" style={{ padding: '9px 11px', marginBottom: 10, borderRadius: 12, border: '1px solid rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.1)', color: '#fee2e2', fontSize: 11, lineHeight: 1.4 }}>This is not your active account. Your original account is <b>{user?.primaryAccountName || 'the first account created on this device'}</b>. Withdrawals are disabled here.</div>}

          <label htmlFor="withdraw-amount-usd" style={{ display: 'block', margin: '10px 2px 5px', color: 'rgba(255,255,255,0.68)', fontSize: 12, fontWeight: 750 }}>3 · DOGS amount</label>
          <input id="withdraw-amount-usd" className="withdraw-input" type="number" inputMode="decimal" min={minimumUsd} max={availableUsd} step="0.0001" value={amountUsd} onChange={event => setAmountUsd(event.target.value)} placeholder="Enter the amount" style={{ width: '100%', height: 40, boxSizing: 'border-box', padding: '0 12px', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, outline: 'none', background: '#1E2A36', color: '#fff', fontSize: 13, fontVariantNumeric: 'tabular-nums' }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, margin: '9px 0' }}>
            {amountPresets.map(percent => <button key={percent} type="button" onClick={() => fillPercent(percent)} style={{ height: 34, border: border, borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#f5f6fa', fontSize: 12, fontWeight: 850 }}>{percent}%</button>)}
            <button type="button" onClick={() => setAmountUsd(availableUsd.toFixed(8))} style={{ height: 34, border: '1px solid rgba(85,168,232,0.38)', borderRadius: 999, background: 'linear-gradient(90deg, #25527C, #326B9C)', color: '#fff', fontSize: 12, fontWeight: 850 }}>All</button>
          </div>

          <section aria-label="Withdrawal details" style={{ display: 'grid', gap: 6, padding: '11px 12px', margin: '4px 0 10px', borderRadius: 16, background: 'rgba(0,0,0,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11 }}><span style={{ color: 'rgba(255,255,255,0.62)' }}>Withdrawal fee</span><b>{feePercent}%</b></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11 }}><span style={{ color: 'rgba(255,255,255,0.62)' }}>Minimum</span><b>{minimumUsd.toFixed(4)} DOGS</b></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11 }}><span style={{ color: 'rgba(255,255,255,0.62)' }}>Processing time</span><b>up to 24 hours</b></div>
            <div style={{ height: 1, margin: '2px 0', background: 'rgba(255,255,255,0.1)' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', fontSize: 13 }}><b>You will receive</b><b style={{ color: '#20D987', fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>{requestedUsd > 0 ? netUsd.toFixed(4) : '0.0000'} DOGS</b></div>
            {requestedUsd > 0 && <div style={{ color: 'rgba(255,255,255,0.42)', fontSize: 9, textAlign: 'right' }}>Requested: {requestedUsd.toFixed(4)} DOGS</div>}
          </section>

          {eligibilityLoading && <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.52)', fontSize: 10 }}>Checking withdrawal requirements…</p>}
          {!eligibilityLoading && eligibility?.canWithdraw === false && <p style={{ margin: '0 0 8px', color: '#E9B64D', fontSize: 10, lineHeight: 1.4 }}>Some withdrawal requirements are incomplete. The server will show the exact next step when you submit.</p>}
          {!eligibilityLoading && !eligibility && <p style={{ margin: '0 0 8px', color: '#fca5a5', fontSize: 10 }}>Could not check withdrawal requirements. Reopen this popup to retry.</p>}
          {eligibility && (eligibility.adRequirementEnabled || eligibility.taskRequirementEnabled || eligibility.inviteRequirementEnabled || eligibility.pendingWithdrawal) && <details style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.52)', fontSize: 10 }}><summary style={{ cursor: 'pointer' }}>Withdrawal requirements</summary><div style={{ display: 'grid', gap: 4, marginTop: 6 }}>{eligibility.adRequirementEnabled && <span>Ads: {eligibility.adsWatchedSinceLastWithdrawal}/{eligibility.requiredAds}</span>}{eligibility.taskRequirementEnabled && <span>Tasks: {eligibility.tasksCompleted}/{eligibility.requiredTasks}</span>}{eligibility.inviteRequirementEnabled && <span>Invites: {eligibility.friendsInvited}/{eligibility.requiredInvites}</span>}{eligibility.pendingWithdrawal && <span style={{ color: '#E9B64D' }}>A withdrawal is already awaiting admin processing.</span>}</div></details>}

          <button type="button" onClick={() => withdrawal.mutate()} disabled={!canSubmit} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', minHeight: 48, marginTop: 4, border: 0, borderRadius: 999, background: canSubmit ? 'linear-gradient(90deg, #25527C, #326B9C)' : 'rgba(255,255,255,0.15)', color: canSubmit ? '#fff' : 'rgba(255,255,255,0.45)', fontSize: 15, fontWeight: 900, cursor: canSubmit ? 'pointer' : 'not-allowed', boxShadow: canSubmit ? '0 7px 18px rgba(22,140,255,0.28)' : 'none' }}>{withdrawal.isPending ? <><Loader2 size={18} style={{ animation: 'withdraw-spin 1s linear infinite' }} />Submitting…</> : !validWalletAddress ? 'Add DOGS address' : requestedUsd < minimumUsd ? `Minimum ${minimumUsd.toFixed(4)}` : 'Withdraw'}</button>
          <style>{`@keyframes withdraw-spin { to { transform: rotate(360deg); } } .withdraw-input::placeholder{color:rgba(255,255,255,.42) !important;font-size:13px;opacity:1} input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}`}</style>
        </motion.div>
      </div>
    )}
  </AnimatePresence>, document.body);
}
