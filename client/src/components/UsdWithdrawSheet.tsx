import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { showNotification } from '@/components/AppNotification';

interface Props {
  open: boolean;
  onClose: () => void;
  onSetWallet: () => void;
}

export default function UsdWithdrawSheet({ open, onClose, onSetWallet }: Props) {
  const [amount, setAmount] = useState('');
  const queryClient = useQueryClient();
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], retry: false });
  const { data: settings } = useQuery<any>({ queryKey: ['/api/app-settings'], retry: false });
  const balance = Math.max(0, Number(user?.usdBalance || 0));
  const minAmount = Math.max(0, Number(settings?.minimumWithdrawAmount ?? settings?.minimumWithdrawalUSD ?? 0.2));
  const maxAmount = Math.max(minAmount, Number(settings?.maximumWithdrawAmount ?? 0.5));

  useEffect(() => {
    if (open) setAmount(Math.min(balance, maxAmount).toFixed(2));
  }, [open, balance, maxAmount]);

  const withdrawal = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/withdrawals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ method: 'USDT', amount: Number(amount) }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Could not submit withdrawal request');
      return data;
    },
    onSuccess: () => {
      showNotification('USD withdrawal request submitted for review.', 'success');
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      queryClient.invalidateQueries({ queryKey: ['/api/withdrawals'] });
      onClose();
    },
    onError: (error: Error) => showNotification(error.message, 'error'),
  });

  const parsedAmount = Number(amount);
  const hasWallet = Boolean(user?.usdtWalletAddress);
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount >= minAmount && parsedAmount <= Math.min(balance, maxAmount);
  const canSubmit = hasWallet && validAmount && !withdrawal.isPending;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button type="button" aria-label="Close USD withdrawal" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: 'fixed', inset: 0, zIndex: 1450, border: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }} />
          <motion.section role="dialog" aria-modal="true" aria-labelledby="usd-withdraw-title" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }} style={{ position: 'fixed', zIndex: 1451, left: 0, right: 0, bottom: 0, margin: '0 auto', width: 'min(100%, 420px)', maxHeight: '82dvh', overflowY: 'auto', boxSizing: 'border-box', padding: '12px 16px max(16px, env(safe-area-inset-bottom, 0px))', border: '1px solid rgba(255,255,255,0.1)', borderBottom: 0, borderRadius: '24px 24px 0 0', background: '#171922', color: '#fff' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 }}>
              <h2 id="usd-withdraw-title" style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>Withdraw USD</h2>
              <button type="button" onClick={onClose} aria-label="Close" style={{ display: 'grid', placeItems: 'center', width: 34, height: 34, border: 0, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', color: '#fff' }}><X size={18} /></button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, padding: '11px 12px', borderRadius: 13, background: 'rgba(255,255,255,0.05)', fontSize: 13 }}><span style={{ color: 'rgba(255,255,255,0.56)' }}>Available USD</span><b>${balance.toFixed(2)}</b></div>
            <label htmlFor="usd-withdraw-amount" style={{ display: 'block', marginBottom: 6, color: 'rgba(255,255,255,0.62)', fontSize: 12, fontWeight: 700 }}>Amount to withdraw</label>
            <div style={{ position: 'relative', marginBottom: 7 }}>
              <span style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.6)', fontSize: 16 }}>$</span>
              <input id="usd-withdraw-amount" type="number" min={minAmount} max={Math.min(balance, maxAmount)} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} style={{ width: '100%', height: 46, boxSizing: 'border-box', padding: '0 12px 0 30px', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, outline: 'none', background: 'rgba(0,0,0,0.2)', color: '#fff', fontSize: 16, fontWeight: 750 }} />
            </div>
            <p style={{ margin: '0 0 13px', color: 'rgba(255,255,255,0.45)', fontSize: 11 }}>Requests are paid in USDT to your saved Optimism wallet after review. Minimum ${minAmount.toFixed(2)}; maximum ${maxAmount.toFixed(2)} per request.</p>
            {hasWallet ? (
              <div style={{ marginBottom: 13, padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.64)', fontSize: 11, overflowWrap: 'anywhere' }}>Wallet: {user.usdtWalletAddress}</div>
            ) : (
              <button type="button" onClick={onSetWallet} style={{ width: '100%', minHeight: 42, marginBottom: 13, border: '1px solid rgba(255,255,255,0.13)', borderRadius: 12, background: 'rgba(255,255,255,0.05)', color: '#fff', fontSize: 13, fontWeight: 800 }}>Set up USDT wallet</button>
            )}
            <button type="button" disabled={!canSubmit} onClick={() => withdrawal.mutate()} style={{ width: '100%', height: 48, border: 0, borderRadius: 999, background: canSubmit ? '#fff' : 'rgba(255,255,255,0.17)', color: canSubmit ? '#17181e' : 'rgba(255,255,255,0.42)', fontSize: 15, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {withdrawal.isPending && <Loader2 size={17} style={{ animation: 'usd-withdraw-spin 1s linear infinite' }} />}
              {withdrawal.isPending ? 'Submitting…' : 'Submit withdrawal'}
            </button>
            <style>{`@keyframes usd-withdraw-spin { to { transform: rotate(360deg) } } input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}`}</style>
          </motion.section>
        </>
      )}
    </AnimatePresence>
  );
}
