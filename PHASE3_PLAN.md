# Phase 3 Plan — Remaining Reference Features

Status: **PLANNING ONLY — awaiting approval. Nothing here is implemented.**

Scope: Shop/Rigs, Power Packs, Boosters, Spin Wheel, XP/Levels, Achievements,
live statistics (Kaspa network, market chart/cap, news, block-race ledger),
and the account items that depend on them (notifications centre, app lock).

Global constraints (unchanged): USD-only earnings; TON only for deposits and
task creation; Balance Dashboard design language; no fake rewards/statistics;
no changes to existing balances/history; additive DB changes only.

---

## 1. What exists today (research findings)

| Area | Current state |
|---|---|
| Ads | Server-verified sessions (`/api/ads/register-session` → provider → `/api/ads/watch`), per-provider USD rewards from admin settings (`*_reward_per_ad_usd`), rate limits, cooldown handling, fraud detection. Ad-session **contexts are whitelisted server-side** — new contexts must be added deliberately. |
| Earning credit | All rewards credit `users.gramBalance` (= `usd_balance` column) + `totalEarned` and write an `earnings` row in one flow. The earnings chart filters `currency = 'GRAM'`, so any new earning source **must use that same currency value** or it will silently disappear from charts/history. |
| Referrals | Join + activation rewards, L1 commissions triggered from the ad-watch path. Every new reward source must explicitly decide: commission or not. |
| Tasks/quests | Daily missions, check-in streaks, quest targets with USD rewards (persisted via transactions). Task "levels" 1–9 in daily tasks are a **separate quest-level system**, unrelated to account level. |
| Mini-games | `calculate-fast`, `flip-sense`, `sliding-sense` via `/api/mini-games/*`. **No spin wheel exists** (client has a `spin` label in history mapping only). |
| Level/XP | `users.level` exists (default 1) but there is **no XP field and no level-up logic**. Reference level card (0/180 XP) cannot be shown honestly today. |
| Achievements | Nothing. No definitions, no unlock tracking. |
| TON money | `DepositPopup` (TON Connect) credits `tonBalance`; TON is debited for task creation. **No purchase/plan system exists.** |
| Withdrawals | Eligibility endpoint (min ads/invites/tasks), `GameWithdrawPopup`, pending→approved→paid flow with admin review. Any new withdrawable USD source automatically becomes withdrawable — economics/risk decision per feature below. |
| Admin settings | `admin_settings` key/value table, defaults in `GET /api/admin/settings`, saved via the admin settings POST, toggles take effect live (some with cache invalidation, e.g. membership). New features must follow this pattern. |
| Migrations | `server/migrate.ts` uses additive `CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`. New tables fit this pattern; no destructive changes proposed. |
| Live/external data | None. The app has no price/news/chain API integration. |
| Notifications | In-app notification component exists; no notification-centre backend (history/unread) yet. |

---

## 2. Cross-cutting conflicts & decisions needed

1. **Currency of prices:** reference prices are INR via Google Play. This app
   must price plans in **TON** (spend the deposit balance) or admin-set USD
   plan prices debited from `tonBalance` at the live TON/USD rate. Recommended:
   plan price stored in TON in admin settings, locked at purchase time, receipt
   in `transactions`. USD-balance purchases are **not recommended** (they would
   let users convert withdrawable earnings into plans and complicate refunds).
2. **Who pays for multipliers:** ad providers pay a fixed amount per view.
   Any multiplier above 1× on ad rewards is paid by the house. Boosters must
   therefore be either (a) fixed admin-set USD bonus per completed booster, or
   (b) a capped multiplier with a hard daily payout ceiling in settings.
3. **Withdrawability & commissions:** each new source needs an explicit
   decision — (i) withdrawable immediately (default, same as ads), and
   (ii) triggers L1 referral commission or not. Recommendation: pack/rig
   accrual and spin rewards = withdrawable, **no** commission (already-paid
   benefits); booster completion tied to a real ad session = commission follows
   the ad path, as today.
4. **Accrual without a mining session:** this app has no running mining
   session, so rigs/packs cannot "pay while mining" like the reference.
   Recommended model: **daily accrual + explicit Claim button** (server computes
   accrued USD from plan rate × elapsed days, capped at term end; claim credits
   once, idempotent via a claim row + unique constraint). This reuses the
   existing Mine-page claim UX.
