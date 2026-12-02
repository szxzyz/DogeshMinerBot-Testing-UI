import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { showNotification } from '@/components/AppNotification';

type Props = { open: boolean; onClose: () => void; userBalance: number };
const border = '1px solid rgba(216,180,254,0.18)';
const amountPresets = [25, 50, 75];

export default function GameWithdrawPopup({ open, onClose, userBalance }: Props) {
  const queryClient = useQueryClient();
  const [amountGold, setAmountGold] = useState('');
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
    const savedUsdtAddress = user?.payoutCurrency?.toUpperCase() === 'USDT' ? user?.payoutWalletAddress : '';
    setWalletAddress(savedUsdtAddress || user?.usdtWalletAddress || '');
  }, [open, user?.payoutCurrency, user?.payoutWalletAddress, user?.usdtWalletAddress, walletAddressDirty]);

  const savedAddress = (user?.payoutCurrency?.toUpperCase() === 'USDT' ? user?.payoutWalletAddress : '') || user?.usdtWalletAddress || '';
  const minimumUsd = Math.max(0.0001, Number(settings?.minimumWithdrawalUSD || 1.00));
  const feePercent = Math.max(0, Math.min(100, Number(settings?.withdrawalFeeUSD ?? 3)));
  const secondaryAccountBlocked = Boolean(user?.secondaryAccountBlocked);
  const availableUsd = Math.max(0, Number(user?.usdBalance || 0));
  const requestedUsd = Number(amountGold) || 0;
  const netUsd = requestedUsd * (1 - feePercent / 100);
  const persistPayoutAddress = async (address: string) => {
    const response = await apiRequest('PATCH', '/api/wallet/payout', { currency: 'USDT', address });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Could not save USDT wallet address');
    queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
    return result;
  };
  const saveWallet = useMutation({
    mutationFn: () => persistPayoutAddress(walletAddress.trim()),
    onSuccess: () => showNotification('USDT wallet address saved successfully', 'success'),
    onError: (error: any) => showNotification(error.message || 'Could not save USDT wallet address', 'error'),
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
  const validWalletAddress = normalizedWalletAddress.length >= 8 && normalizedWalletAddress.length <= 180;
  const canSaveWallet = validWalletAddress && normalizedWalletAddress !== savedAddress && !saveWallet.isPending && !withdrawal.isPending;
  const canSubmit = !secondaryAccountBlocked && validWalletAddress && Number.isFinite(requestedUsd) && requestedUsd >= minimumUsd && requestedUsd <= availableUsd && !withdrawal.isPending;

  const fillPercent = (percent: number) => setAmountGold((availableUsd * percent / 100).toFixed(8));
  const remaining = Math.max(0, availableUsd - requestedUsd);

  return createPortal(<AnimatePresence>
      {open && (
        <>
          <motion.button type="button" aria-label="Close withdrawal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 2000, width: '100%', height: '100%', border: 0, background: 'rgba(0,0,0,0.52)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }} />
          <motion.div className="angular-page-card angular-page-card--compact" role="dialog" aria-modal="true" aria-labelledby="withdraw-heading" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }} style={{ position: 'fixed', left: 0, right: 0, bottom: 0, margin: '0 auto', zIndex: 2001, width: 'min(100%, 430px)', maxHeight: '82dvh', overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box', padding: '0 12px max(12px, env(safe-area-inset-bottom, 0px))', border: border, background: 'linear-gradient(155deg, #21172f, #171420 72%)', color: '#fff', boxShadow: '0 -18px 55px rgba(0,0,0,0.45)' }} onClick={event => event.stopPropagation()}>
            <div style={{ width: 36, height: 3, background: 'rgba(255,255,255,0.22)', margin: '8px auto 10px' }} />
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, margin: '0 2px 10px' }}>
              <div>
                <h2 id="withdraw-heading" style={{ margin: 0, fontSize: 20, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.035em' }}>Withdraw</h2>
                <p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,0.56)', fontSize: 12 }}>Available: <b style={{ color: '#fff' }}>${availableUsd.toFixed(4)} USD</b></p>
              </div>
            </header>

            <label htmlFor="withdraw-usdt-address" style={{ display: 'block', margin: '0 2px 5px', color: 'rgba(255,255,255,0.58)', fontSize: 12, fontWeight: 750 }}>USDT payout address</label>
            <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
              <input id="withdraw-usdt-address" className="angular-cut-control withdraw-input" type="text" autoComplete="off" spellCheck={false} value={walletAddress} onChange={event => { setWalletAddress(event.target.value); setWalletAddressDirty(true); }} placeholder="Enter the address" aria-label="USDT payout address" style={{ flex: 1, minWidth: 0, height: 38, boxSizing: 'border-box', padding: '0 10px', border: 0, outline: 'none', background: 'rgba(22,17,32,0.92)', color: '#fff', fontSize: 12 }} />
              <button className="angular-cut-control" type="button" onClick={() => saveWallet.mutate()} disabled={!canSaveWallet} style={{ flexShrink: 0, height: 38, padding: '0 10px', border: 0, background: canSaveWallet ? 'linear-gradient(95deg, #8b42e8, #ce3f9f)' : 'rgba(255,255,255,0.04)', color: canSaveWallet ? '#fff' : 'rgba(255,255,255,0.35)', fontSize: 11, fontWeight: 850, cursor: canSaveWallet ? 'pointer' : 'not-allowed' }}>{saveWallet.isPending ? 'Saving…' : 'Save'}</button>
            </div>
            {!validWalletAddress && <p style={{ margin: '0 2px 9px', color: '#fcd34d', fontSize: 10 }}>Add your USDT address before withdrawing. It will be sent to the payout admin.</p>}

            {secondaryAccountBlocked && <div role="alert" style={{ padding: '9px 11px', marginBottom: 10, borderRadius: 12, border: '1px solid rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.1)', color: '#fee2e2', fontSize: 11, lineHeight: 1.4 }}>This is not your active account. Your original account is <b>{user?.primaryAccountName || 'the first account created on this device'}</b>. Withdrawals are disabled here.</div>}


            <label htmlFor="withdraw-amount-usd" style={{ display: 'block', margin: '0 2px 5px', color: 'rgba(255,255,255,0.58)', fontSize: 12, fontWeight: 750 }}>Amount</label>
            <input id="withdraw-amount-usd" className="angular-cut-control withdraw-input" type="number" inputMode="decimal" min={minimumUsd} max={availableUsd} step="0.0001" value={amountGold} onChange={event => setAmountGold(event.target.value)} placeholder="Enter the amount" style={{ width: '100%', height: 38, boxSizing: 'border-box', padding: '0 12px', border: 0, outline: 'none', background: 'rgba(22,17,32,0.92)', color: '#fff', fontSize: 13, fontVariantNumeric: 'tabular-nums' }} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5, margin: '8px 0' }}>
              {amountPresets.map(percent => <button className="angular-cut-control" key={percent} type="button" onClick={() => fillPercent(percent)} style={{ height: 34, border: border, background: 'rgba(255,255,255,0.05)', color: '#f5f6fa', fontSize: 12, fontWeight: 850 }}>{percent}%</button>)}
              <button className="angular-cut-control" type="button" onClick={() => setAmountGold(availableUsd.toFixed(8))} style={{ height: 34, border: '1px solid rgba(216,180,254,0.38)', background: 'linear-gradient(95deg, #8b42e8, #ce3f9f)', color: '#fff', fontSize: 12, fontWeight: 850 }}>All</button>
            </div>

            <section aria-label="Withdrawal details" style={{ display: 'grid', gap: 5, padding: '9px 10px', margin: '3px 0 10px', background: 'linear-gradient(145deg, rgba(107,33,168,0.17), rgba(18,14,27,0.72))', border: '1px solid rgba(216,180,254,0.14)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>Withdrawal fee</span><b>{feePercent}%</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>Minimum</span><b>${minimumUsd.toFixed(4)} USD</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>Processing time</span><b>up to 24 hours</b></div>
              <div style={{ height: 1, margin: '2px 0', background: 'rgba(255,255,255,0.1)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', fontSize: 13 }}><b>You will receive</b><b style={{ color: '#6ee7b7', fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>${requestedUsd > 0 ? netUsd.toFixed(4) : '0.0000'} USD</b></div>
              {requestedUsd > 0 && <div style={{ color: 'rgba(255,255,255,0.38)', fontSize: 9, textAlign: 'right' }}>Requested: {requestedUsd.toFixed(4)} USD · Remaining: ${remaining.toFixed(4)} USD</div>}
            </section>

            {eligibilityLoading && <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.46)', fontSize: 10 }}>Checking withdrawal requirements…</p>}
            {!eligibilityLoading && eligibility?.canWithdraw === false && <p style={{ margin: '0 0 8px', color: '#fcd34d', fontSize: 10, lineHeight: 1.4 }}>Some withdrawal requirements are incomplete. The server will show the exact next step when you submit.</p>}
            {!eligibilityLoading && !eligibility && <p style={{ margin: '0 0 8px', color: '#fca5a5', fontSize: 10 }}>Could not check withdrawal requirements. Reopen this popup to retry.</p>}
            {eligibility && (eligibility.adRequirementEnabled || eligibility.taskRequirementEnabled || eligibility.inviteRequirementEnabled || eligibility.pendingWithdrawal) && <details style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.48)', fontSize: 10 }}><summary style={{ cursor: 'pointer' }}>Withdrawal requirements</summary><div style={{ display: 'grid', gap: 4, marginTop: 6 }}>{eligibility.adRequirementEnabled && <span>Ads: {eligibility.adsWatchedSinceLastWithdrawal}/{eligibility.requiredAds}</span>}{eligibility.taskRequirementEnabled && <span>Tasks: {eligibility.tasksCompleted}/{eligibility.requiredTasks}</span>}{eligibility.inviteRequirementEnabled && <span>Invites: {eligibility.friendsInvited}/{eligibility.requiredInvites}</span>}{eligibility.pendingWithdrawal && <span style={{ color: '#fcd34d' }}>A withdrawal is already awaiting admin processing.</span>}</div></details>}

            <button className="angular-cut-control" type="button" onClick={() => withdrawal.mutate()} disabled={!canSubmit} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', height: 42, marginBottom: 6, border: 0, background: canSubmit ? 'linear-gradient(95deg, #8b42e8, #ce3f9f)' : 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 13, fontWeight: 900, cursor: canSubmit ? 'pointer' : 'not-allowed', boxShadow: canSubmit ? '0 6px 16px rgba(139,66,232,0.28)' : 'none' }}>{withdrawal.isPending ? <Loader2 size={16} style={{ animation: 'withdraw-spin 1s linear infinite' }} /> : !validWalletAddress ? 'Add USDT address' : requestedUsd < minimumUsd ? `Minimum $${minimumUsd.toFixed(4)}` : 'Withdraw'}</button>
            <button className="angular-cut-control" type="button" onClick={onClose} style={{ width: '100%', height: 38, border, background: 'rgba(255,255,255,0.04)', color: '#f3f4f6', fontSize: 13, fontWeight: 850 }}>Close</button>
            <style>{`@keyframes withdraw-spin { to { transform: rotate(360deg); } } .withdraw-input::placeholder{color:rgba(255,255,255,.42) !important;font-size:13px;opacity:1} input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}`}</style>
          </motion.div>
        </>
      )}
    </AnimatePresence>, document.body);
}
