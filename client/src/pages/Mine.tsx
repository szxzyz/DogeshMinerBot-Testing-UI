import Layout from "@/components/Layout";
import GameFarmingSection from "@/components/GameFarmingSection";
import { FarmTopStats, SessionOverview, HowToMine, FarmTelemetry, BoosterEntryCard } from "@/components/FarmSections";

// Farm page (reference structure, UX_GAP_ANALYSIS §3): today stats on top,
// the real ad-claim card in the middle, then overview / how-to-earn /
// activity sections — all in Balance Dashboard style with real DOGS data.
export default function Mine() {
  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <FarmTopStats />
        <GameFarmingSection />
        <SessionOverview />
        <HowToMine />
        <FarmTelemetry />
        <BoosterEntryCard />
      </main>
    </Layout>
  );
}