5. **Fraud surfaces:** new claim endpoints need the same protections as ads:
   `authenticateTelegram`, rate limits, server-side state checks, transaction
   row locks, unique constraints per claim/spin/day. Client-supplied amounts
   are never trusted.
6. **`currency='GRAM'` chart filter:** new earnings rows must write the same
   currency value as existing rows until/if the whole app is renamed to USD;
   otherwise charts and category history will under-report.

---

## 3. Feature plans (in priority order)

### P0 — Spin Wheel (self-contained, no payments)

- **Reference behaviour:** 1 free spin/day (+1 via referral in reference),
  wheel segments pay small token amounts.
- **Backend:** new table `bonus_spins(user_id, spin_date, granted, used)`
  (unique user+date); settings: `spin_enabled`, `spin_segments_json`
  (`[{label, usdAmount, weight}]`), `spin_free_per_day`,
  `spin_bonus_on_referral` (default 0 until approved).
  `POST /api/bonus/spin` — transaction: consume a granted spin, pick segment
  server-side (weighted RNG), credit USD + `earnings` row (`source='bonus_spin'`).
  `GET /api/bonus/spin/status` — spins left today.
- **UI:** `/spin` page in Balance Dashboard style; segments from settings only.
- **Conflicts:** none with withdrawals (small capped amounts); excluded from
  commissions. Duplicate-spin race prevented by the unique row + row lock.
- **Tests:** unit-test weighted picker distribution bounds; integration:
  spin decrements once, second spin same day rejected when exhausted, balance
  increases by exactly the returned amount.

### P1 — Boosters (ad-based)

- **Reference behaviour:** watch N ads to bank a speed boost
  (Surge 1.2×/4h for 3 ads, Overdrive 1.3×/4h for 4, Hyperdrive 1.8×/8h for 5,
  All-day 24h for 5); one speed boost at a time, stronger replaces weaker;
  part-finished progress held 24h.
- **Adaptation decision needed (economics, §2.2):** recommended model —
  completing a booster earns a **fixed admin-set USD bonus** and/or activates a
  multiplier **only on booster-pack/rig accrual claims**, not on raw ad rewards.
  If the owner wants multiplier-on-ads, it needs a hard settings cap
  (`booster_max_multiplier`, `booster_daily_payout_cap_usd`).
- **Backend:** new table `user_boosters(user_id, boost_key, ads_watched,
  ads_required, state, activated_at, expires_at, last_ad_at)`; extend ad-session
  allowed contexts with `booster_<key>`; progress increments only on verified
  completions through the existing `/api/ads/watch` path (new source handling).
  Settings: `boosters_enabled`, per-boost `*_ads_required`, `*_duration_hours`,
  `*_multiplier`, `*_bonus_usd`.
- **UI:** `/boosters` page (gauge = current effective multiplier from server,
  boost cards in dashboard style). No client-side timers trusted.
- **Conflicts:** touches the ad-watch credit path (highest-risk integration) —
  must not change existing ad reward amounts when boosters are off.
