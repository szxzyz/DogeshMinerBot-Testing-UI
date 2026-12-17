import Layout from "@/components/Layout";
import GameFarmingSection from "@/components/GameFarmingSection";

export default function Mine() {
  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <GameFarmingSection />
      </main>
    </Layout>
  );
}
