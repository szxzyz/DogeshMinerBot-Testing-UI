import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Wallet } from 'lucide-react';
import { useTonAddress, useTonConnectUI } from '@tonconnect/ui-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { showNotification } from '@/components/AppNotification';

type Props = { open: boolean; onClose: () => void; userBalance: number };
const border = '1px solid rgba(255,255,255,0.09)';
const amountPresets = [25, 50, 75];

export default function GameWithdrawPopup({ open, onClose, userBalance }: Props) {
  const queryClient = useQueryClient();
  const [amountGold, setAmountGold] = useState('');
  const connectedAddress = useTonAddress();
  const [tonConnectUI] = useTonConnectUI();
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
    setAmountGold('');
  }, [open]);

  useEffect(() => {
    if (!open || walletAddressDirty) return;
    setWalletAddress(user?.payoutWalletAddress || connectedAddress || '');
  }, [open, connectedAddress, user?.payoutWalletAddress, walletAddressDirty]);

  const savedAddress = user?.payoutWalletAddress || '';
  const minimumUsd = Math.max(0.0001, Number(settings?.minimumWithdrawalUSD || 1.00));
  const feePercent = Math.max(0, Math.min(100, Number(settings?.withdrawalFeeUSD ?? 3)));
  const secondaryAccountBlocked = Boolean(user?.secondaryAccountBlocked);
  const availableUsd = Math.max(0, Number(user?.usdBalance || 0));
  const requestedUsd = Number(amountGold) || 0;
  const netUsd = requestedUsd * (1 - feePercent / 100);
  const persistPayoutAddress = async (address: string) => {
    const response = await apiRequest('PATCH', '/api/wallet/payout', { currency: 'TON', address });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Could not save TON wallet address');
    queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
    return result;
  };
  const saveWallet = useMutation({
    mutationFn: () => persistPayoutAddress(walletAddress.trim()),
    onSuccess: () => showNotification('TON wallet address saved successfully', 'success'),
    onError: (error: any) => showNotification(error.message || 'Could not save TON wallet address', 'error'),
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
      showNotification('USD withdrawal request sent to admin', 'success');
      onClose();
    },
    onError: (error: any) => showNotification(error.message || 'Could not create withdrawal request', 'error'),
  });
  const normalizedWalletAddress = walletAddress.trim();
  const canSaveWallet = normalizedWalletAddress.length >= 8 && normalizedWalletAddress.length <= 180 && normalizedWalletAddress !== savedAddress && !saveWallet.isPending && !withdrawal.isPending;
  const canSubmit = !secondaryAccountBlocked && Number.isFinite(requestedUsd) && requestedUsd >= minimumUsd && requestedUsd <= availableUsd && !withdrawal.isPending;

  const fillPercent = (percent: number) => setAmountGold((availableUsd * percent / 100).toFixed(8));
  const takeFromWallet = async () => {
    try {
      await tonConnectUI.openModal();
    } catch (error: any) {
      showNotification(error?.message || 'Could not open TON wallet connection', 'error');
    }
  };
  const remaining = Math.max(0, availableUsd - requestedUsd);

  return createPortal(<AnimatePresence>
      {open && (
        <>
          <motion.button type="button" aria-label="Close withdrawal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 2000, width: '100%', height: '100%', border: 0, background: 'rgba(0,0,0,0.52)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }} />
          <motion.div className="angular-page-card" role="dialog" aria-modal="true" aria-labelledby="withdraw-heading" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }} style={{ position: 'fixed', left: 0, right: 0, bottom: 0, margin: '0 auto', zIndex: 2001, width: 'min(100%, 430px)', maxHeight: '86dvh', overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box', padding: '0 16px max(16px, env(safe-area-inset-bottom, 0px))', border: border, borderBottom: 0, borderRadius: '26px 26px 0 0', background: '#1b1e27', color: '#fff', boxShadow: '0 -18px 55px rgba(0,0,0,0.45)' }} onClick={event => event.stopPropagation()}>
            <div style={{ width: 42, height: 4, borderRadius: 8, background: 'rgba(255,255,255,0.22)', margin: '10px auto 14px' }} />
            <header style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 4px 14px' }}>
              <span style={{ display: 'grid', placeItems: 'center', width: 48, height: 48, flexShrink: 0, borderRadius: '50%', background: '#0098ea' }}><span style={{ fontSize: 22, fontWeight: 900 }}>$</span></span>
              <div>
                <h2 id="withdraw-heading" style={{ margin: 0, fontSize: 24, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.035em' }}>Withdraw USD</h2>
                <p style={{ margin: '6px 0 0', color: 'rgba(255,255,255,0.56)', fontSize: 13 }}>Available: <b style={{ color: '#fff' }}>${availableUsd.toFixed(4)} USD</b></p>
              </div>
            </header>

            {secondaryAccountBlocked && <div role="alert" style={{ padding: '9px 11px', marginBottom: 10, borderRadius: 12, border: '1px solid rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.1)', color: '#fee2e2', fontSize: 11, lineHeight: 1.4 }}>This is not your active account. Your original account is <b>{user?.primaryAccountName || 'the first account created on this device'}</b>. Withdrawals are disabled here.</div>}


            <label htmlFor="withdraw-amount-usd" style={{ display: 'block', margin: '0 4px 6px', color: 'rgba(255,255,255,0.58)', fontSize: 13, fontWeight: 750 }}>Amount (USD)</label>
            <input id="withdraw-amount-usd" className="withdraw-input" type="number" inputMode="decimal" min={minimumUsd} max={availableUsd} step="0.0001" value={amountGold} onChange={event => setAmountGold(event.target.value)} placeholder="Enter USD amount" style={{ width: '100%', height: 40, boxSizing: 'border-box', padding: '0 14px', borderRadius: 18, border, outline: 'none', background: 'rgba(0,0,0,0.22)', color: '#fff', fontSize: 14, fontVariantNumeric: 'tabular-nums' }} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, margin: '10px 0' }}>
              {amountPresets.map(percent => <button className="angular-cut-control" key={percent} type="button" onClick={() => fillPercent(percent)} style={{ height: 40, borderRadius: 12, border: border, background: 'rgba(255,255,255,0.05)', color: '#f5f6fa', fontSize: 13, fontWeight: 850 }}>{percent}%</button>)}
              <button className="angular-cut-control" type="button" onClick={() => setAmountGold(availableUsd.toFixed(8))} style={{ height: 40, borderRadius: 12, border: '1px solid #f0bf4c', background: 'rgba(240,191,76,0.13)', color: '#f4c85d', fontSize: 13, fontWeight: 850 }}>All</button>
            </div>

            <section aria-label="Withdrawal details" style={{ display: 'grid', gap: 7, padding: '11px 13px', margin: '4px 0 12px', borderRadius: 17, background: 'rgba(0,0,0,0.22)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>Withdrawal fee</span><b>{feePercent}%</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>Minimum</span><b>${minimumUsd.toFixed(4)} USD</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>Processing time</span><b>up to 24 hours</b></div>
              <div style={{ height: 1, margin: '2px 0', background: 'rgba(255,255,255,0.1)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', fontSize: 14 }}><b>You will receive</b><b style={{ color: '#6ee7b7', fontSize: 17, fontVariantNumeric: 'tabular-nums' }}>${requestedUsd > 0 ? netUsd.toFixed(4) : '0.0000'} USD</b></div>
              {requestedUsd > 0 && <div style={{ color: 'rgba(255,255,255,0.38)', fontSize: 10, textAlign: 'right' }}>Requested: {requestedUsd.toFixed(4)} USD · Remaining: ${remaining.toFixed(4)} USD</div>}
            </section>

            {eligibilityLoading && <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.46)', fontSize: 10 }}>Checking withdrawal requirements…</p>}
            {!eligibilityLoading && eligibility?.canWithdraw === false && <p style={{ margin: '0 0 8px', color: '#fcd34d', fontSize: 10, lineHeight: 1.4 }}>Some withdrawal requirements are incomplete. The server will show the exact next step when you submit.</p>}
            {!eligibilityLoading && !eligibility && <p style={{ margin: '0 0 8px', color: '#fca5a5', fontSize: 10 }}>Could not check withdrawal requirements. Reopen this popup to retry.</p>}
            {eligibility && (eligibility.adRequirementEnabled || eligibility.taskRequirementEnabled || eligibility.inviteRequirementEnabled || eligibility.pendingWithdrawal) && <details style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.48)', fontSize: 10 }}><summary style={{ cursor: 'pointer' }}>Withdrawal requirements</summary><div style={{ display: 'grid', gap: 4, marginTop: 6 }}>{eligibility.adRequirementEnabled && <span>Ads: {eligibility.adsWatchedSinceLastWithdrawal}/{eligibility.requiredAds}</span>}{eligibility.taskRequirementEnabled && <span>Tasks: {eligibility.tasksCompleted}/{eligibility.requiredTasks}</span>}{eligibility.inviteRequirementEnabled && <span>Invites: {eligibility.friendsInvited}/{eligibility.requiredInvites}</span>}{eligibility.pendingWithdrawal && <span style={{ color: '#fcd34d' }}>A withdrawal is already awaiting admin processing.</span>}</div></details>}

            <button className="angular-cut-control" type="button" onClick={() => withdrawal.mutate()} disabled={!canSubmit} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', height: 50, marginBottom: 8, border: 0, borderRadius: 999, background: canSubmit ? '#fff' : 'rgba(255,255,255,0.42)', color: canSubmit ? '#15161b' : 'rgba(0,0,0,0.7)', fontSize: 15, fontWeight: 900, cursor: canSubmit ? 'pointer' : 'not-allowed' }}>{withdrawal.isPending ? <Loader2 size={18} style={{ animation: 'withdraw-spin 1s linear infinite' }} /> : requestedUsd < minimumUsd ? `Minimum $${minimumUsd.toFixed(4)} USD` : 'Withdraw USD'}</button>
            <button className="angular-cut-control" type="button" onClick={onClose} style={{ width: '100%', height: 50, border, borderRadius: 999, background: 'rgba(255,255,255,0.04)', color: '#f3f4f6', fontSize: 15, fontWeight: 850 }}>Close</button>
            <style>{`@keyframes withdraw-spin { to { transform: rotate(360deg); } } .withdraw-input::placeholder{color:#6ee7b7 !important;font-size:14px;opacity:1} input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}`}</style>
          </motion.div>
        </>
      )}
    </AnimatePresence>, document.body);
}
