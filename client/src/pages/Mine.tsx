import Layout from "@/components/Layout";
import GameFarmingSection from "@/components/GameFarmingSection";

export default function Mine() {
  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-3 pb-24 text-white" style={{ background: "radial-gradient(120% 55% at 50% 0%, #123b31 0%, #05110e 62%)" }}>
        <GameFarmingSection />
      </main>
    </Layout>
  );
}
