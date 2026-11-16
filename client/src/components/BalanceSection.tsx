import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight } from 'lucide-react';
import { showNotification } from '@/components/AppNotification';
import SwapSheet from '@/components/SwapSheet';
import { GEMS_PER_TON } from '@/lib/tonPriceService';
import { TonIcon } from '@/components/TonIcon';

const balanceCardBackground = 'var(--giveaway-card-surface)';

function numericValue(...values: unknown[]): number {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export default function BalanceSection() {
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data: user } = useQuery<any>({
    queryKey: ['/api/auth/user'],
    retry: 3,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 5000),
    refetchOnMount: true,
    refetchInterval: 30_000,
    staleTime: 10_000,
  });
  const { data: priceData } = useQuery<{ price?: number }>({
    queryKey: ['/api/ton-price'],
    queryFn: async () => {
      const response = await fetch('/api/ton-price');
      if (!response.ok) throw new Error('TON price unavailable');
      return response.json();
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: 1,
  });
  const { data: conversionStatus, refetch: refetchConversionStatus } = useQuery<{ limit: number; used: number; remaining: number }>({
    queryKey: ['/api/conversion-status'],
    queryFn: async () => {
      const response = await fetch('/api/conversion-status', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load exchange limit');
      return response.json();
    },
    staleTime: 10_000,
    refetchInterval: 30_000,
    retry: false,
  });

  const exchange = useMutation({
    mutationFn: async ({ amount, convertTo }: { amount: number; convertTo: 'USD' | 'TON' }) => {
      const response = await fetch('/api/convert-to-usd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ axnAmount: amount, convertTo }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Could not exchange Gold');
      return data;
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(['/api/auth/user'], (old: any) => old ? {
        ...old,
        balance: String(data.newGoldBalance ?? data.newPowBalance ?? old.balance),
        ...(data.newTonBalance !== undefined ? { tonBalance: String(data.newTonBalance) } : {}),
        ...(data.newUsdBalance !== undefined ? { usdBalance: String(data.newUsdBalance) } : {}),
      } : old);
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      queryClient.invalidateQueries({ queryKey: ['/api/user/stats'] });
      void refetchConversionStatus();
      const amountReceived = variables.convertTo === 'TON' ? `${Number(data.convertedAmount).toFixed(4)} TON` : `$${Number(data.convertedAmount).toFixed(2)} USD`;
      showNotification(`Exchanged ${Number(variables.amount).toLocaleString()} Gold for ${amountReceived}.`, 'success');
      setExchangeOpen(false);
    },
    onError: (error: Error) => {
      void refetchConversionStatus();
      showNotification(error.message, 'error');
    },
  });

  const rawGoldBalance = numericValue(user?.balance, user?.balanceGold, user?.balance_gold, user?.gemBalance);
  const goldBalance = Math.max(0, Math.floor(rawGoldBalance));
  const tonEquivalent = goldBalance / GEMS_PER_TON;
  const tonBalance = Math.max(0, numericValue(user?.tonBalance));
  const usdBalance = Math.max(0, numericValue(user?.usdBalance));
  const tonPrice = Number(priceData?.price);
  const tonPriceUsd = Number.isFinite(tonPrice) && tonPrice > 0 ? tonPrice : null;
  const remaining = Math.max(0, Number(conversionStatus?.remaining ?? conversionStatus?.limit ?? 10));
  const hasUserData = Boolean(user);

  return (
    <>
      <section aria-label="Coin balance" style={{ marginBottom: 0 }}>
        <div style={{ position: 'relative', width: '100%', boxSizing: 'border-box', overflow: 'hidden', padding: 14, color: '#f7f7f9', background: balanceCardBackground, borderRadius: 18, boxShadow: '0 8px 22px rgba(0,0,0,0.25)' }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '0.02em', marginBottom: 8 }}>Coin balance</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 42 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
              <img src="/assets/gem-icon.png" alt="Gold" style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }} />
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, minWidth: 0 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#f6f7fb', fontSize: 25, fontWeight: 900, lineHeight: 1.12, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}>{goldBalance.toLocaleString()}</span>
                <span style={{ color: 'rgba(228,231,238,0.55)', fontSize: 11, fontWeight: 800, flexShrink: 0 }}>Gold</span>
              </div>
            </div>
            <button type="button" onClick={() => setExchangeOpen(true)} disabled={!hasUserData} aria-label="Exchange Gold" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, minWidth: 116, height: 42, padding: '0 14px', border: 0, borderRadius: 999, background: '#f7f8fa', color: '#191a20', fontSize: 14, fontWeight: 800, cursor: hasUserData ? 'pointer' : 'not-allowed', flexShrink: 0, opacity: hasUserData ? 1 : 0.65 }}>
              <ArrowLeftRight size={18} strokeWidth={2.2} aria-hidden="true" />Exchange
            </button>
          </div>
          <p style={{ margin: '8px 0 0', color: 'rgba(236,239,246,0.72)', fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>≈ {tonEquivalent.toFixed(4)} TON</p>
          <div style={{ height: 1, margin: '12px 0 9px', background: 'rgba(255,255,255,0.08)' }} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', minHeight: 48 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, padding: '2px 9px 2px 2px' }}>
              <TonIcon size={24} />
              <div style={{ minWidth: 0 }}>
                <div style={{ color: '#fff', fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1.15 }}>{tonBalance.toFixed(4)}</div>
                <div style={{ marginTop: 3, color: 'rgba(236,239,246,0.54)', fontSize: 11 }}>TON</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, padding: '2px 0 2px 12px', borderLeft: '1px solid rgba(255,255,255,0.08)' }}>
              <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 24, height: 24, flexShrink: 0, borderRadius: '50%', background: 'rgba(75,190,145,0.18)', color: '#70d2aa', fontSize: 17, fontWeight: 900 }}>$</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ color: '#fff', fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1.15 }}>{usdBalance.toFixed(4)}</div>
                <div style={{ marginTop: 3, color: 'rgba(236,239,246,0.54)', fontSize: 11 }}>USD</div>
              </div>
            </div>
          </div>
          {!hasUserData && <span aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>Loading balance</span>}
        </div>
      </section>

      <SwapSheet
        open={exchangeOpen}
        onClose={() => setExchangeOpen(false)}
        balanceGold={goldBalance}
        tonPriceUsd={tonPriceUsd}
        exchangesRemaining={remaining}
        onSwap={(convertTo, amount) => exchange.mutate({ convertTo, amount })}
        isPending={exchange.isPending}
      />
    </>
  );
}