- **Tests:** progress only advances on verified ads; expiry server-enforced;
  stronger-replaces-weaker rule; reward amount equals settings when enabled,
  unchanged when disabled (regression test against today's ad flow).

### P1 — XP, Levels & Achievements

- **Reference behaviour:** 180 XP to level 2, level-up grants +1.00 token;
  achievements "1 of 22 unlocked", next unlock Streak·Bronze.
- **Backend:** additive `users.xp` column; XP awarded server-side at existing
  earning events (ad watch, task claim, check-in, referral activation) using
  settings (`xp_per_ad`, `xp_per_task`, …); thresholds JSON in settings
  (`level_thresholds_json`); level-up bonus credited **once per level** via
  `user_level_rewards(user_id, level)` unique rows at award time (no separate
  claim race). Achievements: definitions in settings/code list
  (`achievement_definitions_json` with metric + target + USD reward), progress
  computed from existing counters (ads watched, streak, referrals, withdrawn),
  unlocks recorded in `user_achievements(user_id, achievement_key)` and evaluated
  after earning events; rewards credit via the normal earnings path.
- **Conflicts:** claim the word "level" carefully — daily-task quest levels
  (1–9) already exist; account level should be labelled distinctly in UI/API.
  XP must never be purchasable with TON (would break the USD earning rule).
- **Tests:** level-up credited exactly once across concurrent events;
  achievement unlock idempotent; XP totals match event counts in a scripted
  dev-mode run.

### P2 — Shop: Rigs, Mining Plans, Forever Plan, Membership, Remove Ads

- **Reference behaviour:** purchasable rigs/plans (TH/s, duration, purchase
  bonus %, extra KAS/day) via Google Play in INR; "Forever" rig; membership
  tiers with perks and durations; Remove Ads one-time.
- **Adaptation:** Google Play doesn't exist in a Telegram Mini App. Recommended
  model: admin-defined catalogue (`mining_plans` table or settings JSON:
  name, ths, durationDays|null=forever, priceTon, dailyUsdRate,
  purchaseBonusPct), purchase debits `tonBalance` atomically, inserts
  `user_plans(user_id, plan_id, daily_usd_rate, starts_at, ends_at,
  last_claim_at)`. Accrual claimed via the §2.4 claim endpoint; stacking rule
  (stronger rate replaces weaker, re-buying extends days) implemented
  server-side. Membership-equivalent perks that are purely cosmetic
  (avatars/scenes) are **out of scope** unless assets are provided; Remove Ads
  is **not recommended** (it would break provider revenue rules for rewarded
  ads and cannot remove Telegram/adsgram honour-system ads) — a "Premium"
  cosmetic badge tied to an active plan is the safe subset.
- **Conflicts:** TON price volatility (price locked in TON at purchase; refund
  policy must be decided — recommend no refunds, plan shown before purchase);
  plan accrual becomes withdrawable USD, so daily rates are a direct liability
  — needs an admin-set global daily liability cap and kill-switch setting.
  Purchase must be disabled when `shop_enabled=false` (refund-less).
- **Tests:** purchase debits exactly once (concurrent double-click), insufficient
  TON rejected, accrual math vs elapsed time incl. expiry cap, forever plan
  never expires, claim idempotent.

### P2 — Power Packs

- Same machinery as rigs (daily USD rate, duration, claim), sold as temporary
  % boosts in the reference. Implement **after** the shop accrual engine exists;
  packs are then just shorter-duration plans with different labels/rates.
  Reference percentages (+42/+58/+74%) must be converted to admin-set USD/day
  rates — percentages of an undefined base are meaningless here.

### P3 — Live statistics (read-only, server-proxied)

- **Kaspa network card** (difficulty, net hash, block reward, DAA score,
  next reward cut): server-side proxy with 60s cache to a public Kaspa REST
  endpoint; if upstream fails, the card shows "unavailable" — never cached
  reference values.
- **Market chart + market-cap list:** server proxy to a price API
  (CoinGecko free tier) with cache + API-key env var; rate-limit risk on free
  tier — needs owner decision on provider/key. Display currency in reference is
  INR; this app should follow the user's existing currency display setting.
- **Crypto news:** server RSS fetch + cache from a named source (needs owner
  choice); headlines link out; no scraping of unknown ToS sources.
- **Block Race Ledger:** the reference settles every minute (600 blocks) using
  the user's hash share. With virtual rig TH/s this is computable, but it means
  a minutely cron + ledger table (`block_ledger` settlements) and chain-tip
  polling. Highest complexity/cost of all items; recommend a simplified hourly
  settlement or deferral until rigs exist.

### P3 — Account extras from screenshots

- **Notifications centre:** needs a `user_notifications` table + writers at
  earning/withdrawal events; medium effort, no money risk. Do after XP (level-up
  notifications reuse it).
- **App Lock (device PIN):** client-only PIN in localStorage is not secure
  against a determined device attacker; a server-backed PIN hash is possible
  but Telegram already authenticates the user. Recommend **skip** or cosmetic
  lock with clear labelling.
- **Delete account / Erase data:** destructive and irreversible; needs an
  explicit owner policy (soft-delete + balance forfeiture rules) before any UI.
  Not planned until approved separately.

---

## 4. Suggested implementation order & dependencies

1. **Spin Wheel (P0)** — independent; proves the new-source earnings pattern.
2. **XP/Levels + Achievements (P1)** — hooks into existing earning events.
3. **Boosters (P1)** — after spin, since both extend earning events; needs the
   economics decision in §2.2 before coding.
4. **Shop accrual engine → Rigs/Power Packs (P2)** — one engine, two catalogues.
5. **Live stats proxies (P3)** — independent, read-only, can ship any time;
   block-race ledger last.
6. **Notifications centre (P3)** — writers added as the above features land.

## 5. Testing requirements (per feature, before merge)

- `pnpm check` (tsc) and `pnpm build` pass; `pnpm test:security` stays 15/15.
- New `node --test` suites per feature for: reward/accrual math, idempotency
  (double-claim/double-spin/double-purchase), settings-off behaviour
  (endpoint disabled, UI hidden), insufficient-balance/insufficient-TON paths.
- Regression: existing ad-watch reward amounts and withdrawal eligibility
  unchanged with all new features disabled.
- Manual dev-mode pass: enable each feature via admin settings, exercise the
  full user flow, confirm balance/earnings/history rows in the database.
- Visual pass in Balance Dashboard style at mobile width (390×844) — needs a
  browser environment; to be scheduled with deployment testing.

## 6. Risks

- **Economics:** multipliers/accruals exceeding ad revenue; mitigated by caps
  and kill-switch settings, but owner must set numbers.
- **Free-tierinfra:** Render free services sleep — minutely/hourly jobs
  (block ledger, accrual snapshots) may drift; claim-time computation (§2.4)
  avoids depending on schedulers.
- **External APIs:** price/news/chain providers have rate limits and ToS;
  all are server-proxied with caching and graceful "unavailable" states.
- **Data safety:** all DB changes additive; existing balances, earnings,
  referrals and withdrawals untouched.

## 7. Recommended default configurations & safe limits (all admin-configurable)

Anchors from current settings: AdsGram reward $0.0005/ad, other providers
$0.0003/ad, minimum withdrawal $1.00, affiliate commission 10%. Every default
below ships **disabled** (`*_enabled=false`) until an admin sets values; the
server additionally **clamps/validates** saved values against the hard caps so
a typo in Admin settings cannot create unlimited liability.

### 7.1 Spin Wheel
- Settings: `spin_enabled=false`, `spin_free_per_day=1` (hard max 3),
  `spin_bonus_on_referral=0` (hard max 1), `spin_segments_json`.
- Recommended segments (USD, weight): 0×30, 0.0001×25, 0.0002×20,
  0.0003×12, 0.0005×7, 0.0008×4, 0.0012×1.5, 0.0025×0.5 → expected value
  ≈ $0.00022/spin (below one AdsGram reward).
- Hard caps (server-validated on save): segment ≤ $0.0025, expected value
  ≤ $0.0005, daily liability ≤ $0.0075/user/day at defaults.
- No referral commission on spin rewards.

### 7.2 Boosters (fixed USD bonus model — recommended)
- Model: completing a booster's required verified ads credits a **fixed USD
  bonus** (no multiplier on ad rewards, no multiplier feature in v1). The bonus
  is funded by the ads watched to unlock it.
- Settings: `boosters_enabled=false`; per boost `*_ads_required`,
  `*_bonus_usd`: Surge 3 ads → $0.0005; Overdrive 4 → $0.0008;
  Hyperdrive 5 → $0.0015; All-day 5 → $0.0010 (convenience label only — in this
  app it pays the same fixed bonus, it does not extend any session).
- Hard caps: bonus ≤ $0.0025 each; per-user booster bonuses ≤ $0.01/day;
  progress resets after 24h (matches reference rule).
- Booster bonuses follow the ad path for commissions (they are earned from
  real verified ads), unlike spin/pack rewards.

### 7.3 XP, Levels, Achievements
- Settings: `xp_enabled=false`, `xp_per_ad=1`, `xp_per_task=5`,
  `xp_per_checkin=10`, `xp_per_referral_active=25`.
- Level thresholds (cumulative XP): L2=180 (reference), then ×1.5 growth
  (270, 405, 610, 915, 1370, 2060, 3090, 4630, 6950, …) — stored as
  `level_thresholds_json` so an admin can edit without code.
- Level-up rewards (USD, once per level): L2 $0.002, then +$0.001 per level,
  hard cap $0.01/level; total liability to L20 ≈ $0.11/user worst case.
- Starter achievements (8, admin-editable JSON; reward USD, hard cap $0.01):
  First Ad (1 ad, $0.0005), 10 Ads ($0.001), 100 Ads ($0.003),
  First Task ($0.0005), 7-Day Streak ($0.002), First Referral ($0.002),
  10 Referrals ($0.005), First Withdrawal ($0.002).
- XP is never purchasable; no TON involvement.

### 7.4 Shop / Rigs / Power Packs
- Payment: **TON balance only** (`tonBalance`, debited atomically at purchase;
  price stored in TON, locked at purchase). No USD-balance purchases.
- Recommended starter catalogue (all `shop_enabled=false` until approved;
  daily USD rate is what the plan accrues, claimable per §2.4):

  | Plan | Duration | Price (TON) | Accrual (USD/day) | Notes |
  |---|---|---|---|---|
  | Starter Rig | 7 days | 0.2 | $0.001 | entry plan |
  | Turbo Pack | 30 days | 1.0 | $0.004 | power-pack equivalent |
  | Burst Pack | 30 days | 2.0 | $0.006 | |
  | Pro Miner | 90 days | 4.0 | $0.008 | |
  | Omega Pack | 30 days | 3.0 | $0.009 | "best value" label off unless approved |
  | Forever Miner | forever | 10.0 | $0.010 | daily caps below still apply |

- **Liability controls (server-enforced):**
  - Per-user daily accrual cap across all active plans: **$0.02/day** default.
  - Global daily accrual cap: **$5/day** default — claims beyond the cap pause
    (return 429 with retry message) instead of overpaying; admin kill switch
    `shop_enabled` stops new purchases instantly.
  - Sanity rule shown in Admin: total payout over a plan's term should stay
    below its TON price converted at the current TON/USD rate; Admin UI warns
    when a plan violates it (rates are the owner's responsibility).
  - Stacking: strongest daily rate wins; re-buying the same plan extends days
    (reference rules). No refunds (to be confirmed, §8).
- Remove Ads: **dropped** (cannot honour it for rewarded ads; see §3/P2).

### 7.5 Live statistics (verified live 2026-12-17 during planning)
- Prices/market cap: **CoinGecko** `GET /api/v3/simple/price` (verified working
  without a key for kaspa/bitcoin/ethereum/usd-coin/binancecoin in USD+INR;
  free tier rate-limits, so the server caches ≥60s and never exposes the key).
  Chart: CoinGecko `market_chart` with the same caching.
- Kaspa network: **api.kaspa.org** verified live — `/info/hashrate`
  (≈220,001 TH/s at check time), `/info/blockreward` (1.8354048 — matches the
  reference screenshot exactly). Difficulty/DAA endpoints from the same API;
  next reward cut computed server-side from DAA score + Kaspa emission
  schedule, verified against live values before shipping.
- News: RSS from a single owner-chosen source (candidates: CoinDesk,
  Cointelegraph) fetched server-side with cache; no source is scraped without
  approval of the source itself.
- Failure mode everywhere: card shows "unavailable"; stale reference values
  are never displayed.

## 8. Exact decisions still requiring approval

Numbers above are recommendations anchored to today's settings — approve,
adjust, or reject each:

1. **Spin:** segment table + EV cap (§7.1), 1 free spin/day, referral bonus 0.
2. **Boosters:** fixed-bonus model (no multipliers in v1) and bonus amounts (§7.2).
3. **XP/Levels/Achievements:** XP sources/values, threshold curve, level
   rewards, starter 8 achievements (§7.3).
4. **Shop:** catalogue above (items, TON prices, daily USD rates), per-user
   $0.02/day and global $5/day caps, **no-refund policy**, Remove Ads dropped.
5. **Live stats:** CoinGecko (free, cached) + api.kaspa.org approved as-is;
   news source choice (CoinDesk / Cointelegraph / none).
6. **Skips:** delete-account and app-lock deferred (no backend/policy yet).
7. **Defaults shipped disabled:** confirm every new feature launches with
   `*_enabled=false` and is switched on by an admin after review.

— End of plan. No code was changed for this document.
