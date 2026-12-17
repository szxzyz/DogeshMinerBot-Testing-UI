# Reference Map — Kaspa Mining App Screenshots → DogeshMinerBot

Source: 62 files in `/data/user/0/ai.antigem/cache/inline-media/` = 31 unique
screenshots (each uploaded twice). All 31 unique images were inspected.

> Detailed backend/UI plan for every remaining item below: see
> `PHASE3_PLAN.md` (planning only, awaiting approval — nothing implemented).
> Screenshot-by-screenshot UX gap analysis vs the current app, with the
> S1–S9 UX+backend roadmap: see `UX_GAP_ANALYSIS.md`.
> Progress: S1 (Home completion + header icons + offline toast) implemented
> 2026-12-17; S2–S9 pending per the roadmap.

## Currency / platform conflicts (read first)

- Reference currency is **KAS / INR** with Google Play purchases. Per the
  product rule, this app's earnings stay **USD only** (`usd_balance` column,
  exposed as `gramBalance`). New reference UI therefore shows **$ USD**.
  Real Kaspa network stats (difficulty, DAA, block race) and Google Play IAP
  have no backend in this Telegram Mini App and are **not faked** — see Status.
- Reference avatars/flags: this app stores no country per user and no avatar
  library; leaderboard uses real names + photo/initials, no flags.

## Screen inventory

| # | Screen (from screenshots) | Key features | Existing equivalent | Status |
|---|---|---|---|---|
| 1 | Home top | balance hero, eye toggle, today/earned/rank, Cloud Miner card + Open | `pages/Home.tsx`, `BalanceDashboard` | **Implemented** (`HomeReferenceHero`, real `/api/auth/user`+`/api/earnings`+leaderboard rank) |
| 2 | Home earning rate / per-session | KAS/day, cap, next session | Mine ad-claim (`GameFarmingSection`) | **Implemented (adapted)** — per-ad USD reward from app-settings, links to `/mine` |
| 3 | Kaspa network / on-chain / reward cut | live chain stats | none | **Blocked** — needs external Kaspa API; not faked |
| 4 | Streak / Spins / Tasks cards | 1-day streak, 1 spin ready, 5 tasks left | `StreakCard`, `DailyCheckinCard`, Mission | **Partial** — streak/tasks link to real pages; no spin backend in this fork |
| 5 | Live market chart | KAS/INR 24H chart, timeframes | none | **Blocked** — external price API; not faked |
| 6 | Market cap list | BTC/ETH/USDC/BNB INR prices | none | **Blocked** — external API; not faked |
| 7 | Quick actions grid | Mine/Rigs/Tasks/Wallet/Spin/Invite/Ranks/News | routes | **Implemented (subset)** — Mine/Tasks/Wallet/Invite/Ranks/Account, all real routes |
| 8 | Crypto news feed | headlines | none | **Blocked** — no news source configured |
| 9 | Level / achievements preview | XP ring, next unlock, 1 of 22 | `users.level` only, no XP | **Partial** — level/streak shown on Account; no XP/achievements backend |
| 10 | Leaderboard preview | top-3 + YOU card | removed in PR-GIGA | **Implemented** — new read-only `/api/leaderboard` |
| 11 | Invite & Earn + reward loop | code, copy/share, invites/earned/today | Affiliates page + referral system | **Implemented (existing)** — Affiliates unchanged; loop numbers map to ad reward settings on Mine |
| 12 | Boost banner + skyline art | CTA to boosters | none | **Blocked** — no booster-multiplier backend |
| 13 | Farm top | session live, accrued, block squares, hash/network/completes | Mine (ad claim) | **Partial** — visual theme applied to Mine; no session/hashing backend, not faked |
| 14 | Session overview | accruing pill, chart, week/total, history | `/api/earnings/chart` | **Partial** — Wallet page shows real earnings/withdrawals |
| 15 | Mission control (mining) | ring %, time remaining, hash rate, Stop mining | none (ad claim instead) | **Blocked** — no mining-session backend; Mine claim flow kept |
| 16 | Completes-at + notify toggle | timer, progress, notify switch | none | **Blocked** |
| 17 | Block Race Ledger | block countdown, share %, settled entries | none | **Blocked** — real chain data required |
| 18 | Boost cards / Tasks & streak / Telemetry | boosters/spin/power packs, chain telemetry | Mission/StreakCard | **Partial** — tasks/streak real; telemetry blocked |
| 19 | Boosters gauge + Ad Boosts | hash gauge, Surge 1.2×/Overdrive/Hyperdrive/All-day via ads | AdsGram ads (`/api/ads/watch`) give USD directly | **Partial** — ads are real via Mine/Home; multiplier boosts not implemented (would change reward math) |
| 20 | How boosters work | stacking rules | — | **Blocked** with #19 |
| 21 | Power Packs (Turbo/Burst/Omega) | % boosts, KAS/day, Get boost | none | **Blocked** — paid packs need payment backend decision |
| 22 | Shop / Rigs | free cloud miner, rig pills, Miners/Membership tabs | none | **Blocked** — rig purchases need payment backend |
| 23 | Mining plans list | rigs, TH/s, days, bonus %, INR price, Activate | TON deposit exists (`DepositPopup`) | **Blocked** — no plan/activation backend; prices not invented in USD |
| 24 | Forever plan detail + Active boosts | discount card, rig/speed/hash rows | none | **Blocked** |
| 25 | Membership (KS0 Ultra) + Remove Ads | duration pricing, perks, restore | none | **Blocked** — Google Play IAP only in reference |
| 26 | Wallet | balance card, Withdraw/Address/Market/History, session, earned-week | `/api/withdrawals`, `GameWithdrawPopup`, `DepositPopup` | **Implemented (adapted, USD)** — `/wallet` page; Market tile omitted (no price API) |
| 27 | Withdraw form | network, address save, amount %, request payout | `GameWithdrawPopup` | **Implemented (existing)** — payout currencies are the app's existing ones |
| 28 | Wallet tabs empty states | Activity/Rewards/Payouts | earnings + withdrawals APIs | **Implemented** — real lists, empty state copy adapted |
| 29 | Tasks | 2/5 done, daily login/ad/mining/spin/news tasks + amounts | Mission page, daily checkin | **Partial** — `/tasks` aliases real Mission page; reference KAS amounts not copied (USD settings govern) |
| 30 | Account | banner, avatar LV, ID chip, XP, Level/Streak/Balance, Premium | `/api/auth/user` | **Implemented (adapted)** — `/account`; XP/premium omitted (no backend) |
| 31 | Account lists / Preferences / Help | edit profile, level, achievements, history, notifications, referrals, spin, app lock, toggles, language, currency, about/support/terms/privacy, erase/delete/sign out | Affiliates, Wallet, Mission, language hook | **Partial** — rows link to real pages; local prefs only (reduce-motion, haptics stored locally); App Lock/XP/achievements/delete-account have no backend and are not faked |
| 32 | Leaderboard full | podium, More Miners 4–20, YOU bar | new endpoint | **Implemented** — `/leaderboard`, USD earned, no flags (no country data) |

