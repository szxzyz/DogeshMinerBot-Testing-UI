import { useQuery } from '@tanstack/react-query';
import Layout from "@/components/Layout";
import AutumnEventCard from "@/components/AutumnEventCard";
import DailyCheckinCard from "@/components/DailyCheckinCard";
import GiveawaysSection from "@/components/GiveawaysSection";
import BalanceSection from "@/components/BalanceSection";

export default function Home() {
  const { data: appSettings } = useQuery<any>({
    queryKey: ['/api/app-settings'],
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  return (
    <Layout>
      <main className="max-w-md mx-auto px-4 pt-2 pb-24 text-white space-y-4">
        <BalanceSection />
        {appSettings?.autumnEventEnabled === true && <AutumnEventCard />}
        <DailyCheckinCard />
        <GiveawaysSection />
      </main>
    </Layout>
  );
}
