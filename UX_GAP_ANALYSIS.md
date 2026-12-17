# UX Gap Analysis — 31 Reference Screenshots vs Current App

Date: 2026-12-17. Companion to `REFERENCE_MAP.md` (screen inventory) and
`PHASE3_PLAN.md` (backend/reward plan). **Planning only — no code changed.**

**Progress:** S1 implemented 2026-12-17 (header tasks/trophy icons + ready badge, offline toast, Home streak/tasks/today-ads/invite/leaderboard-preview/recent-activity/reward-loop sections, Farm tab label). S2 implemented 2026-12-17 (Farm page: today stats + ad-slot squares, claim card, session overview from earnings chart, how-to-earn stepper, activity/telemetry from real fields). S3 implemented 2026-12-17 (Tasks progress header + reset countdown + quick rows over Mission data). S4 implemented 2026-12-17 (Bonus Wheel page matching the additional reference screenshots: jackpot banner, animated wheel, credits/SPIN, prize table; `bonus_spins` table, admin settings with server-side caps, Home spins card, Tasks spin row, Account row). S5 implemented 2026-12-17 (Boosters page: state card, Ad Boosts/Power Packs tabs, fixed-bonus boost cards with server-counted progress from verified `ad_watch` earnings, 24h hold, `user_boosters` table, admin settings; Home/Farm entry cards when enabled). S6 implemented 2026-12-17 (XP lazy evaluation from lifetime counters with once-only level/achievement USD rewards, notifications centre + writers on spin/booster/level/achievement events, profile display-name/photo overrides with backend endpoint, Account completion incl. language/clear-cache/erase/sign-out, Help page, Home level card). S7 implemented 2026-12-17 (Shop page: hero/active-claims, Miners/Membership tabs, forever-plan card, plan catalogue with TON prices + USD/day accrual, purchase/claim engines with per-user/global caps, `user_plans` table, admin settings; Power Packs tab wired to catalogue purchases; reference 5-tab navigation Home/Farm/Shop/Boosters/Wallet; Account PREMIUM chip). S8 implemented 2026-12-17 (Wallet tiles Withdraw/Address/History/Deposit, today's-earnings row, earned-this-week chart, withdraw popup step labels 1·2·3 with existing validation unchanged). S9 implemented 2026-12-17 (server-proxied live stats: CoinGecko prices/chart, api.kaspa.org hashrate/blockreward/marketcap, Cointelegraph RSS — Home Live Market + Market Cap + Kaspa Network + News preview cards, Wallet Market tile/card, `/news` page; failures show "unavailable", never stale/fake values). **Roadmap S1–S9 complete**, with documented exceptions: Block Race Ledger deferred (needs chain polling + numeric TH/s on plans), Kaspa difficulty/next-cut omitted (public API has no difficulty endpoint — 404 verified), Tasks "Read Crypto News" dwell-reward row omitted (no dwell-verification backend; news is read-only), App Lock/Appearance/Delete Account deferred per PHASE3_PLAN §8.

Method: the 31 unique screenshots group into 9 reference pages/flows
(overlap = long pages captured in scroll fragments). Every visible section,
sub-section, card, tile, tab and CTA in them is listed below and compared
against the current app (routes in `client/src/App.tsx`, verified 2026-12-17).
Status key: **Done** = exists & functional · **Partial** = exists in another
form/place · **Missing** = not in the app · **Deferred** = needs the backend
slice named in `PHASE3_PLAN.md` first (never faked).

Design rule for all target UX: existing Balance Dashboard language
(`angular-page-card` #17212C cards, `angular-cut-control` pill buttons,
#9AA8B6 labels, blue-gradient active states, amber accents), USD display.

---

## 1. Global chrome

| Reference element | Current app | Status |
|---|---|---|
| Floating pill bottom nav: Home · Farm · Shop · Boosters · Wallet, active tab filled teal | Pill nav exists: Home · Mine · Tasks · Wallet · Account (`BottomNav.tsx`, dashboard surface var) | **Partial** — plan: adopt reference destinations when their pages exist (Mine→Farm page, add Shop/Boosters tabs in their slices); label decision D1 |
| Header: avatar (online dot) + page title + circular icon buttons (tasks w/ badge, trophy) | `GameHeader`: payouts button, GRAM balance pill (non-home), avatar→Account, reset-timer banner | **Partial** — plan (Slice S1): tasks icon w/ real ready-count badge → `/tasks`; trophy → `/leaderboard`; keep balance pill + reset banner |
| "No internet connection · Retry" toast | Not implemented | **Missing (easy)** — `navigator.onLine` + `online/offline` listener toast; Slice S1 |
| Teal/mint gradient hero surfaces, dark green-black page bg | Dashboard black + #17212C cards | **Adapted by design rule** — features kept, theme replaced (Phase 2) |
| KAS amounts, ₹ equivalents | USD only (rule) | **Adapted** — $ values from existing USD settings/APIs |

## 2. Home (long scroll page)

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| Welcome-back chip + Total balance (eye toggle) | `HomeReferenceHero` (balance $USD, eye toggle, name) | **Done** | — |
| Today / Earned / Rank stats row | Hero stats (today from `/api/earnings`, earned, rank from `/api/leaderboard`) | **Done** | — |
| Cloud Miner card: "Mining live", cycle ring %, Remaining timer, Hash rate, Open | Earn-center card → `/mine` (per-ad USD reward, ads-ready state) | **Partial** — no mining session exists; timer/hash-rate not faked | S2 (Farm restructure) |
| Earning Rate card (KAS/day) + Today card (cap %) | Not on Home (hero shows today $) | **Missing** | S1: "Today" card from ads watched today vs daily ad limit (both real: `adsWatchedToday`, `dailyAdLimit`); earning-rate = per-ad reward × hourly limit (already computed on Mine) |
| Per Session card (240-min cycle) + Next Session countdown | Nothing (no sessions) | **Missing → adapt** | S1: replace with real "Ad slots today" (watched/limit) — do not invent a cycle |
| Kaspa Network live card (difficulty / net hash / block reward) | Nothing | **Deferred** | S9 live-stats proxy (`api.kaspa.org`, verified in PHASE3_PLAN §7.5) |
| On-Chain Status card (DAA score, tx today, fee, block rate) | Nothing | **Deferred** | S9, same proxy |
| Next Reward Cut + Previous Cuts | Nothing | **Deferred** | S9 (computed server-side from DAA + emission schedule) |
| Streak card (1 day, week pills, Alive) | `StreakCard` component exists but is **unused**; `user.currentStreak` is real | **Partial** | S1: wire a dashboard-styled streak strip into Home |
| Spins card (Ready, 1 spin, progress bar) | No spin backend | **Deferred** | S4 (Spin Wheel, PHASE3_PLAN P0) |
| Tasks card (5 left, 2 ready →) | Featured tasks section exists (different design/data) | **Partial** | S1: summary card from `/api/missions/status` → `/tasks` |
| Live Market chart (KAS/INR, 24H range, timeframe chips) | Nothing | **Deferred** | S9 (CoinGecko proxy) |
| Market Cap list (Kaspa rank 82, BTC/ETH/USDC/BNB) | Nothing | **Deferred** | S9 (same proxy; top-5 + Kaspa pinned as reference) |
| Quick Actions grid (Mine/Rigs/Tasks/Wallet/Spin/Invite/Ranks/News + badges) | Hero has 4 actions (Mine/Tasks/Wallet/Ranks) | **Partial** | S1: extend to 8 real destinations as slices land (Shop S7, Spin S4, News S9); badges from real counts only |
| Crypto News preview ("See all") | Nothing | **Deferred** | S9 (owner-chosen RSS source) |
| Level card (ring 1, 0/180 XP, Next +1.00, Next Unlock, Achievements 1/22) | `users.level` exists, no XP | **Deferred** | S6 (XP/Achievements, PHASE3_PLAN P1) |
| Leaderboard preview (podium + YOU #500 + See all) | Full `/leaderboard` page exists; no Home preview | **Partial** | S1: preview card from `/api/leaderboard` |
| Invite & Earn card (code copy/share, Invites/Earned/Today) | Full Affiliates page exists; code is on account page now | **Partial** | S1: Home invite card (referralCode, friends count, referral earnings sum from `/api/earnings?category=friends`) |
| Recent Activity (empty state + View all) | Wallet page has full activity | **Partial** | S1: latest-5 preview → `/wallet` |
| How Rewards Work — reward loop (Mine 4h → Claim → Cool down 15m, Repeats, Earn up to/day) | Nothing on Home | **Missing** | S1: info card computed from settings only (per-ad reward, daily/hourly limits); drop fake "4h cycle/15m cooldown" unless settings define them |
| "Boost your hash rate" banner → Boosters | Nothing | **Deferred** | S5 (Boosters page) |
| Skyline illustration footer | Nothing | **Missing (decorative)** | Optional S1/S2: inline SVG in dashboard colours; low priority |

Existing Home sections with no reference counterpart (BalanceDashboard
withdraw progress, LiveWithdrawalsTicker, FeaturedTasks, PromoCodeInput,
TelegramEarningsSection tabs) are **kept** — reference is additive, not a
replacement of working features.

## 3. Farm (reference) = Mine (current)

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| Header stats row: Hash rate 3.0 TH/s · Network LOW · Completes at 15:14 | Mine shows Power/Per-hour pills + token | **Partial** | S2: stats row from real data (ads today, per-hour reward, next reset time from header logic); network difficulty only in S9 |
| Session live hero: big accrued, "≈ session total", block-squares progress (15) | None — Mine is a claim card | **Missing → adapt** | S2: hero = today's earnings + ad-slots progress squares (watched vs hourly limit, real) |
| Session overview: accruing pill, week chart, This week / Total balance, Sessions/Last payout, History row | `/api/earnings/chart` exists (used in BalanceDashboard card) | **Partial** | S2: chart bars + week/total from existing APIs; Sessions = ads watched today; Last payout = latest withdrawal date or "—" |
| Mission control card: ring %, Accrued·%, plan/network, Time remaining/Hash rate, Stop mining | `GameFarmingSection` claim flow (AdsGram → USD) | **Partial** | S2: restructure Mine into Farm layout keeping the real claim flow; "Stop" becomes the claim/reset action that actually exists — no fake session to stop |
| Completes-at + remaining progress + Notify toggle | Reset banner in header only | **Partial** | S2: completes-at = next UTC reset; notify toggle only if notifications backend lands (S6/S9) — otherwise omit |
| Block Race Ledger (countdown ring, DAA, accrued/blocks, share %, settled entries) | Nothing | **Deferred** | S9-late (needs chain polling + virtual hash share from plans) |
| Boost your earnings cards (Boosters/Spin/Power Packs) | Nothing | **Deferred** | S4/S5/S7 entry cards |
| Tasks & streak card (1 day, 5 tasks left, 2 ready) | StreakCard unused; missions API exists | **Partial** | S2: same summary card as Home S1, links to `/tasks` |
| Telemetry card (hash rate, est. payout, difficulty, block reward, completes, streak) | Nothing | **Missing** | S2 partial (hash→ads/hr value, est. payout→per-hour reward); network rows only in S9 |

## 4. Shop / Rigs

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| "Free Cloud Miner" hero: cloud icon, pedestal ring, hash + KAS/day pills | Nothing | **Missing** | S7: hero from user's real active plan (or free starter state); pills = plan TH/s label + daily USD rate from catalogue |
| Tabs: Miners / Membership | Nothing | **Missing** | S7: two tabs, Membership tab shows plan perks that actually exist (no invented perks) |
| Forever rig card (Antminer KS5, 20 TH/s, +8%, ₹20,400, Activate, info ⓘ) | Nothing | **Deferred** | S7 (TON purchase + accrual engine, PHASE3_PLAN P2) |
| Mining plans list (5 rigs: TH/s, days, bonus %, extra/day, price, Activate, ⓘ) | Nothing | **Deferred** | S7: catalogue from admin settings; ⓘ opens plan detail sheet with real terms |
| Forever detail card (+104/day, ≈₹, 20% OFF, Activate Forever Plan) | Nothing | **Deferred** | S7 (discount only if admin sets compare-at price) |
| Active boosts list (Rig/Speed/Hash boost rows with values) | Nothing | **Deferred** | S7: rows from user's active plan + booster state (S5) — real values only |
| Remove Ads card (₹1,400) + Google Play note + Restore Purchase | Nothing | **Dropped by plan** | PHASE3_PLAN: cannot honour for rewarded ads; cosmetic-premium only if approved |
| Membership card (KS0 Ultra durations ₹650/₹2,700/₹31,800, perks list) | Nothing | **Deferred** | S7: duration pills = plan terms in TON; perks list limited to implemented benefits |
| RIG STORE illustration | Nothing | **Missing (decorative)** | Optional in S7, dashboard-coloured SVG |

## 5. Boosters

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| Gauge header (Hash rate 3.0 TH/s, "No boost running") | Nothing | **Deferred** | S5: gauge = real state (no boost / active bonus), value from server |
| Tabs Ad Boosts / Power Packs | Nothing | **Deferred** | S5 (Ad Boosts), S7 (Power Packs tab content) |
| All-day session card (24h, 0/5 ads, Watch ad) | Ad flow exists (Mine/Home) | **Partial → Deferred** | S5: progress from verified booster ad sessions (PHASE3_PLAN P1) |
| Surge 1.2×/4h (0/3), Overdrive 1.3×/4h (0/4), Hyperdrive 1.8×/8h (0/5) | Nothing | **Deferred** | S5 fixed-bonus model; % badges replaced by bonus $ (no multipliers in v1) |
| Stacking note + How boosters work (3 rules) | Nothing | **Deferred** | S5 info card with the implemented rules only |
| Power Packs: Turbo/Burst/Omega (%, +KAS/day, ≈₹/day, Get boost, BEST VALUE) | Nothing | **Deferred** | S7: pack cards from catalogue (TON price + USD/day), "How Power Packs work" from implemented stacking |
| Battery illustrations | Nothing | **Missing (decorative)** | S5/S7: simple CSS/SVG battery bars in dashboard amber/blue |

## 6. Wallet (+ Withdraw)

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| Balance hero (eye, fiat ≈, +amount pill, KASPA wordmark) | `/wallet` balance card ($USD, eye, lifetime) | **Done (adapted)** | S8: add today's-earnings pill (real) |
| Action tiles: Withdraw / Address / Market / History | Withdraw ✓, Deposit ✓ (not in reference tiles); Address/Market/History tiles missing | **Partial** | S8: 4 tiles — Withdraw (popup), Address (saved payout wallet + copy, fields exist on user), History (scroll to tabs), Market only after S9 price API |
| Mining session row (+0.0745, time left, TH/s) | Nothing | **Missing → adapt** | S8: "Today's earnings" row (real sum + ads count) |
| Kaspa price row (sparkline, ₹2.04) | Nothing | **Deferred** | S9 |
| Earned this week chart (7 day bars) | `/api/earnings/chart` exists | **Partial** | S8: week bars card on Wallet |
| Kaspa mainnet pill | Nothing | **Deferred** | S9 status pill (real chain status) or omit |
| Withdraw form: Network step, Wallet address (+Paste, helper, Save), Amount (available, 25/50/75/Max), Request payout | `GameWithdrawPopup` (currency/address/amount, eligibility) | **Partial (functional)** | S8: restyle popup steps to reference layout in dashboard style; keep existing validation/eligibility; network options = existing payout currencies only |
| Tabs Activity/Rewards/Payouts + empty state + chest art | `/wallet` has Activity/Payouts tabs + empty states | **Done (adapted)** | S8: add Rewards-per-source grouping if wanted; chest art optional decorative |

## 7. Tasks

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| Header (back, Tasks, "Challenges and rewards") | Mission page exists (different header) | **Partial** | S3 |
| Progress card: "2 of 5 tasks complete", Resets in 12h 39m, dots | Daily missions/check-in tracking exists | **Partial** | S3: counts + reset countdown from `/api/missions/status` (verify fields at implementation) |
| Daily Login +0.50 Claim | Daily check-in exists (settings reward) | **Partial** | S3 row → existing check-in claim |
| Watch Rewarded Ad +1.25 | Ad flow exists | **Partial** | S3 row → `/mine` claim/static ad flow in-page |
| Start Mining Cycle +0.75 Claim | Mine claim exists | **Partial** | S3 row → `/mine` |
| Spin Wheel Once +0.50 Spin | No spin | **Deferred** | S4 row appears when spin ships |
| Read Crypto News +2.00 Open (stay 5 min) | No news | **Deferred** | S9 row only with a real news source + dwell verification design |

## 8. Leaderboard

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| Header (back + title) | `/leaderboard` page, back button | **Done** | — |
| Podium card (Live pill, top-3 avatar/name/country/amount, 1/2/3 blocks) | Done in dashboard style; amounts USD; **no flags** (no country stored) | **Done (adapted)** | Optional polish only |
| More Miners rows 4–20 (flags, amounts) | Rows 4–20 done (avatar/name/amount) | **Done (adapted)** | — |
| YOU sticky bar (#500, "+x to pass #499", earned) | Done from `/api/leaderboard` | **Done** | — |
| Home preview of same | Missing | **Partial** | S1 (above) |

## 9. Account

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| Banner header (landscape art, back, title, edit pencil) | Dashboard-style header, no banner art | **Partial** | S6: keep dashboard style (no art copy); edit pencil only if a profile-update endpoint is approved |
| Avatar w/ LV badge, name, ID chip (copy) | Avatar/name/referral-code chip on `/account` | **Partial** | S6: add LV badge from XP slice |
| XP card (0/180 XP bar) + Level/Streak/Balance stats | Stats done (level/streak/balance); XP missing | **Partial** | S6 |
| Upgrade to Premium banner (GET PRO) | Nothing | **Deferred** | S7 membership decision |
| Edit Profile row | No endpoint | **Missing** | Decision: add minimal profile-update endpoint (name/avatar URL) in S6 or drop row |
| Level Progress row | Nothing | **Deferred** | S6 (XP page/section) |
| Achievements row (1 of 22) | Nothing | **Deferred** | S6 |
| Transaction History row | Wallet activity | **Done** | Link exists |
| Notification Center row (badge 2) | No backend | **Deferred** | S6/S9 notifications slice |
| Referrals row | Affiliates page | **Done** | Link exists |
| Spin Wheel row | No spin | **Deferred** | S4 |
| Preferences: App Lock | Nothing | **Deferred/skip** | Decision D3 |
| Preferences: Notifications + Mining alerts toggles | No backend prefs | **Deferred** | S6 notifications slice |
| Preferences: Haptics / Reduce motion toggles | Implemented locally (persisted) | **Done** | — |
| Preferences: Language (English) | `useLanguage` system exists | **Partial** | S6: wire existing language switcher into this row |
| Preferences: Currency (INR ₹ Automatic) | USD-only rule | **Adapted** | Show "USD · $ · Automatic" informational (no fake picker) |
| Preferences: Appearance (Automatic) | No theme toggle | **Missing** | Skip unless a real theme option is built |
| Clear cache row | Nothing | **Missing (easy)** | S6: clears query cache + local prefs storage, then reload — real client action |
| Help & Info: About / Miner Spec / Replay the tour / Support & FAQ / Terms / Privacy | Nothing (no content pages) | **Missing** | S6: single `/help` page, accordion sections; text content owner-provided; "Replay tour" only if a tour is actually built |
| Erase all data row | Nothing | **Missing** | S6: clear local storage + session cache (device only, labelled honestly; server data untouched) |
| Delete account row | Nothing | **Blocked** | Owner policy required (PHASE3_PLAN §3/P3) |
| Sign Out | No logout endpoint found | **Missing** | S6: investigate session logout; in Telegram the app re-auths per launch, so scope sign-out to clearing local session state if no endpoint exists |

## 10. How-to-mine journey (Farm sub-section)

| Reference section | Current equivalent | Status | Target slice |
|---|---|---|---|
| Effective rate pill (3.0 TH/s) + "Paid on top" Power Pack row | Nothing | **Deferred** | S2 shell (values real: today's rate/pack state when S5/S7 exist; before that, omit pill rather than fake) |
| 4 steps: Start a cycle (done ✓) → Let it run (Active) → Claim your payout → Boost & repeat, dashed path | Nothing | **Missing** | S2: informational stepper whose states derive from real data (ads today >0, claim available, boosters owned) |

## 11. Roadmap (UX + backend slices, sequential, each shippable)

| Slice | UX delivered | Backend needed (PHASE3_PLAN ref) | Depends on |
|---|---|---|---|
| **S1 Home completion** | Header tasks/trophy icons+badge, offline toast, streak strip, tasks summary, leaderboard preview, invite card, recent activity, reward-loop info card, ad-slots card, quick actions → 8 | None (existing APIs) | — |
| **S2 Farm page** | `/mine` restructured: hero stats, today-progress squares, session overview chart, mission-control claim card, how-to-mine stepper, telemetry (real fields) | None new (earnings/chart, user stats) | S1 |
| **S3 Tasks page** | Reference Tasks layout over Mission data (progress, reset, 4 real rows) | Verify/patch missions-status fields if needed | S1 |
| **S4 Spin Wheel** | Spin page + Home spins card + Tasks row + Account row + quick action | P0 (§3): segments/settings, spin endpoints | S1–S3 |
| **S5 Boosters** | `/boosters` page (gauge, Ad Boosts tab, completion bonuses, rules), Home banner, Farm boost cards | P1 (§3): booster tables/settings, ad-context extension | S4 pattern |
| **S6 XP/Achievements/Account completion** | Level/XP cards (Home+Account), Level Progress + Achievements pages, notifications centre (basic), help page, language row, clear-cache/erase-local, sign-out scoping | P1 XP (§3) + notifications table | S5 |
| **S7 Shop/Rigs/Power Packs/Membership** | `/shop` (header hero, Miners/Membership tabs, plan list/detail, forever card, active-boosts list), Boosters Power-Packs tab, wallet tiles completion | P2 (§3): catalogue, TON purchase, accrual claims, caps | S5, S6 |
| **S8 Wallet completion** | Address tile, earned-week chart, today row, withdraw popup restyle | None new (existing fields/APIs) | S7 (tiles), any time for chart |
| **S9 Live stats** | Home network/market-cap/news cards, Live Market chart, Wallet market tile, Tasks news row, Block Race Ledger (last) | P3 (§3): CoinGecko + api.kaspa.org proxies, news source | S7 (ledger needs plans) |

Bottom-nav target state (reached at S7): Home · Farm · Shop · Boosters ·
Wallet (reference destinations). Until S5/S7 ship, keeping the current
Home · Mine · Tasks · Wallet · Account nav avoids dead tabs (decision D1).

## 12. Decisions needed at approval

- **D1 — Navigation:** adopt reference tab labels/destinations progressively
  (recommended: yes, per §11 target state; Mine page keeps route `/mine`,
  label becomes "Farm" when S2 lands), or keep current tabs and treat
  Shop/Boosters as sub-pages?
- **D2 — Header icons:** tasks+badge and trophy→leaderboard replace the current
  payout-proof shortcut in `GameHeader` (payout proof stays reachable from
  BalanceDashboard/Wallet) — approve?
- **D3 — Account extras:** app-lock and appearance rows skipped; delete-account
  deferred pending policy; profile-edit endpoint in or out (S6)?
- **D4 — Decorative art** (skyline, chest, RIG STORE, battery illustrations):
  include simple dashboard-coloured SVG equivalents, or skip entirely?
- **D5 — Reward-loop card numbers** (§2): settings-derived only (recommended),
  accepting it differs from the reference's fixed 4h/3.52/15m copy.

— End of gap analysis. No code was changed for this document.
