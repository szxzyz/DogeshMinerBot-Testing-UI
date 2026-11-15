import { useQuery } from '@tanstack/react-query';
import { Clock3, Receipt } from 'lucide-react';
import Layout from '@/components/Layout';
import BalanceSection from '@/components/BalanceSection';

export default function Account() {
  const { data, isLoading } = useQuery<{ withdrawals?: any[] }>({
    queryKey: ['/api/withdrawals'],
    retry: false,
  });
  const withdrawals = data?.withdrawals ?? [];

  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-3 bg-black min-h-full pb-[88px]">
        <BalanceSection />

        <section className="mt-6" aria-labelledby="account-history-heading">
          <div className="flex items-center gap-2 px-1 mb-3">
            <Clock3 className="w-5 h-5 text-white/80" aria-hidden="true" />
            <h1 id="account-history-heading" className="m-0 text-xl font-black text-white">History</h1>
          </div>

          {isLoading ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-center text-sm text-white/45">
              Loading history…
            </div>
          ) : withdrawals.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-center">
              <Receipt className="w-6 h-6 mx-auto mb-2 text-white/30" aria-hidden="true" />
              <p className="m-0 text-sm font-semibold text-white/55">No transactions yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {withdrawals.map((withdrawal: any) => (
                <article key={withdrawal.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-bold text-white">
                      {Math.round(Number(withdrawal.amount || 0) * 100000).toLocaleString()} Gold
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white/75">
                      {withdrawal.status || 'pending'}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-xs text-white/45">
                    <span>{withdrawal.method || 'TON withdrawal'}</span>
                    <time dateTime={withdrawal.createdAt}>
                      {withdrawal.createdAt ? new Date(withdrawal.createdAt).toLocaleDateString() : ''}
                    </time>
                  </div>
                  {withdrawal.adminNotes && (
                    <p className="mt-2 mb-0 rounded-lg bg-white/5 p-2 text-xs text-white/55">Note: {withdrawal.adminNotes}</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </Layout>
  );
}
