import { useEffect, useState } from "react";
import PromoCodeInput from "@/components/PromoCodeInput";
import MiniGamesSection from "@/components/MiniGamesSection";

function getDailyResetCountdown() {
  const now = new Date();
  const minuteOfDay = now.getUTCHours() * 60 + now.getUTCMinutes();
  const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (minuteOfDay < 6 * 60 + 30) nextReset.setUTCHours(6, 30, 0, 0);
  else if (minuteOfDay < 18 * 60 + 30) nextReset.setUTCHours(18, 30, 0, 0);
  else {
    nextReset.setUTCDate(nextReset.getUTCDate() + 1);
    nextReset.setUTCHours(6, 30, 0, 0);
  }
  const secondsLeft = Math.max(0, Math.ceil((nextReset.getTime() - now.getTime()) / 1000));
  const hours = Math.floor(secondsLeft / 3600);
  const minutes = Math.floor((secondsLeft % 3600) / 60);
  const seconds = secondsLeft % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function Arcade() {
  const [resetCountdown, setResetCountdown] = useState(getDailyResetCountdown);

  useEffect(() => {
    const timer = window.setInterval(() => setResetCountdown(getDailyResetCountdown()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <main className="game-page mx-auto max-w-xl px-3 pb-28 pt-2 text-white">
      <header style={{ margin: "2px 4px 18px" }}>
        <h1 style={{ margin: 0, color: "#fff", fontSize: "clamp(27px, 7vw, 34px)", lineHeight: 1.02, fontWeight: 950, letterSpacing: "-0.05em" }}>
          Arcade rewards<br />
          <span style={{ background: "linear-gradient(90deg,#9657f5,#e143a7)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>The more you earn</span>
        </h1>
        <p style={{ display: "flex", alignItems: "center", gap: 7, margin: "8px 0 0", color: "rgba(235,232,242,0.68)", fontSize: 12, lineHeight: 1.4 }}>
          <span>Paid runs reset in</span>
          <time aria-label={`Paid game runs reset in ${resetCountdown} UTC`} style={{ color: "#e9d5ff", fontSize: 12, fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: "0.03em", fontFamily: "Roboto Mono, monospace" }}>{resetCountdown} UTC</time>
        </p>
      </header>
      <section aria-label="Promo code" style={{ marginBottom: 14 }}>
        <PromoCodeInput />
      </section>
      <MiniGamesSection />
    </main>
  );
}
