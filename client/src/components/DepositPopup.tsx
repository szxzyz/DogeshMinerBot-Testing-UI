import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Loader2, Wallet, XCircle } from 'lucide-react';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { useTonAddress, useTonConnectUI } from '@tonconnect/ui-react';
import { beginCell } from '@ton/core';
import { apiRequest } from '@/lib/queryClient';
import { TonIcon } from '@/components/TonIcon';

const TREASURY = 'UQCW9LwFkPRsLOVsGfl-65t9AJsfPXs8fTpDDEJL_RQhwPvJ';
const MIN_TON_AMOUNT = 0.1;
const AMOUNT_PRESETS = [0.5, 1, 5, 10];
type Props = { open?: boolean; onClose: () => void };
type Status = 'idle' | 'sending' | 'verifying' | 'success' | 'error';
const border = '1px solid rgba(255,255,255,0.09)';

function parseError(error: any, fallback: string) {
  return error?.message || fallback;
}

export default function DepositPopup({ open = true, onClose }: Props) {
  const [tonConnectUI] = useTonConnectUI();
  const connectedAddress = useTonAddress();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('1');
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('');
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], retry: false, staleTime: 15_000 });
  const bonusPercent = Math.max(0, Number(appSettings?.tonDepositBonusPercent) || 0);

  const buyTon = async () => {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt < MIN_TON_AMOUNT) {
      setStatus('error');
      setMessage(`Minimum deposit is ${MIN_TON_AMOUNT} TON.`);
      return;
    }
    if (status === 'sending' || status === 'verifying' || status === 'success') return;

    if (!connectedAddress) {
      try {
        await tonConnectUI.openModal();
      } catch (error: any) {
        setStatus('error');
        setMessage(parseError(error, 'Please connect your TON wallet first.'));
      }
      return;
    }

    try {
      setStatus('sending');
      setMessage('');
      const intentResponse = await fetch('/api/ton/deposit/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ amount: amt }),
      });
      const intent = await intentResponse.json();
      if (!intentResponse.ok || !intent?.depositId || !intent?.memo) {
        throw new Error(intent?.message || 'Could not create a deposit request.');
      }

      const nanotons = BigInt(Math.round(amt * 1_000_000_000));
      const payload = beginCell()
        .storeUint(0, 32)
        .storeStringTail(intent.memo)
        .endCell()
        .toBoc()
        .toString('base64');
      await tonConnectUI.sendTransaction({
        validUntil: Math.floor(Date.now() / 1000) + 600,
        messages: [{ address: TREASURY, amount: nanotons.toString(), payload }],
      });

      setStatus('verifying');
      const response = await fetch('/api/ton/deposit/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ depositId: intent.depositId }),
      });
      const data = await response.json();
      if (data.success) {
        setStatus('success');
        setMessage(`Deposit successful! ${Number(data.creditedAmount ?? amt).toFixed(4)} TON credited${Number(data.bonusAmount) > 0 ? ` (includes ${Number(data.bonusAmount).toFixed(4)} TON bonus)` : ''}.`);
        queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
        queryClient.invalidateQueries({ queryKey: ['/api/user/stats'] });
      } else if (data.pending) {
        setStatus('success');
        setMessage('Transaction sent! Balance will be credited within about 5 minutes.');
        queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      } else {
        setStatus('error');
        setMessage(data.message || 'Verification failed. Deposit will be credited soon.');
      }
    } catch (error: any) {
      if (error?.message?.includes('User rejected')) setStatus('idle');
      else {
        setStatus('error');
        setMessage(parseError(error, 'Payment failed. Please try again.'));
      }
    }
  };

  const busy = status === 'sending' || status === 'verifying';
  const amountNumber = Number(amount);
  const validAmount = Number.isFinite(amountNumber) && amountNumber >= MIN_TON_AMOUNT;
  const canPay = validAmount && !busy && status !== 'success';

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label="Close TON top-up"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { if (!busy) onClose(); }}
              style={{ position: 'fixed', inset: 0, zIndex: 3000, width: '100%', height: '100%', border: 0, background: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(5px)' }}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="deposit-heading"
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              className="angular-page-card"
              style={{ position: 'fixed', left: 0, right: 0, bottom: 0, margin: '0 auto', zIndex: 3001, width: 'min(100%, 430px)', maxHeight: '86dvh', overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box', padding: '0 16px max(16px, env(safe-area-inset-bottom, 0px))', border: border, borderBottom: 0, borderRadius: '26px 26px 0 0', background: '#1b1e27', color: '#fff', boxShadow: '0 -18px 55px rgba(0,0,0,0.45)' }}
            >
              <div style={{ width: 42, height: 4, borderRadius: 8, background: 'rgba(255,255,255,0.22)', margin: '10px auto 14px' }} />

              <header style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 4px 13px' }}>
                <span style={{ display: 'grid', placeItems: 'center', width: 48, height: 48, flexShrink: 0, borderRadius: '50%', background: '#0098ea' }}><TonIcon size={32} /></span>
                <div>
                  <h2 id="deposit-heading" style={{ margin: 0, fontSize: 24, lineHeight: 1.05, fontWeight: 950, letterSpacing: '-0.035em' }}>Top up TON</h2>
                  <p style={{ margin: '6px 0 0', color: 'rgba(255,255,255,0.56)', fontSize: 12, lineHeight: 1.4 }}>Transfer from any TON wallet. Credited automatically in ~5 minutes.</p>
                </div>
              </header>

              {bonusPercent > 0 && <div className="angular-cut-control" style={{ marginBottom: 10, padding: '10px 12px', borderRadius: 14, background: 'rgba(244,200,93,0.1)', color: '#FFC928', fontSize: 12, fontWeight: 850, textAlign: 'center' }}>Deposit bonus +{bonusPercent}% · bonus is added after verification</div>}
              <section aria-label="Deposit amount" className="angular-cut-control" style={{ padding: '12px 13px', marginBottom: 10, background: 'linear-gradient(145deg, rgba(107,33,168,0.18), rgba(255,255,255,0.045) 72%)', border: '1px solid rgba(216,180,254,0.24)' }}>
                <label htmlFor="deposit-ton-amount" style={{ display: 'block', textAlign: 'center', color: 'rgba(255,255,255,0.55)', fontSize: 11, fontWeight: 900, letterSpacing: '0.1em' }}>AMOUNT, TON</label>
                <input
                  id="deposit-ton-amount"
                  className="angular-cut-control"
                  aria-label="Deposit amount in TON"
                  type="number"
                  inputMode="decimal"
                  min={MIN_TON_AMOUNT}
                  step="0.1"
                  value={amount}
                  placeholder="Enter TON amount"
                  onChange={event => { setAmount(event.target.value); setStatus('idle'); setMessage(''); }}
                  disabled={busy || status === 'success'}
                  style={{ display: 'block', width: '100%', height: 42, boxSizing: 'border-box', border: '1px solid rgba(216,180,254,0.18)', outline: 0, background: '#2B2B2B', color: '#fff', fontSize: 14, fontWeight: 700, textAlign: 'center', fontVariantNumeric: 'tabular-nums', clipPath: 'polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)' }}
                />
                <div role="group" aria-label="Quick deposit amount" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', padding: 3, gap: 3, marginTop: 8, background: 'rgba(13,13,26,0.72)', border: '1px solid rgba(216,180,254,0.28)' }}>
                  {AMOUNT_PRESETS.map(preset => {
                    const selected = Number(amount) === preset;
                    return <button key={preset} className="angular-cut-control" type="button" aria-pressed={selected} disabled={busy || status === 'success'} onClick={() => { setAmount(String(preset)); setStatus('idle'); setMessage(''); }} style={{ minHeight: 36, padding: '0 4px', border: selected ? '1px solid rgba(216,180,254,0.38)' : 0, background: selected ? 'linear-gradient(90deg, #4936D5, #5B48E8)' : 'transparent', color: selected ? '#fff' : 'rgba(216,180,254,0.8)', fontSize: 13, fontWeight: 850 }}>{preset} TON</button>;
                  })}
                </div>
              </section>

              {busy && <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#d8b4fe', fontSize: 12, fontWeight: 700, margin: '0 0 8px' }}><Loader2 size={15} style={{ animation: 'deposit-spin 1s linear infinite' }} />{status === 'sending' ? 'Opening wallet…' : 'Verifying on blockchain…'}</div>}
              {status === 'success' && <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', color: '#20D987', fontSize: 12, fontWeight: 700 }}><CheckCircle2 size={17} style={{ color: '#4ade80' }} />{message}</div>}
              {status === 'error' && <div role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, margin: '0 0 8px', color: '#f87171', fontSize: 12, lineHeight: 1.4 }}><XCircle size={17} style={{ flexShrink: 0 }} />{message}</div>}

              <button className="angular-cut-control" type="button" onClick={buyTon} disabled={!canPay} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, width: '100%', height: 50, marginBottom: 8, border: 0, borderRadius: 999, background: canPay ? '#fff' : 'rgba(255,255,255,0.18)', color: canPay ? '#16171d' : 'rgba(255,255,255,0.4)', fontSize: 16, fontWeight: 900, cursor: canPay ? 'pointer' : 'not-allowed' }}>
                {busy ? <Loader2 size={20} style={{ animation: 'deposit-spin 1s linear infinite' }} /> : <Wallet size={21} />}
                {status === 'success' ? 'Paid' : 'Pay with wallet'}
              </button>
              <p style={{ margin: '0 0 10px', color: 'rgba(255,255,255,0.48)', fontSize: 11, lineHeight: 1.45 }}>Minimum deposit: <b style={{ color: 'rgba(255,255,255,0.75)' }}>{MIN_TON_AMOUNT} TON</b>. Tonkeeper, MyTonWallet, Telegram Wallet and other TON wallets are supported.</p>
              <button className="angular-cut-control" type="button" onClick={() => { if (!busy) onClose(); }} disabled={busy} style={{ width: '100%', height: 50, border, borderRadius: 999, background: 'rgba(255,255,255,0.04)', color: '#FFFFFF', fontSize: 15, fontWeight: 850, opacity: busy ? 0.5 : 1 }}>Close</button>
              <style>{`@keyframes deposit-spin { to { transform: rotate(360deg); } } #deposit-ton-amount::placeholder{color:#20D987 !important;font-size:14px;opacity:1} input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}`}</style>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
