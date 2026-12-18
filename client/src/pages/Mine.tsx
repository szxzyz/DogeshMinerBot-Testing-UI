import Layout from "@/components/Layout";
import GameFarmingSection from "@/components/GameFarmingSection";
import { BoosterEntryCard } from "@/components/FarmSections";

// Farm page: the ad-claim card plus the optional Boosters shortcut.
// Today / Overview / How-to-earn / Activity sections were removed on request.
export default function Mine() {
  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <GameFarmingSection />
        <BoosterEntryCard />
      </main>
    </Layout>
  );
}
