# DOGS-Only Migration — Audit & Migration Report

Date: 2026-12-17. Branch: `PR-GIGA` (only branch modified; `main` untouched).
Status: code migration complete in repo; **no production database or balance
was touched by this work** (deploy + any prod migration still need approval).

## 1. What changed

### Currency presentation (everywhere user-facing)
- All reward/balance displays now use **DOGS with exactly 2 decimals**
  (`client/src/lib/currency.ts`: `formatDogs`), e.g. `25.00 DOGS`.
  `formatUserReward` now formats to 2dp globally.
- Swept display strings across Home, Farm, Tasks, Wallet, Leaderboard,
  Account, Spin, Boosters, Shop, notifications/toasts and legacy task/earn
  components: `GRAM`/`USD`/`AXN` labels → `DOGS`; `$` amount prefixes removed
  from reward displays. Factual **market prices** (CoinGecko quotes in
  `MarketSections`) intentionally remain `$` — they are external price data,
  not earning currency.
- TON remains only the wallet/network: deposits and plan purchases debit
  `tonBalance`; withdrawals go to the user's TON wallet address.

### Mining (GH-based, replaces the 1-hour USD farming cycle)
- Formula (shared, tested): `shared/miningCalc.ts` —
  1 GH = 0.42 DOGS/hour, 6-hour sessions, accrued from actual elapsed time.
- Schema (additive): `users.mining_power_gh` (default 1), `mining_referral_gh_granted`,
  `mining_bonus_last_at` (+ existing `mining_started_at` reused as session start).
- APIs: `GET /api/mining/state` (lazily grants +1 GH per active referral,
  exactly once per referral via the granted counter), `POST /api/mining/start`,
  `POST /api/mining/claim` (server-side elapsed calculation, conditional reset
  prevents double-claims, `earnings` row `source='mining'` + notification),
  `POST /api/mining/daily-bonus` (+0.5 GH, 24h server cooldown).
- Removed: `/api/farming/state|start|claim` and the USD farming card.
  Home now shows `DogsMiningCard` (live accrued DOGS, progress, Power/Per-hour/
  Per-session, daily bonus button).
- Verified calculations in `tests/dogs-mining.test.ts` (1 GH, 3.1 GH incl.
  7-minute ≈ 0.15 DOGS example, session cap, withdrawal quote).

### Tasks
- Channel/bot tasks pay a fixed **25.00 DOGS** after server verification:
  enforced in `storage.recordTaskClick` (payout) and mirrored in the task-list
  display formatter in `server/routes.ts`. Duplicate-click protection is the
  existing transactional unique-click logic (unchanged).
- Other task reward settings' code defaults were rescaled ×40 to DOGS scale
  (partner $0.08, with-verify $0.20, no-verify $0.04).

### Withdrawals
- `POST /api/payouts` now enforces the DOGS spec server-side regardless of
  legacy settings rows: **min 500 DOGS, max 1000 DOGS, fee 7%**
  (`shared/miningCalc.ts` constants), validated inside the existing
  row-locked transaction (balance, daily limit, pending-payout and
  eligibility checks unchanged). Popup labels are DOGS/TON-wallet; settings
  read defaults updated to 500 / 7% for display consistency.

### Reward economies rescaled to DOGS (×40 from previous USD defaults)
- Ads: AdsGram $0.02, others $0.01 per ad (code defaults).
- Spin caps: segment ≤ $0.10 DOGS, EV ≤ $0.02/spin; defaults rescaled.
- Boosters: fixed bonuses $0.02–$0.06, cap $0.10.
- XP level/achievement rewards: ×40, cap $0.40 each.
- Shop daily rates ×40 (cap validation raised accordingly); per-user daily
  cap default 0.80 DOGS, global 200 DOGS/day.

## 2. Audit findings — legacy currency dependencies

| Location | Finding | Handling |
|---|---|---|
| DB column `usd_balance` (Drizzle field `gramBalance`) | Single balance column for all earnings. | **Kept as the DOGS balance storage** (no schema rename — avoids a risky column migration). Values are now denominated in DOGS. |
| `earnings.currency = 'GRAM'` rows + chart filter `currency='GRAM'` | Historical rows carry the legacy code; new rows write the same internal code so charts/history keep working. | Internal only — never displayed (UI shows DOGS). No history rewritten. |
| Settings keys (`*_usd`, `minimumWithdrawalGRAM` fields) | Key names are API/admin contracts. | Keys unchanged; **values in prod DB rows still hold old USD-scale numbers** — see §3 admin actions. Code fallbacks already use DOGS-scale defaults. |
| `users.payoutCurrency = 'GRAM'` on saved wallets | Existing saved payout wallets use the legacy code. | Checks remain compatible (`'GRAM'` accepted as the DOGS payout wallet code internally); UI presents it as the TON wallet. **Flagged in §3.** |
| TON deposits / task-creation fees (`tonBalance`) | TON money path. | Unchanged by design (TON is wallet/network only, not earned). |
| Market price quotes ($) | External factual prices. | Kept `$` deliberately (not earning currency). |
| Ambassador/commission settings defaults (`0.0005` etc.) | Several small USD-era defaults remain in less-travelled server paths. | **Flagged in §3** — admin must rescale these settings rows to DOGS values; code fallbacks for the main ad/task paths were updated. |

## 3. Migration report — decisions/actions required before production

No production balances or history were modified by this code. Before deploying
this branch to production, the owner must decide/approve:

1. **Existing balances:** numeric `gramBalance` values carry over 1:1 and will
   display as DOGS (e.g. a balance of `1.2500` becomes `1.25 DOGS`). No
   conversion rate is applied by the code. If a different treatment is wanted
   (reset, conversion, snapshot), it must be an explicit, approved script —
   not done here.
2. **Admin settings rows in prod DB** still hold USD-scale values and override
   code defaults. Update at deploy time, at minimum:
   `adsgram_reward_per_ad_usd`, `monetag/gigapub/uslads_reward_per_ad_usd`,
   `reward_per_ad_usd`, `partner_task_reward_usd`,
   `task_reward_with_verify_usd`, `task_reward_no_verify_usd`,
   `spin_segments_json` + spin caps, `boosters_json`,
   `level_rewards_json`, `achievements_json`, `shop_plans_json`,
   `minimum_withdrawal_usd` → `500`, `withdrawal_fee_usd` → `7`
   (payouts handler enforces 500/1000/7% regardless, but displays/eligibility
   read these rows).
3. **Saved payout wallets** stored with currency code `GRAM` continue to work;
   optionally normalise to a DOGS code in a later migration.
4. **Historical earnings rows** keep their original amounts and internal
   currency code; they display as DOGS amounts in history (same numerics).

## 4. Tests performed

- `node --test tests/dogs-mining.test.ts` — 6/6 pass (1 GH, 3.1 GH example,
  session cap, zero power, withdrawal limits/fee, task reward constant).
- `pnpm check` (tsc) pass · `pnpm build` pass · `pnpm test:security` 15/15 pass.
- Not tested here (no DB/browser in this environment): live session
  lifecycle against a running server, concurrent claim races (guarded by
  conditional updates/row locks following existing patterns), visual pass.
  Recommend a staging run: start session → wait/advance clock → claim;
  referral GH grant; daily-bonus cooldown; 25 DOGS channel task; 500/1000
  withdrawal boundaries.

— End of report. Deployment and any production data migration remain
**not approved** and were not performed.