## Existing-app audit (Phase 2)

- Frontend: React+Vite+Tailwind, wouter routes in `client/src/App.tsx`;
  pages: Home, Mine (tone-bucket farming card, ad-claim), Mission, Affiliates,
  Ambassador, SwagBux, Arcade, LivePayouts, Admin. `Layout` renders
  `GameHeader` + floating `BottomNav`.
- Backend: Express + Drizzle/Postgres (`server/routes.ts` ~14k lines).
  Relevant APIs: `/api/auth/user`, `/api/app-settings`, `/api/config/app`,
  `/api/ads/register-session`, `/api/ads/watch`, `/api/earnings`,
  `/api/earnings/chart`, `/api/withdrawals`, `/api/missions/status`,
  `/api/user/stats`. No leaderboard endpoint existed (removed pre-PR-GIGA).
- Money: `users.gramBalance` → `usd_balance` column; rewards credited
  server-side in USD amounts from admin settings. New UI shows `$`.

## Implementation status summary

Implemented this round: reference Home hero + quick actions, `/leaderboard`
(+backend), `/wallet`, `/account`, `/tasks` alias, 5-tab pill nav
(Home/Mine/Tasks/Wallet/Account), header avatar → Account.
All Phase-2 UI follows the app's existing Balance Dashboard design language
(`angular-page-card`/`home-card-surface` #17212C cards, `angular-cut-control`
pill buttons, #9AA8B6 labels, #25527C→#326B9C active gradient, amber #E9B64D
accents) — the initial teal reference theme was removed in favour of it.
Everything else above is explicitly blocked/partial with reasons — no fake
balances, buttons, chain stats, prices, or purchases were added.
