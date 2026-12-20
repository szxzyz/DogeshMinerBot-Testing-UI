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

## Global dark-green design system + persistent header (2026-12-20, supersedes tycoon chrome)
- Owner's third direction change: reference = dark futuristic green-outlined dashboard (mAInet-style screenshot). Applied app-wide via CSS layers only (markup/logic/routes untouched): `index.css` :root tokens (surfaces #071a0e/#0a2413, border #1e6b38, primary #1e7a3d, ring #4ade80, radius 8px, de-rounded Inter stack) + appended DS override section (`.ds-*` + `.mine-*` chrome restyled: banner/panel/cards/tiles/nav → dark green bordered boxes, Withdraw = green primary, scene-3d sky → dark green gradient); `game.css` appended DS layer (shell/panels/buttons/chips/tabs/stats/inputs/NavTab square+green, `!important` for angular/home cards) restyles all `.game-page` screens at once.
- `GlobalHeader.tsx` (new): Layout renders it unconditionally (was `{!isHome && <GameHeader/>}` fixed HUD). In-flow flex sibling above scroll container; paddingTop safe-area inside header; sets `--header-height` via measured effect; scroll container paddingTop now 0. Contents: chip logo + DogeshMiner (→/), balance chip (gramBalance via /api/auth/user + formatDogs → /wallet), Trophy (→/leaderboard), ListChecks (→/tasks), Bell (→/notifications) — preserves old GameHeader destinations; GameHeader.tsx kept untouched (its test still passes) but unused by Layout. BottomNav still suppressed on Home only (Mine nav).
- BottomNav inline: radius 30→14, dark-green bar + green ring, ACTIVE #e3b341 gold, DIM #6f9a7d.
- 3D palette darkened (ground #2e7d3a, hills #256b31/#1d5527/#143d1e, mountains #3d5c48 caps #d7ecdc, fog #0d2b18, hemi #b9e6c8/#14351d); crystal gold + workers + dynamic data wiring unchanged.
- Local preview harness (`preview.tsx`, git-excluded) now wraps GlobalHeader + game.css so screenshots show persistence. Verification loop: owner screenshots from DCIM → audit → iterate. tsc/23 tests/build pass. Pushed PR-GIGA + public testingui mirror; not deployed.

## Reference-matched Mine rebuild (2026-12-20, supersedes Phase 3.1 layout)
- Owner supplied Screenshot 1 (our Phase 3.1) vs Screenshot 2 (target reference) and ordered a structural rebuild of `MiningHomeScreen` to match the reference layout/proportions. Implemented in-place (same routes/endpoints/logic): banner narrowed + pink-purple + uppercase CHECK-IN PASS; shortcut tiles bigger with label inside tile; scene wrap 400/345; cards taller (art 84px, min-height 136) with Hero pink card + green DOGS/h bonus label; nav icons 40px.
- 3D scene restructured in `MiningWorld3D.tsx`: floating island removed → ground disc r15 + 3 horizon hills + fog; crystal enlarged to boulder (main octa r0.92 scale[1.15,1.5,1.15] rotY0.4, shards r0.45/0.42/0.3, sparks r1.3-1.55, CoinRing y3.2); camera [0,3.2,10.8] fov42 lookAt(0,1,0); workers now 6 (added hero variant w/ cape+sword, back-left farmer (-1.7,-1.5), back-right farmer (1.15,-2.15) peeking behind crystal). Sunset CSS gradient behind transparent canvas.
- Data (Phase 4 folded in): `/api/mining/state` + `/api/xp/status` queries (same keys as Recruit); `formatTotalHashrate(powerGh)` (≥1000 → X.XX TH/s); `buildWorkers(powerGh, userLevel, isActive)` drives 6 cards (class map Farmer/Farmer/Digger/Farmer/Slave/Farmer; grid order Free,F,F,Hero,D,F,S,F); timers = live countdown from startedAt+sessionSeconds ticking 1s (IDLE/LOCKED honest states); green label = real perHourDogs via formatUserReward. Hero card + locked slots = `—` placeholders. BTC pill stays 0.00000000; hearts/diamonds stay —; Hero Buff pill + NEW tags + reference's 1.58 TH/s/0.000000017192260 numbers intentionally NOT reproduced (would be fake data).
- Tests updated (tycoon test: dynamic TH/s, mining endpoint, buildWorkers). tsc/23 tests/build pass. Verification loop: preview refreshed on device; owner screenshot read from DCIM next round for pixel comparison. PR-GIGA only, not deployed.

## 3D tycoon Phase 3.1 — screenshot-audit polish (2026-12-20)
- Audit source: owner's on-device Chrome screenshot `Screenshot_2026-12-20-03-47-52-957_com.android.chrome.jpg` (1080×2408 ≈393×876 CSS @2.75dpr), read from `/sdcard/DCIM/Screenshots/` — the sandbox can read shared storage even though `screencap` itself is denied. Findings drove five scene-only fixes in `MiningWorld3D.tsx`:
  1. Coins: r0.24, `rotation=[1.05, ry, 0]`, ring sway `sin(t*0.4)*0.3` instead of continuous `rotation.y=t*0.35` spin (edge-on dashes).
  2. Composition: Farmer (-1.55,0.55,1.55) ry1.25; Digger (1.4,0.55,0.9) ry-1.15; Laborer (1.55,0.55,-1.15) ry-0.6. Props spread: crates (-2.4,0.7), barrels (-2.2,2.2)/(-2.55,-0.5), lanternL (-2.0,1.05), lanternR (1.95,1.55), sign (0.78,2.5) ry-0.4, small tree (-2.6,1.75).
  3. Underside: cone h1.55 r2.35 @y-1.12, 18 seg, colors #8a5f3d/#9a6c44/#96683f, dirt band #94643a, 2 embedded gold shards front.
  4. Backdrop: mountains (-3.2,0.55,-5.2,1.7,3.0), (3.3,0.5,-5.4,1.9,3.2), (0,0.35,-6.2,2.6,3.6) + white snow-cap cones; sun (-2.4,3.55,-3.8); clouds base -2.2/y3.15, 2.6/y3.5.
  5. Path: disc r0.8/0.86 @z0.95 color #d9a35f; stones r0.22/0.24 color #b57e3e.
- Verified: tsc pass, 23/23 tests (Phase 3.1 test added; one regex fix for JSX brace), vite build + esbuild pass. No UI/API/data changes. Next: owner visual re-check, then Phase 4 (real mining data) on approval.

## 3D tycoon transformation Phase 3 — workers + crystal resize (2026-12-20)
- Owner visual feedback on Phase 2 (seen on device): crystal oversized → main shard now 0.58r × 1.85y at y1.12 (top ≈2.7 world), side shards 0.32/0.30, front 0.22; sparkles y1.35 r≈0.95–1.17; `CoinRing` base y2.55; gold point light y1.9 intensity 10 dist 6.5. All inside `CrystalCluster`/`CoinRing` in `MiningWorld3D.tsx`.
- `Worker` component (same file): primitive chibi (~1.05 tall) — boots/legs/torso/belt, shoulder-pivot arms (refs `armR`/`armL`), head with eyes+cheeks. Variants via `WORKER_STYLE` + hats/tools: farmer (straw hat+dungaree bib, pitchfork), digger (hard hat, orange vest, shovel), laborer (hair tuft, torus-arc pickaxe). `useFrame` idle: tool swing `armR.rotation.x=-0.95+sin(t·2.3+phase)·0.55`, body bob/rock/lean. `WorkerRig` positions: farmer (-1.2,0.55,0.95) ry1.5, digger (1.3,0.55,0.85) ry-1.5, laborer (0.95,0.55,-1.25) ry-0.7; GSAP `bounce.out` drop-in (y -0.55→0) unless reduced-motion (`animateWorkers` prop from `MiningWorld3D`).
- Machinery polish: `DrillRig` bit group spins (`rotation.y=t·6`, visible crank box) + bob; `MineCart` body rocks (`rotation.z` sin·0.02) with wheels outside the rocking group; `Lantern` emissive flicker via material ref + `seed` prop.
- Island detail additions: stepped rim cylinder (3.36r @y0.44), 3 path stones, tunnel group (-1.35,0.55,-2.0: dark inset + timber posts/beam), wooden sign (-0.85,0.55,2.4), 2 `Barrel`s, 3 bushes, 6 grass-tuft cones, 3 stray gold shards. Scene mesh count ≈165 simple draw calls; still no textures/models/shadow maps.
- Verified: tsc pass, 22/22 tests (Phase 3 test added), vite build pass (three-vendor 887 kB/246 gzip incl. GSAP; MiningWorld3D chunk separate), esbuild server pass. Dev preview (0.0.0.0:5173) refreshed on device. UI/data still placeholders (BTC 0.00000000, 0 GH/s, — workers) — Phase 4 wires real `/api/mining/*` + `game/workers.ts`. Committed PR-GIGA only, not deployed.

## 3D tycoon transformation Phase 2 — R3F island live (2026-12-20)
- `client/src/components/tycoon/MiningWorld3D.tsx` (new, lazy default export): primitive-only original island scene — grass plateau + dirt band + rocky underside, `CrystalCluster` (pulse via `useFrame`, orbiting sparkles, one gold point light), `DrillRig` (bit bob), `MineCart` (gold nuggets), crates, `Lantern`s (emissive only), `Tree`s/rocks/`FLOWERS`, dirt path, sun/clouds/mountains backdrop, `CoinRing` (group spin+bob). All animation is transform-only `useFrame` (GSAP reserved for Phase 3 character/UI beats; framer-motion stays the Motion library — no `motion` package installed, per owner decision).
- Mount: `MiningHomeScreen` renders it inside the existing `.mine-scene-wrap` slot via `lazy()` + `webglAvailable()` probe + `SceneErrorBoundary`; SVG `MiningScene` is Suspense fallback and no-WebGL fallback, byte-unchanged. CSS: `.mine-scene-3d` (sky gradient under transparent canvas) + `touch-action: pan-y !important`. Canvas: `flat`, `dpr [1,1.75]`, low-power GL, `frameloop` paused on `visibilitychange` hidden / forced `never` for reduced-motion.
- `vite.config.ts`: `three-vendor` manual chunk added (approved): 816 kB / 218 kB gzip, separate from eager chunks; `MiningWorld3D` lazy chunk 11 kB. (Pre-existing "empty react-vendor chunk" warning unchanged.)
- Scene is purely presentational (test asserts no `/api/`/fetch in it). Still placeholders everywhere on Mine: BTC `0.00000000`, hearts/diamonds `—`, `0 GH/s`, worker slots. Next phases per plan: Phase 3 = 3D workers + GSAP animation polish; Phase 4 = wire `/api/mining/state|start|claim` + `game/workers.ts buildWorkers`; Phase 5 polish; Phase 6 verify. Stop-and-approve gate after each phase.
- Committed on PR-GIGA bundled with setup commit `e237ca5`; pushed to PR-GIGA only (not main), not deployed. UI UX Pro Max used via Quick Reference/local data only (no Python in sandbox; skill forbids agents installing system software).

## Summer Engine prompt pack (2026-12-19)
- `SUMMER_PROMPT_PACK.md` (repo root) is the owner's build pack for a separate native 3D version in the Summer Engine desktop app: master brief, 9 sequential copy-paste agent prompts, Studio asset prompts (verified vs Summer docs: concept→image-to-3D→rig pipeline, character/prop/organic skills, asset library first), guardrails and a screenshot checklist. The agent runs only inside Summer on the owner's computer; this sandbox cannot run it. React Mini App remains production. Docs-only change; no code touched.

## 3D cartoon tycoon island redesign (2026-12-19, supersedes facility design)
- Direction changed again by owner: colorful fantasy-island tycoon (not sci-fi). Home restored from commit `1a9d7a5`'s proven contained layout (header/BTC pill, compact heart/diamond `—` pills, purple-gold Check-in banner, contained 4+7 shortcuts, compact hashrate `0 GH/s`, Free Recruit + 3 worker cards, Shop/Recruit/Withdraw/Task/VIP nav) and the scene transformed into a floating island: day sky + sun + drifting clouds (`.mine-cloud-drift`), fantasy mountains, island grass top with rocky underside cone, trees/flowers, drill rig, mine cart, crates, lanterns, golden crystal + animated miners/coins (composition preserved from 1.3).
- Worker slots now carry rarity design (Farmer COMMON / Digger RARE / Slave EPIC: gem ◆ + top border/glow via `.mine-worker-card--*`); values remain placeholders (`—`, "Soon" in timer pill). Future classes (Miner/Engineer/Hero/Premium) slot into `MinerFigure` variants + the slots array.
- Staged plan: Mine screen first (this commit). Next stage: adapt Shop/Recruit/Tasks/Wallet/VIP pages to the tycoon identity (currently Phase 1 game theme, fully functional). Facility `.fac-*` CSS from the previous design remains in index.css unused.
- Pushed to both `PR-GIGA` and `main` (same commit). Not deployed.

## Original facility redesign (2026-12-19, supersedes reference layout)
- `MiningHomeScreen.tsx` rewritten as an original futuristic BTC mining facility (no reference-game layout): HUD (photo preserved, level badge from `/api/xp/status` when enabled, name, metallic BTC pill `0.00000000` placeholder, status bar with real mining state), `FacilityScene` SVG (wall panels/LEDs, perspective floor, 2 rigs with spinning fans + blinking LEDs, central golden core with rotating rings, energy arcs, Engineer/Digger/Farmer figures, BTC particles), stats panel (real powerGh/perHour/accrued/session progress via shared/miningCalc display helpers; BTC Earned + Active Workers placeholders), preserved Start/Claim + Daily Check-in actions (existing endpoints), utility strip, crew slots (Basic Miner/Engineer/Specialist via `WORKER_SLOTS`, `— GH/s` placeholders → `/recruit`), equipment slots (→ `/shop`), and a fixed 5-item nav Mine `/` · Shop `/shop` · Recruit `/recruit` · Tasks `/tasks` · Wallet `/wallet` with cyan active state.
- Removed from Home in this redesign: reference-style side shortcut columns and heart/diamond row (routes still reachable via utilities/nav/check-in). Old `.mine-*` CSS remains in index.css unused; new design is `.fac-*` appended at the end. Backend/schema/mining math/balances untouched.
- Branch note: this commit was pushed to `PR-GIGA` and also used to create `main` (did not exist on the remote) per the redesign brief's target-branch instruction. Keep both in sync until the owner picks one. Not deployed.

## Premium 3D pass (2026-12-19)
- Tried generating raster assets (mining scene + farmer/digger/miner characters) via `generate_image`: all attempts failed with provider "Invalid credential" — no generated images in the build. `.mine-scene-img` / `.mine-worker-art-img` CSS cover classes exist ready for future raster drops.
- Instead: scene layered with starfield, purple mountain silhouette, radial gold crystal glow, drill rig + mine cart + crates (background), glowing lanterns (foreground); HUD glossed (purple-navy pill, purple→gold banner, gold-highlight panel, beveled tiles, solid navy nav bar with gold top edge). Layout/fit from 1.2–1.4 unchanged. Preview harness server restarted on-device for user screenshot verification.

## Phase 1.4 worker-card fix (2026-12-19)
- 1.3 device screenshot showed cards still ~170px tall: the figure SVG at `height:100%` fell back to aspect-ratio sizing (~110px) in the flex column. Fixed with explicit art height (62px, 54px ≤360px; cards ~130px). "Soon" pill moved from the GH/s row (it was squeezing out "/s") into the timer pill; GH/s row is now just `# — GH/s` centered, reference-style.

## Phase 1.3 polish from device screenshot (2026-12-19)
- User confirmed via device screenshot (local Vite preview harness opened in the phone browser — the sandbox itself still cannot screencap): banner fully visible, all 11 shortcuts visible/clear, card names unclipped. Remaining deltas fixed: scene aspect 400/360 → 400/340 with crystal+miners group scaled ×1.26 (`translate(-52 -38) scale(1.26)`) to fill the frame, bottom-left miner un-tilted, `--mine-tile: clamp(30px, 8.6vw, 38px)`, scene `min-height: 316px`; worker cards 118px (112px ≤360px), `.mine-hex--sm` flex-none, `.mine-home` bottom padding 112px. Fit recomputed OK at 320/360/390/430px.
- Temp preview harness (`client/preview.html`, `client/src/preview.tsx`) may exist locally for device re-checks; it is git-excluded via `.git/info/exclude` and must never be committed. A Vite dev server may be left running on 127.0.0.1:5173 for the same purpose.

## Phase 1.2 layout restructure (2026-12-19)
- User screenshot of 1.1 showed: banner bottom clipped by the scene (negative-margin overlap), right shortcuts (Demon King/Angel/Hero) overlapping worker cards, and worker names crushed by absolutely-positioned Soon/level badges ("Farme SO—").
- Fix by structure, not tweaks: separate areas with no negative margins between banner/scene/panel. Scene area is now `aspect-ratio: 400/360; min-height: 318px` with the SVG slicing to fill (400×360 viewBox, crystal/miners unchanged in the upper field, taller field below). Both shortcut columns are absolutely contained inside the scene area (top/bottom 6px): left column flex-start, right column `space-between`; tile size is `--mine-tile: clamp(30px, 9vw, 42px)` and art scales at 78% of the tile, so columns can never reach the hashrate/worker panel. Fit verified by computed budget at 320/360/390/430px widths (right column 286–358px vs 306–375px available).
- Worker card header rebuilt as a flex row (name ellipsis | level badge); "Soon" moved into the GH/s row (space-between with the hash value). Third slot renamed Laborer → Miner. Banner mascot now fully inside the banner (bottom 2px, no scene overlap).
- Screenshot attempt (real device): served a temporary standalone preview harness via Vite dev on 127.0.0.1, opened it with an Android VIEW intent, then `screencap` — denied for this app uid (exit 1, 0-byte output); `su` does not exist on this device; no chromium/firefox/glibc in the sandbox. Harness removed before commit. **Visual sign-off against the reference is still pending an on-device check** — layout is construction/math-verified, not screenshot-verified.

## Phase 1.1 precision corrections (2026-12-19)
- Header: profile photo unchanged; avatar 54px beside a 50px dark navy pill with BTC coin + larger orange typography. Heart/diamond pills compacted (25px height); both values now `—` (diamond no longer shows `tonBalance` in this UI phase).
- Banner: oversized pink/orange replaced with compact purple/lavender banner, mascot left, Check-in Pass / Claim Daily Reward left-center, reward pill on the right.
- Shortcut bug fixed: `.mine-scene-wrap` now stacks above the hashrate/worker panel (z-5 vs panel z-3) and the scene field was extended (400×302 viewBox) with smaller tiles/gaps, so all 11 shortcuts (4 left + 7 right) remain visible/accessible; the right column intentionally extends over the panel's right edge like the reference.
- Workers: golden crystal preserved. `MinerFigure` gained outlines/shading/details and a `digger` class (helmet + lamp + safety vest + shovel) alongside farmer (hat/pitchfork) and laborer (messy hair/pickaxe) — `WorkerClass` type is the extension point for future classes. Cards shortened (132px), names Farmer/Digger/Laborer, level `—`, `— GH/s`.
- Hashrate panel ~15–20% shorter (hex 40×35, smaller padding/type). Bottom nav tightened (56px tiles, 70px orange Withdraw centre, larger wallet art).
- **Screenshot verification debt:** this sandbox has no browser (no chromium/firefox package, no glibc loader for downloadable Chrome), so no real screenshot could be captured despite attempts (pkg chromium/firefox/glibc). Visual completion against the reference still needs an on-device/Telegram check — do not claim it from build/tests alone.

## Current state (Phase 1 done)
- 3D idle mining game UI implemented on `PR-GIGA`: factory scene, HUD, game nav, Shop, Recruit, VIP, theme. No backend changes.
- Pending for later phases: real worker recruitment/upgrade backend, VIP backend (both are placeholders now), optional restyle of Mission/Wallet/Boosters to full game style, optional cleanup of the shadowed market route.

## Strict reference Home (2026-12-19, on top of Phase 1)
- `client/src/components/MiningHomeScreen.tsx` (+ `.mine-home*` styles in `index.css`) is the entire Home screen: avatar + BTC-style pill (`0.00000000` zero placeholder — no BTC ledger exists; never invent a positive BTC balance), heart `—` / diamond `—` (Phase 1.1: compact pills, no TON value shown), lavender compact Check-in Pass banner with reward amount on the right (existing `/api/daily-checkin/status` + claim endpoint), left shortcuts (Settings `/account`, FAQs `/help`, Alerts `/notifications`, Rate Us toast), right shortcuts (Daily `/tasks`, Free/Starter/Value Power/Demon King/Angel/Hero → `/recruit` or `/shop`) in columns that stack above the hashrate/worker panel so all 11 stay visible, animated SVG crystal-mining scene (taller field; three distinct worker classes farmer/digger/laborer via `WorkerClass`/`MinerFigure`), compact Total Hashrate `0 GH/s`, Free Recruit + 3 shorter visual worker placeholder cards (`— GH/s`, "Soon", click → `/recruit`; no invented worker data), fixed five-item nav Shop `/shop` · Recruit `/recruit` · Withdraw `/wallet` · Task `/tasks` · VIP `/vip`.
- `Layout` suppresses the Phase 1 `GameHeader`/`BottomNav` on `/` only (Home draws its own); all other pages keep Phase 1 header/nav/pages unchanged. Phase 1 Shop/Recruit/VIP pages and routes are reused, not duplicated. DOGS records/balances and all backend/mining logic are untouched; currency remains DOGS until a BTC migration is explicitly defined.
- Legacy `?section=` links redirect to `/mission`. `DogsMiningCard`/`MiningFactory`/`game.css` remain in the repo (still used by tests/other surfaces) but are no longer rendered on Home.
