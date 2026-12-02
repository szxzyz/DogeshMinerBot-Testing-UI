import Layout from '@/components/Layout';
import WithdrawHistorySection from '@/components/WithdrawHistorySection';
import BalanceDashboard from '@/components/BalanceDashboard';

export default function Withdraw() {
  return (
    <Layout>
      <main className="max-w-md mx-auto px-3 pt-2 pb-28 text-white">
        <BalanceDashboard />
        <WithdrawHistorySection />
      </main>
    </Layout>
  );
}
