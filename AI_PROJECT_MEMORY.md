# AI Project Memory — DogeshMinerBot

Last updated: 2026-12-19 (Phase 1 game UI + strict reference Home replacement).

## Repo / branch rules
- GitHub repo: `szxzyz/DogeshMinerBot`. It has **no `main` branch**; the default branch is `PR-GIGA`.
- All UI work goes to `PR-GIGA` only. Never create or modify `main`. Never deploy automatically.
- Remote edits are applied through the GitHub integration tool `GITHUB_COMMIT_MULTIPLE_FILES` (account `github_crazy-corey`). The local worktree has no remote; local git history is a placeholder.
- Push only when the user asks for it.

## What the app is
- Telegram Mini App ("SwagBux"/DogeshMinerBot) built with React + Vite + Tailwind + wouter + TanStack Query, Express backend, PostgreSQL/Drizzle.
- Currency is **DOGS**, not BTC. `gramBalance` holds the DOGS balance; `formatDogs` shows 2 decimals.
- DOGS mining: `shared/miningCalc.ts` — 1 GH = 0.42 DOGS/hour, 4-hour sessions (`MINING_SESSION_SECONDS = 14400`), daily bonus +0.5 GH per 24h, referral +1 GH per active friend. Endpoints: `GET /api/mining/state`, `POST /api/mining/start`, `POST /api/mining/claim`, `POST /api/mining/daily-bonus`.
- Withdrawals: 500–1000 DOGS, 7% fee. Channel/bot task reward: 25 DOGS.
- Market price: `/api/market/prices` (CoinGecko proxy, 120s cache, `server/marketPrices.ts`) includes `dogs`; Wallet Balance Dashboard shows DOGS Price and Total Value (display-only).

## Hard constraints (do not change)
- Preserve PostgreSQL data, users, balances, transaction history, auth/Telegram WebApp, backend APIs, mining math, referral math, withdrawal logic.
- Do not invent balances, prices or production values. Do not fake transactions.
- Keep existing routes and API contracts. Do not remove existing pages/components unless asked.

## Frontend structure (key files)
- `client/src/App.tsx` — routes; imports `./game.css`.
- `client/src/components/Layout.tsx` — `game-shell` wrapper, `GameHeader`, scroll container using `--header-height`, `BottomNav`.
- `client/src/components/GameHeader.tsx` — game HUD: avatar + level badge (left), DOGS balance + GH/mining status (center), Leaderboard + Tasks (right).
- `client/src/components/BottomNav.tsx` — tabs: Mine `/`, Shop `/shop`, Recruit `/recruit`, Tasks `/tasks`, Wallet `/wallet`. Double-tap Mine opens `/admin`.
- `client/src/components/DogsMiningCard.tsx` — Home mining hero: balance, Miner ON/OFF, `+X.XX/h`, `MiningFactory` scene with Axionet token (150px animation, tap bounce + burst), Start/Claim, daily bonus, 4 stats. Do not add `home-card-surface`/`angular-page-card` classes here (tested).
- `client/src/components/MiningFactory.tsx` — CSS 3D + SVG factory scene (rigs, fans, LEDs, smoke, conveyor, animated workers, token slot). No WebGL/canvas. Exports `WorkerAvatar`.
- `client/src/game.css` — game theme + scene styles + `prefers-reduced-motion` fallback.
- `client/src/game/workers.ts` — worker roster derived from real `powerGh` via existing `hourlyDogs`/`sessionDogs`; 6 slots; locked slots are Phase 2 placeholders.
- `client/src/pages/Home.tsx` — renders only `MiningHomeScreen` (see "Strict reference Home" below). The Phase 1 `DogsMiningCard` hero/menu and the old extra Home sections are no longer rendered on Home, but their components remain in the repo.
- `client/src/pages/Shop.tsx` — Workers / Equipment / Boosts tabs; links to `/recruit` and `/boosters`; placeholders are disabled ("Phase 2"); no purchase calls.
- `client/src/pages/Recruit.tsx` — worker collection, total hashrate, invite-a-friend link, disabled upgrade buttons (Phase 2).
- `client/src/pages/Vip.tsx` — honest "not live yet" placeholder.
- Existing pages kept: `Wallet.tsx` (BalanceDashboard), `Mission.tsx` (`/tasks` + `/mission`), `Boosters.tsx`, `Affiliates.tsx`, `Leaderboard.tsx`, `Account.tsx`, `SpinWheel.tsx`, etc.
- `/mine` route, `pages/Mine.tsx`, `GameFarmingSection.tsx`, `FarmSections.tsx` must stay absent (tested).

## Tests / checks
- `npm run check` (tsc), `npx vite build` (frontend), `node --test tests/ui-redesign.test.ts tests/dogs-mining.test.ts tests/market-valuation.test.ts` (19 tests).
- `server/routes.ts` (~662KB) is too large for a single GitHub upsert; avoid editing it through the integration unless necessary. `server/routes.ts` still has an older `/api/market/prices` route shadowed by `server/marketPrices.ts` registered first in `server/index.ts`.

## Current state (Phase 1 done)
- 3D idle mining game UI implemented on `PR-GIGA`: factory scene, HUD, game nav, Shop, Recruit, VIP, theme. No backend changes.
- Pending for later phases: real worker recruitment/upgrade backend, VIP backend (both are placeholders now), optional restyle of Mission/Wallet/Boosters to full game style, optional cleanup of the shadowed market route.

## Strict reference Home (2026-12-19, on top of Phase 1)
- `client/src/components/MiningHomeScreen.tsx` (+ `.mine-home*` styles in `index.css`) is the entire Home screen: avatar + BTC-style pill (`0.00000000` zero placeholder — no BTC ledger exists; never invent a positive BTC balance), heart `—` (no hearts field) / diamond = real `tonBalance`, Check-in Pass banner (existing `/api/daily-checkin/status` + claim endpoint), left shortcuts (Settings `/account`, FAQs `/help`, Alerts `/notifications`, Rate Us toast), right shortcuts (Daily `/tasks`, Free/Starter/Value Power/Demon King/Angel/Hero → `/recruit` or `/shop`), animated SVG crystal-mining scene, Total Hashrate `0 GH/s`, Free Recruit + 3 visual worker placeholder cards (`— GH/s`, "Soon", click → `/recruit`; no invented worker data), fixed five-item nav Shop `/shop` · Recruit `/recruit` · Withdraw `/wallet` · Task `/tasks` · VIP `/vip`.
- `Layout` suppresses the Phase 1 `GameHeader`/`BottomNav` on `/` only (Home draws its own); all other pages keep Phase 1 header/nav/pages unchanged. Phase 1 Shop/Recruit/VIP pages and routes are reused, not duplicated. DOGS records/balances and all backend/mining logic are untouched; currency remains DOGS until a BTC migration is explicitly defined.
- Legacy `?section=` links redirect to `/mission`. `DogsMiningCard`/`MiningFactory`/`game.css` remain in the repo (still used by tests/other surfaces) but are no longer rendered on Home.
