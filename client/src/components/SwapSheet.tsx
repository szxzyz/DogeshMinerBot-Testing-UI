import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GEMS_PER_TON } from '@/lib/tonPriceService';
import { TonIcon } from '@/components/TonIcon';

export interface SwapSheetProps {
  open: boolean;
  onClose: () => void;
  balanceGold: number;
  tonPriceUsd: number | null;
  exchangesRemaining: number;
  onSwap: (convertTo: 'USD' | 'TON', amount: number) => void;
  isPending: boolean;
}

const card = 'rgba(255,255,255,0.045)';
const border = '1px solid rgba(255,255,255,0.09)';
const goldAmountPresets = [100_000, 500_000, 1_000_000];

export default function SwapSheet({ open, onClose, balanceGold, tonPriceUsd, exchangesRemaining, onSwap, isPending }: SwapSheetProps) {
  const [currency, setCurrency] = useState<'TON' | 'USD'>('TON');
  const [input, setInput] = useState('');

  useEffect(() => {
    if (open) setInput(String(balanceGold));
  }, [open, balanceGold]);

  const parsed = Math.max(0, Math.floor(Number(input.replace(/,/g, '')) || 0));
  const amount = Math.min(parsed, Math.floor(balanceGold));
  const tonAmount = amount / GEMS_PER_TON;
  const usdAmount = tonAmount * (tonPriceUsd ?? 0);
  const canExchange = amount > 0 && amount <= balanceGold && exchangesRemaining > 0 && !isPending && (currency === 'TON' || (tonPriceUsd !== null && tonPriceUsd > 0));
  const received = currency === 'TON'
    ? `${tonAmount.toFixed(4)} TON`
    : `$${usdAmount.toFixed(2)} USD`;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close exchange"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            style={{ position: 'fixed', inset: 0, zIndex: 1400, width: '100%', height: '100%', border: 0, background: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(5px)' }}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exchange-heading"
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            style={{ position: 'fixed', left: 0, right: 0, bottom: 0, margin: '0 auto', zIndex: 1401, width: 'min(100%, 520px)', maxHeight: '94dvh', overflowY: 'auto', boxSizing: 'border-box', padding: '0 20px max(24px, env(safe-area-inset-bottom, 0px))', border: border, borderBottom: 0, borderRadius: '30px 30px 0 0', background: '#1b1e27', color: '#fff', boxShadow: '0 -18px 55px rgba(0,0,0,0.45)' }}
          >
            <div style={{ width: 54, height: 6, borderRadius: 8, background: 'rgba(255,255,255,0.22)', margin: '14px auto 24px' }} />
            <h2 id="exchange-heading" style={{ margin: '0 0 8px', fontSize: 30, lineHeight: 1.08, letterSpacing: '-0.04em', fontWeight: 950 }}>Exchange coins</h2>
            <p style={{ margin: '0 0 22px', color: 'rgba(255,255,255,0.56)', fontSize: 15, lineHeight: 1.45 }}>
              Exchange Gold at 1,000,000 = 1 TON. USD is calculated from the live TON price.
            </p>

            <div role="tablist" aria-label="Exchange currency" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: 6, marginBottom: 16, borderRadius: 22, background: 'rgba(255,255,255,0.08)', border }}>
              {(['TON', 'USD'] as const).map((option) => {
                const selected = currency === option;
                return (
                  <button key={option} type="button" role="tab" aria-selected={selected} onClick={() => setCurrency(option)} style={{ minHeight: 52, border: 0, borderRadius: 17, background: selected ? '#fff' : 'transparent', color: selected ? '#16171d' : 'rgba(255,255,255,0.58)', fontSize: 17, fontWeight: 900 }}>
                    {option}
                  </button>
                );
              })}
            </div>

            <section style={{ padding: '18px 16px', marginBottom: 14, borderRadius: 27, background: 'linear-gradient(145deg, rgba(255,197,83,0.12), rgba(255,255,255,0.045) 72%)', border }}>
              <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.54)', fontSize: 13, fontWeight: 900, letterSpacing: '0.1em' }}>YOU GIVE, COINS</div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, margin: '10px 0 16px' }}>
                <img src="/assets/gem-icon.png" alt="Gold" style={{ width: 34, height: 34, objectFit: 'contain', flexShrink: 0 }} />
                <input aria-label="Gold amount to exchange" inputMode="numeric" type="number" min={0} max={balanceGold} step={1} value={input} onChange={(event) => setInput(event.target.value)} style={{ width: 'min(70%, 330px)', minWidth: 0, padding: 0, border: 0, outline: 0, background: 'transparent', color: '#fff', fontSize: 'clamp(30px, 9vw, 46px)', fontWeight: 950, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums', textAlign: 'center' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 7 }}>
                {[...goldAmountPresets, Math.floor(balanceGold)].map((preset, index) => {
                  const label = index === 3 ? 'All' : `${preset / 1000}K`.replace('1000K', '1M');
                  const selected = preset > 0 && amount === preset;
                  return <button key={`${index}-${preset}`} type="button" onClick={() => setInput(String(preset))} style={{ height: 52, padding: '0 4px', borderRadius: 17, border: selected ? '1px solid #f0bf4c' : border, background: selected ? 'rgba(240,191,76,0.13)' : 'rgba(255,255,255,0.05)', color: selected ? '#f4c85d' : '#fff', fontSize: 14, fontWeight: 850 }}>{label}</button>;
                })}
              </div>
              <div style={{ height: 1, margin: '17px 0 13px', borderTop: '1px dashed rgba(255,255,255,0.15)' }} />
              <div style={{ color: 'rgba(255,255,255,0.5)', textAlign: 'center', fontSize: 13, fontWeight: 900, letterSpacing: '0.1em' }}>YOU GET</div>
              <div aria-live="polite" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 7, color: '#f4c85d', fontSize: 'clamp(23px, 7vw, 34px)', fontWeight: 950, letterSpacing: '-0.035em', fontVariantNumeric: 'tabular-nums' }}>
                {currency === 'TON' ? <TonIcon size={29} /> : <span aria-hidden="true" style={{ color: '#68c598', fontSize: 24 }}>$</span>}
                <span>{received}</span>
              </div>
              {parsed > balanceGold && <p style={{ margin: '8px 0 0', color: '#fb7185', textAlign: 'center', fontSize: 12 }}>Amount is greater than your Gold balance.</p>}
            </section>

            <section aria-label="Exchange rate and limit" style={{ display: 'grid', gap: 11, padding: '15px 16px', marginBottom: 17, borderRadius: 22, background: 'rgba(0,0,0,0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>Rate</span><b>1,000,000 Gold = 1 TON</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>TON price (live)</span><b>{tonPriceUsd === null ? 'Loading…' : `$${tonPriceUsd.toFixed(3)}`}</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}><span style={{ color: 'rgba(255,255,255,0.58)' }}>Daily limit</span><b>{exchangesRemaining} of 10 exchanges left</b></div>
              {currency === 'TON' && <p style={{ margin: '2px 0 0', color: 'rgba(255,255,255,0.48)', fontSize: 11, lineHeight: 1.4 }}>Exchanged TON can only be used to create tasks in the app.</p>}
            </section>

            <button type="button" disabled={!canExchange} onClick={() => onSwap(currency, amount)} style={{ width: '100%', minHeight: 68, marginBottom: 12, border: 0, borderRadius: 999, background: canExchange ? '#fff' : 'rgba(255,255,255,0.18)', color: canExchange ? '#15161b' : 'rgba(255,255,255,0.4)', fontSize: 19, fontWeight: 950, cursor: canExchange ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {isPending && <Loader2 size={19} style={{ animation: 'spin 1s linear infinite' }} />}
              {exchangesRemaining <= 0 ? 'Daily limit reached' : 'Exchange'}
            </button>
            <button type="button" onClick={onClose} style={{ width: '100%', minHeight: 62, border: border, borderRadius: 999, background: 'rgba(255,255,255,0.04)', color: '#f3f4f6', fontSize: 18, fontWeight: 850 }}>Close</button>
            <style>{`@keyframes spin { to { transform: rotate(360deg) } } input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}`}</style>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
