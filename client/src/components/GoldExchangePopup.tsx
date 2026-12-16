import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { showNotification } from '@/components/AppNotification';
import SwapSheet from '@/components/SwapSheet';
import { GEMS_PER_TON } from '@/lib/tonPriceService';

type Props = { open: boolean; onClose: () => void };

function numericValue(...values: unknown[]): number {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export default function GoldExchangePopup({ open, onClose }: Props) {
  const queryClient = useQueryClient();
  const { data: user } = useQuery<any>({
    queryKey: ['/api/auth/user'],
    enabled: open,
    retry: false,
    staleTime: 10_000,
  });
  const { data: priceData } = useQuery<{ price?: number }>({
    queryKey: ['/api/ton-price'],
    queryFn: async () => {
      const response = await fetch('/api/ton-price');
      if (!response.ok) throw new Error('TON price unavailable');
      return response.json();
    },
    enabled: open,
    staleTime: 15_000,
    retry: 1,
  });
  const { data: conversionStatus, refetch: refetchConversionStatus } = useQuery<{ limit: number; used: number; remaining: number }>({
    queryKey: ['/api/conversion-status'],
    queryFn: async () => {
      const response = await fetch('/api/conversion-status', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load exchange limit');
      return response.json();
    },
    enabled: open,
    staleTime: 10_000,
    retry: false,
  });

  const exchange = useMutation({
    mutationFn: async ({ amount }: { amount: number }) => {
      const response = await fetch('/api/convert-to-usd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ axnAmount: amount, convertTo: 'TON' }),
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
      } : old);
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
      queryClient.invalidateQueries({ queryKey: ['/api/user/stats'] });
      queryClient.invalidateQueries({ queryKey: ['/api/withdrawal-eligibility'] });
      void refetchConversionStatus();
      showNotification(`Exchanged ${Number(variables.amount).toLocaleString()} Gold for ${Number(data.convertedAmount).toFixed(4)} TON.`, 'success');
      onClose();
    },
    onError: (error: Error) => {
      void refetchConversionStatus();
      showNotification(error.message, 'error');
    },
  });

  const rawGoldBalance = numericValue(user?.balance, user?.balanceGold, user?.balance_gold, user?.gemBalance);
  const goldBalance = Math.max(0, Math.floor(rawGoldBalance));
  const tonPrice = Number(priceData?.price);
  const tonPriceUsd = Number.isFinite(tonPrice) && tonPrice > 0 ? tonPrice : null;
  const remaining = Math.max(0, Number(conversionStatus?.remaining ?? conversionStatus?.limit ?? 10));

  return (
    <SwapSheet
      open={open}
      onClose={onClose}
      balanceGold={goldBalance}
      tonPriceUsd={tonPriceUsd}
      exchangesRemaining={remaining}
      onSwap={(_convertTo, amount) => exchange.mutate({ amount })}
      isPending={exchange.isPending}
    />
  );
}
