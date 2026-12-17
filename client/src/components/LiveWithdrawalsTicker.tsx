import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

type PublicPayout = { name?: string; amountUsd?: number; paidAt?: string; paymentNumber?: string };
type LivePayoutResponse = { success?: boolean; payouts?: PublicPayout[] };

export default function LiveWithdrawalsTicker() {
  const { data } = useQuery<LivePayoutResponse>({
    queryKey: ['/api/public/live-payouts', 'ticker'],
    queryFn: async () => {
      const response = await fetch('/api/public/live-payouts?hours=all&sort=newest', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load live payouts');
      return response.json();
    },
    retry: false,
    staleTime: 20_000,
    refetchInterval: 30_000,
    // Hold the previous strip while refetching: replacing it mid-animation
    // changes the track width and makes the scroll visibly jump.
    placeholderData: (previous) => previous,
  });
  const payouts = useMemo(
    () => (data?.payouts ?? []).slice(0, 5)
      .map((payout, index) => ({ ...payout, key: String(payout.paymentNumber ?? payout.paidAt ?? index) }))
      .filter((payout, index, list) => list.findIndex((entry) => entry.key === payout.key) === index),
    [data],
  );
  if (!payouts.length) return null;

  return <section className="live-withdrawals-ticker" aria-label="Latest live withdrawals">
    <div className="live-withdrawals-label"><span className="live-withdrawals-dot" /> <strong>LIVE</strong></div>
    <div className="live-withdrawals-window" aria-live="polite">
      <div className="live-withdrawals-track">
        {[0, 1].map((copy) => <div className="live-withdrawals-group" key={copy} aria-hidden={copy === 1 ? 'true' : undefined}>
          {payouts.map((payout) => <span className="live-withdrawal-item" key={`${copy}-${payout.key}`}>
            <span>{payout.name || 'User'}</span> withdrew <strong>+{(Number(payout.amountUsd) || 0).toFixed(4)} DOGS</strong>
            <i aria-hidden="true" />
          </span>)}
        </div>)}
      </div>
    </div>
  </section>;
}
