import { useQuery } from '@tanstack/react-query';
import Layout from "@/components/Layout";
import AutumnEventCard from "@/components/AutumnEventCard";
import DailyCheckinCard from "@/components/DailyCheckinCard";
import GiveawaysSection from "@/components/GiveawaysSection";
import PromoCodeInput from "@/components/PromoCodeInput";
import MissionDailyRewards from "@/components/MissionDailyRewards";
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
        <section style={{ marginBottom: 14 }} aria-label="Promo code">
          <h2 style={{ margin: "0 0 12px 4px", color: "#fff", fontSize: 27, lineHeight: 1.05, fontWeight: 950, letterSpacing: "-0.025em" }}>
            PROMO CODE
          </h2>
          <PromoCodeInput />
        </section>
        <section id="daily-task" style={{ scrollMarginTop: 18 }} aria-label="Daily Tasks">
          <h2 style={{ margin: "0 0 4px 4px", color: "#fff", fontSize: 24, fontWeight: 950, letterSpacing: "-0.02em" }}>
            DAILY TASKS
          </h2>
          <MissionDailyRewards />
        </section>
      </main>
    </Layout>
  );
}
