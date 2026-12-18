import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, ChevronDown, ExternalLink } from "lucide-react";
import Layout from "@/components/Layout";
import { formatUserReward } from "@/lib/rewardFormat";

// Help & Info page (reference sections: About, Earning rules, Support & FAQ,
// Terms, Privacy). Values that can change (ad rewards, limits) are read from
// /api/app-settings instead of being hardcoded. Legal texts are concise
// plain-language summaries for this app — owner to replace with counsel text.
const labelStyle: React.CSSProperties = { fontSize: 11, letterSpacing: "0.16em", fontWeight: 850, color: "#9AA8B6" };
const cardStyle: React.CSSProperties = { boxShadow: "0 8px 22px rgba(0,0,0,0.25)", padding: "12px", marginBottom: 10 };

function Section({ id, title, children, defaultOpen }: { id: string; title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <section id={id} className="angular-page-card home-card-surface" style={{ ...cardStyle, scrollMarginTop: 12 }}>
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", color: "#fff", cursor: "pointer", padding: 0, textAlign: "left" }}>
        <span style={{ flex: 1, fontSize: 14.5, fontWeight: 900 }}>{title}</span>
        <ChevronDown size={17} color="#9AA8B6" style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
      </button>
      {open && <div style={{ marginTop: 10, color: "#9AA8B6", fontSize: 12.5, fontWeight: 600, lineHeight: 1.65 }}>{children}</div>}
    </section>
  );
}

export default function Help() {
  const [, setLocation] = useLocation();
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], retry: false, staleTime: 60_000 });
  const { data: config } = useQuery<any>({ queryKey: ["/api/config/app"], retry: false, staleTime: 5 * 60_000 });

  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (hash) {
      window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    }
  }, []);

  const perAd = Math.max(0, Number(appSettings?.adsgramRewardPerAd ?? 0));
  const dailyLimit = Math.max(0, Number(appSettings?.adsgramAdLimit ?? appSettings?.dailyAdLimit ?? 40));
  const minWithdrawal = Math.max(0, Number(appSettings?.minimumWithdrawalGRAM ?? 0.1));
  const supportLink = typeof config?.supportLink === "string" && config.supportLink.startsWith("http") ? config.supportLink : "";

  return (
    <Layout>
      <main className="max-w-md mx-auto min-h-full px-3 pt-2 pb-28 text-white">
        <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" aria-label="Go back" onClick={() => setLocation("/account")} className="angular-cut-control" style={{ width: 40, height: 40, border: 0, background: "#17212C", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft size={18} />
          </button>
          <span style={labelStyle}>HELP &amp; INFO</span>
        </header>

        <Section id="about" title="About" defaultOpen>
          This app lets you earn DOGS rewards by watching rewarded ads, completing daily tasks and inviting friends.
          Earnings are credited to your in-app DOGS balance and can be withdrawn once you meet the withdrawal
          requirements shown in the Wallet. TON is used only for deposits and task creation, never as an earning reward.
        </Section>

        <Section id="earning" title="How it works" defaultOpen>
          <p style={{ margin: "0 0 8px" }}>🔥 <strong style={{ color: "#fff" }}>Mine:</strong> Start a mining session from Home. It runs for 4 hours.</p>
          <p style={{ margin: "0 0 8px" }}>🔥 <strong style={{ color: "#fff" }}>Power:</strong> Every 1 GH earns 0.42 DOGS per hour.</p>
          <p style={{ margin: "0 0 8px" }}>🟢 <strong style={{ color: "#fff" }}>Invite:</strong> Every successful friend referral adds +1 GH.</p>
          <p style={{ margin: "0 0 8px" }}>🔔 <strong style={{ color: "#fff" }}>Bonus:</strong> Claim +0.5 GH every 24 hours.</p>
          <p style={{ margin: "0 0 8px" }}>💳 <strong style={{ color: "#fff" }}>Withdraw:</strong> Withdraw 500–1000 DOGS to your TON wallet with a 7% fee.</p>
          <p style={{ margin: "0 0 8px" }}>Rewarded ads pay <strong style={{ color: "#fff" }}>{formatUserReward(perAd)} DOGS</strong> per completed ad (admin-set, may vary by provider), up to <strong style={{ color: "#fff" }}>{dailyLimit} AdsGram ads per day</strong>.</p>
          <p style={{ margin: "0 0 8px" }}>Daily check-ins, tasks and referrals pay additional DOGS rewards set by the admin. Spin wins and booster bonuses are also credited in DOGS. Level-up and achievement rewards are one-time DOGS credits.</p>
          <p style={{ margin: 0 }}>Minimum withdrawal: <strong style={{ color: "#fff" }}>{formatUserReward(minWithdrawal)} DOGS</strong>, plus the ad/invite/task requirements checked in the Wallet before a payout request.</p>
        </Section>

        <Section id="faq" title="Support & FAQ">
          <p style={{ margin: "0 0 8px" }}><strong style={{ color: "#fff" }}>Why didn't my ad reward arrive?</strong><br />Rewards are credited only after the ad provider confirms completion. If the ad was closed early or the provider didn't confirm, no reward is paid — open a new ad from the Home page.</p>
          <p style={{ margin: "0 0 8px" }}><strong style={{ color: "#fff" }}>How do referrals work?</strong><br />Share your code from the Invite card. You earn when friends join and become active, per the rates in the Affiliates page.</p>
          <p style={{ margin: 0 }}><strong style={{ color: "#fff" }}>How do I change language?</strong><br />Account → Preferences → Language.</p>
          {supportLink && (
            <p style={{ margin: "12px 0 0" }}>
              <a href={supportLink} target="_blank" rel="noreferrer" style={{ color: "#55A8E8", fontWeight: 850, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                Contact support <ExternalLink size={13} />
              </a>
            </p>
          )}
        </Section>

        <Section id="terms" title="Terms & Conditions">
          <p style={{ margin: "0 0 8px" }}>Rewards are granted for genuine, completed actions only. Fraudulent activity, bots, VPN/proxy abuse or multiple accounts may result in rewards being revoked and the account being restricted.</p>
          <p style={{ margin: "0 0 8px" }}>Withdrawal requests are reviewed by an admin before payout. Payout details you save must belong to you; incorrect details may delay or prevent payment.</p>
          <p style={{ margin: 0 }}>Reward rates, limits and feature availability are set by the admin and may change. Completed actions are always credited at the rate active at completion time.</p>
        </Section>

        <Section id="privacy" title="Privacy Policy">
          <p style={{ margin: "0 0 8px" }}>We store your Telegram profile basics (name, username, photo), earning/withdrawal history and device signals used for fraud prevention. We do not sell personal data.</p>
          <p style={{ margin: 0 }}>Display name and photo overrides you set in Account are stored on our server and shown instead of your Telegram profile values. You can clear them any time by saving empty values in Edit Profile.</p>
        </Section>
      </main>
    </Layout>
  );
}
