# Changelog

## Docs — Phase 3.1 visual-review screenshot archived (2026-12-20, PR-GIGA)
- Added `docs/screenshots/phase31-current-ui.png`: the owner's exact on-device Phase 3.1 Mine-page screenshot (1080×2408, captured in Chrome ~393×876 CSS px), preserved at original resolution. Source device JPEG was transcoded to PNG losslessly (decoded pixels verified identical; no crop, enhancement or redraw). Documentation only — no application code, UI, backend or configuration changes.

## 3D tycoon Phase 3.1 — visual polish from on-device screenshot audit (2026-12-20, PR-GIGA)
- Based on a visual audit of the actual Phase 3 screenshot captured on the owner's Android phone (Chrome @ ~393×876 CSS px, read back from `/sdcard/DCIM/Screenshots/`). Scene-only changes in `MiningWorld3D.tsx`; header/shortcuts/banner/cards/nav, backend, APIs and layout untouched.
- **Coins readable again:** coin discs enlarged (r 0.20 → 0.24), tilt increased (`rotation-x` 0.45 → 1.05, faces toward camera), and the ring no longer spins a full 360° — it sways gently (`sin(t·0.4)·0.3`) so coins never pass edge-on as thin dashes.
- **Worker visibility:** Farmer moved front-left into clear view (`-1.55, 0.55, 1.55`, ry 1.25 for a 3/4 face to camera); Laborer moved clear of the crystal (`1.55, 0.55, -1.15`, ry -0.6); Digger nudged and re-angled (`1.4, 0.55, 0.9`, ry -1.15) for a 3/4 face. Left-side clutter separated: crates to (-2.4, 0.7), barrels to (-2.2, 2.2) and (-2.55, -0.5), left lantern to (-2.0, 1.05), sign moved right of the path (0.78, 2.5), small tree to (-2.6, 1.75).
- **Underside:** cone shortened (h 2.0 → 1.55, r 2.55 → 2.35, center y -1.35 → -1.12), warmer rock colors (#8a5f3d/#9a6c44/#96683f, dirt band #94643a), chunkier 18-segment facets, two small gold shards embedded in the front underside.
- **Backdrop:** mountains raised and widened with white snow caps (peaks now clear the island silhouette; previously fully occluded), sun moved inboard (-2.4, 3.55), clouds inset (bases -2.2 / 2.6) so none hide behind shortcut tiles.
- **Path:** disc shrunk (r 1.05/1.12 → 0.80/0.86) and warmed (#e3c188 → #d9a35f) so it no longer reads as a bright plate; stepping stones enlarged (r 0.22) and darkened (#b57e3e) for contrast.
- **Tests/build:** `tsc` pass; 23/23 node tests pass (new Phase 3.1 test); production `vite build` + server esbuild pass (three-vendor unchanged 887 kB). Dev preview refreshed on-device. PR-GIGA only; not deployed.

## 3D tycoon transformation Phase 3 — chibi workers, resized crystal, island detail (2026-12-20, PR-GIGA)
- **Crystal resized (owner feedback: oversized):** main shard reduced (~0.82r/2.1y → 0.58r/1.85y, top now ~2.7 world units vs ~3.8), side shards and sparkle ring scaled down to match; coin ring lowered (y 3.05 → 2.55) and the gold point light softened (intensity 14 → 10, y 2.3 → 1.9). Crystal sits in proportion to the island and workers again.
- **Proper 3D chibi workers (new `Worker`/`WorkerRig` in `MiningWorld3D.tsx`):** primitive-built characters (~1.05 units tall, big-head proportions) with boots, legs, torso, belt, shoulder-pivot arms, eyes/cheeks and per-class identity — Farmer (straw hat, dungaree bib, pitchfork), Digger (yellow hard hat, orange vest, shovel), Slave/laborer (messy hair tuft, worn tan clothes, torus-arc pickaxe). Idle animation via `useFrame`: right-arm tool swing (`rotation.x` oscillation), left-arm counter-sway, body bob/rock/lean. Placed around the crystal facing inward (3/4 toward camera), blob shadows beneath. **GSAP** bounce drop-in entrance for the worker group on mount (skipped under reduced-motion) — first real GSAP usage; chunk grows accordingly.
- **Machinery animation upgrades:** drill rod now spins (visible crank) while bobbing; mine cart body gently rocks; lanterns flicker (per-lantern emissive phase). Crystal pulse and coin ring retained at the new scale.
- **Island depth/detail:** stepped grass rim band, stepping-stone path, mine tunnel entrance with timber frame (back-left), wooden sign at path start, 2 barrels, bushes, grass tufts, and stray gold crystal shards. Mobile layout, shortcuts, nav and all UI unchanged; scene still fetches no data and invents no values (worker cards/hashrate remain placeholders until Phase 4 real-data wiring).
- **Tests/build:** `tsc` pass; 22/22 node tests pass (new Phase 3 test: all three worker variants, torus pickaxe, GSAP bounce entrance, still no `/api/` in scene); production `vite build` + server esbuild pass (`three-vendor` 887 kB / 246 kB gzip incl. GSAP, lazy-loaded with Mine canvas only). Dev preview refreshed on-device for visual approval. Not deployed; PR-GIGA only.

## 3D tycoon transformation Phase 2 — real-time 3D mining island (2026-12-20, PR-GIGA)
- **New 3D world:** `client/src/components/tycoon/MiningWorld3D.tsx` — an original React Three Fiber scene built only from Three.js primitives (no imported models/textures, no copied assets): floating island (grass plateau, dirt band, rocky underside cone with side rocks), pulsing golden crystal cluster with orbiting sparkles and a warm point light, animated drill rig, mine cart with gold nuggets, crates, glowing lanterns, trees/rocks/flowers, dirt path, sun + drifting cloud blobs + fantasy mountains, and a slowly spinning/bobbing ring of floating BTC coins. ~60 meshes total.
- **Performance (low-end Android):** fake blob shadows instead of shadow maps, no post-processing, `flat` tone mapping, DPR capped `[1, 1.75]`, `powerPreference: "low-power"`, render loop pauses when the document is hidden, static single frame under `prefers-reduced-motion`, and `touch-action: pan-y` so page scroll still works over the canvas.
- **Integration:** `MiningHomeScreen` mounts the canvas (via `React.lazy`) inside the existing `.mine-scene-wrap` slot between the shortcut columns. WebGL support is detected up front and an error boundary wraps the canvas; the previous SVG `MiningScene` is the Suspense/loading fallback and the WebGL-unavailable fallback (unchanged). Layout, header, banner, shortcuts, hashrate placeholder, worker cards, bottom nav, check-in endpoints and all routes are untouched. The 3D component fetches no data and invents no balances/hashrate/rewards — real mining-data wiring is Phase 4, animated 3D workers Phase 3.
- **Chunking:** `vite.config.ts` gains a `three-vendor` manual chunk (`three`, `@react-three/fiber`, `gsap`) per approval — production build emits it at 816 kB (218 kB gzip) loaded only with the lazy Mine canvas (scene chunk itself 11 kB), so other pages pay nothing.
- **Commit bundling:** this phase is committed together with the tooling setup commit (`e237ca5`) on `PR-GIGA` only — not pushed to `main`, not deployed.
- **Tests:** `tsc` pass; 21/21 node tests pass (new Phase 2 test: lazy import, WebGL detection/fallback retained, scene has no API calls, three-vendor chunk declared); `vite build` + server esbuild bundle pass. On-device preview restarted for screenshot verification (sandbox still cannot screencap). Not deployed.

## Summer Engine prompt pack (docs only, 2026-12-19)
- Added `SUMMER_PROMPT_PACK.md`: a complete copy-paste prompt pack for building the original 3D tycoon Dogesh Miner inside the Summer Engine desktop app — master brief/`/game-design` opener, 9 sequential agent prompts (island world → crystal/machinery → worker concept→3D→rig pipeline per class → coins/ambience → HUD → banner/side menus → hashrate/worker collection → bottom nav + placeholder screens → polish/mobile/publish), a Studio asset-prompt library (crystal, cart, drill, trees, worker concepts/portraits, icon set, banner mascot, audio), guardrails (original IP, placeholder economy, low-poly mobile perf) and a screenshot acceptance checklist. Verified against current Summer docs (search API + art-system pages): image-to-3D rigging, character/prop/organic skills, 239k asset library, style presets, Design-mode screenshot loop.
- No code, backend or UI changes. The React Telegram Mini App remains production; the Summer project is a separate 3D game version built by the owner in the Summer desktop app (this sandbox cannot run Summer). Not deployed.

## 3D cartoon tycoon island redesign — Mine screen (2026-12-19, PR-GIGA + main)
- **Direction change (supersedes the futuristic facility design):** Home rebuilt as a colorful 3D cartoon tycoon idle mining game on a fantasy island. The sci-fi facility scene, HUD stats panel and Mine/Shop/Recruit/Tasks/Wallet nav are replaced by: avatar + BTC pill header with compact heart/diamond pills (`—` placeholders), purple-gold Check-in Pass banner with mascot and right-side reward, a floating-island mining world (day sky, sun, drifting clouds, fantasy mountains, grass island top with rocky underside cone, trees/flowers, drill rig, mine cart with gold, crates, glowing lanterns, golden crystal centerpiece with animated miners and floating BTC coins), contained left shortcuts (Settings/FAQs/Alerts/Rate Us) and right shortcuts (Daily/Free/Starter/Value Power/Demon King/Angel/Hero) that never overlap the scene panels, compact Total Hashrate panel (`0 GH/s`), worker collection (Free Recruit + Farmer/Digger/Slave slots with rarity gem/border design — COMMON/RARE/EPIC — compact inventory cards, `— GH/s`, click-through to `/recruit`), and the five-item tycoon bottom nav (Shop/Recruit/**Withdraw** centre/Task/VIP) with existing routes.
- **Architecture for growth:** `MinerFigure` classes (farmer/digger/ragged) are the visual slots for future worker types (Miner, Engineer, Hero, Premium…); rarity is class design only — no worker records, hashrates, or earnings invented. BTC pill stays `0.00000000` (no BTC ledger; DOGS preserved). Check-in reuses existing endpoints; backend/schema/mining math/auth/balances/routes untouched.
- **Staged rollout:** this stage is the Mine screen. Adapting Shop/Recruit/Tasks/Wallet/VIP pages to the same tycoon visual identity is the next sequential stage (they currently keep the Phase 1 game theme and all functionality).
- **Tests:** `tsc` pass, 20/20 node tests pass (Home test updated to the tycoon spec), `vite build` pass. On-device preview restarted for screenshot verification (sandbox still cannot screencap; harness temp/git-excluded). Not deployed.

## Original 3D facility redesign — Home (2026-12-19, PR-GIGA + main)
- **Complete original redesign (no reference-game layout reuse):** Home is now a futuristic Bitcoin mining facility — deep navy/near-black metallic world with cyan/amber accents. `FacilityScene` (in `MiningHomeScreen.tsx`): paneled facility wall with vents and LED strips, perspective grid floor, two mining rigs with spinning cooling fans and blinking LEDs, a central golden BTC core on a metallic pedestal with counter-rotating energy rings, animated dashed energy arcs core→rigs, engineers (new headset/tablet Engineer class) working the rigs, floating BTC particles/coins. Animations are transform/opacity/ stroke-dash only, with a `prefers-reduced-motion` fallback.
- **HUD:** preserved profile photo with level badge (real `/api/xp/status` when enabled, otherwise "Lv —"), player name, metallic BTC pill (`0.00000000` zero placeholder — no BTC ledger exists; DOGS balances untouched), and a mining status bar (ONLINE/OFFLINE + hashrate + rate from real `/api/mining/state`).
- **Statistics:** Total Hashrate hero stat (real `powerGh`), Earning Rate + Accrued (real DOGS values via existing shared/miningCalc display helpers), BTC Earned + Active Workers as honest placeholders (`0.00000000` / `—`), live session progress bar, and the preserved Start Mining / Claim + Daily Check-in actions (existing endpoints, server-authoritative). Utility strip (Settings/FAQs/Alerts/Rate Us) retained.
- **Crew & equipment:** Free Recruit entry + three worker slots (Basic Miner / Engineer / Specialist visual classes via `WORKER_SLOTS` + `WorkerClass`/`MinerFigure`, ready for future classes; `— GH/s`, Lv —, STANDBY, locked upgrade marker) and three equipment slots (Rig/Cooling/Power Core, OFFLINE) — all click through to the existing `/recruit`/`/shop` pages. No worker records or values invented.
- **Navigation:** premium fixed five-item bar — Mine `/` · Shop `/shop` · Recruit `/recruit` · Tasks `/tasks` · Wallet `/wallet` (existing routes), custom icons, cyan active glow, safe-area padding. The previous reference-style side shortcut columns and heart/diamond row are removed on Home per the new original design; their routes remain reachable (utilities strip, check-in action, nav).
- **Scope:** UI only — no backend, schema, mining-math, referral, withdrawal, auth or balance changes. **Tests:** `tsc` pass, 20/20 node tests pass (Home test updated to the facility spec), `vite build` pass. Visual check via the on-device preview harness (temp, git-excluded; sandbox still cannot screencap). Pushed to `PR-GIGA` and, per the redesign brief's target-branch instruction, also created `main` at the same commit (it did not exist on the remote). Not deployed.

## Premium 3D game-environment pass — Home (2026-12-19, PR-GIGA)
- **Mining world depth:** layered scene — starfield + distant purple mountains + radial golden crystal glow behind the crystal, background machinery (A-frame drill rig left, mine cart with gold nuggets right, stacked crates), glowing foreground lanterns, existing crystal/miners/floating coins retained and animated. **HUD polish:** purple-navy glossy balance pill, purple→gold check-in banner, richer midnight panel with gold top highlight, beveled glossy shortcut tiles, solid dark bottom-nav bar with gold top edge. Header (photo preserved, BTC pill, `—` heart/diamond), separated layout areas, contained shortcuts, compact worker cards (Farmer/Digger/Miner classes via `WorkerClass`, ready for future classes) and five-item nav all retained from 1.1–1.4.
- **Generated raster assets unavailable:** five `generate_image` attempts (scene + 3 workers + retry) all failed with provider "Invalid credential" in this environment, so no generated PNGs are used; the premium pass is crafted SVG/CSS layering instead. If the credential is fixed later, `.mine-scene-img`/`.mine-worker-art-img` cover classes are ready to drop raster art into without layout changes.
- **Tests:** `tsc` pass, 20/20 node tests pass, `vite build` pass. On-device preview harness restarted (temp, git-excluded) for the user's screenshot check; sandbox still cannot screencap. Backend/database/mining logic/routes/balances unchanged; nothing deployed.

## Phase 1.4 worker-card height/squeeze fix (2026-12-19, PR-GIGA)
- From the 1.3 device screenshot comparison: worker cards were still tall because the figure SVG (`height:100%`) sized itself by aspect ratio (~110px) inside the flex column, overriding the intended compact height. Art area is now a fixed 62px (54px ≤360px), bringing cards to ~130px. The GH/s row was squeezed by the "Soon" pill; "Soon" moved inside the timer pill and the GH/s row is now a single centered `# — GH/s` like the reference.
- **Tests:** `tsc` pass, 20/20 node tests pass, `vite build` pass. Preview harness (temp, git-excluded) still serving on-device at 127.0.0.1:5173 for re-check; nothing deployed, backend unchanged.

## Phase 1.3 Home polish from device screenshot (2026-12-19, PR-GIGA)
- Compared the Phase 1.2 device screenshot against the reference: banner fully visible, all 11 shortcuts visible and clear of the panel, worker names unclipped — those fixes held. Remaining issues fixed: (1) scene field was stretched with the crystal small at the top and a large empty green area below — scene aspect tightened to 400/340 and the crystal+miners group scaled ×1.26 to fill it (composition preserved), bottom-left miner un-tilted; tiles use `--mine-tile: clamp(30px, 8.6vw, 38px)` so columns still fit inside the scene at 320–430px (computed); (2) worker cards still tall with the GH/s row squeezed at the fold — cards shortened to 118px (112px ≤360px), smaller art area/plus icon, hex badge `flex: 0 0 auto` so it no longer squashes, bottom padding raised to 112px so the fixed nav never covers the last row when scrolled.
- **Tests:** `tsc` pass, 20/20 node tests pass, `vite build` pass. Visual check: user device screenshot of a local preview harness (harness files are temp/uncommitted; server left running on the device for re-check). Backend/routes/balances unchanged; nothing deployed.

## Phase 1.2 layout restructure — Home mining screen (2026-12-19, PR-GIGA)
- **Root causes fixed (from the 1.1 device screenshot):** (1) banner bottom clipped by the scene — removed all negative-margin overlaps between banner → scene → hashrate panel and kept the mascot fully inside the banner; (2) right shortcuts (Demon King/Angel/Hero) overlapping worker cards — columns are now fully contained inside a dedicated scene area (`aspect-ratio: 400/360`, `min-height: 318px`, SVG slices to fill; crystal/miners preserved in the upper field, taller field below), tiles sized by `--mine-tile: clamp(30px, 9vw, 42px)` with icons at 78% of tile, right column distributed with `space-between` inside the scene only, so no shortcut can enter the hashrate/worker sections at any width (computed fit verified at 320/360/390/430px); (3) worker names crushed by absolute badges — card header is now a flex row (name | level badge), "Soon" moved into the GH/s row.
- Header/banner/hashrate/nav/worker artwork from 1.1 otherwise retained; profile photo and golden crystal preserved. Backend, database, mining logic, balances and routes unchanged. Nothing deployed.
- **Tests:** `tsc` pass, 20/20 node tests pass, `vite build` pass.
- **Screenshot:** attempted for real — served the screen via a temporary Vite preview harness, opened it on the device browser through an Android VIEW intent, but `screencap` is denied for this app uid, there is no `su` on the device, and no chromium/firefox/glibc exists in the sandbox. Harness deleted before commit. Visual sign-off against the reference therefore still needs an on-device screenshot check; do not treat build/tests as visual approval.

## Phase 1.1 UI precision corrections — Home mining screen (2026-12-19, PR-GIGA)
- **Header:** profile photo unchanged; avatar (54px) beside a taller dark-navy pill with BTC coin and larger orange typography, matched to reference proportions. **Heart/diamond:** compact 25px pills, both values now `—` (diamond no longer displays the TON balance in this UI phase; no new functionality).
- **Check-in Pass banner:** replaced the oversized pink/orange banner with a compact purple/lavender banner — mascot left, "Check-in Pass" / "Claim Daily Reward" left-center, reward amount pill on the right. Claim still uses the existing daily check-in endpoints.
- **Shortcut visibility bug fixed:** the hashrate/worker panel could cover the side columns. Scene wrap now stacks above the panel, the mining field is taller (400×302), and tiles/gaps are smaller — all 11 shortcuts (Settings, FAQs, Alerts, Rate Us + Daily, Free, Starter, Value Power, Demon King, Angel, Hero) stay visible and tappable; right column extends over the panel edge like the reference.
- **Workers:** golden crystal scene preserved. `MinerFigure` artwork upgraded (outlines, shading, tool/clothing detail) with three distinct visual classes — Farmer (straw hat, pitchfork), Digger (helmet+lamp, vest, shovel), Laborer (messy hair, pickaxe) — via a `WorkerClass` type ready for future classes. No worker records or hashrates invented (`— GH/s`, level `—`).
- **Worker cards:** shortened to 132px (122px ≤360px), clear class names, level badge, compact timer row, orange GH/s bottom section; Free Recruit matched.
- **Hashrate panel:** ~15–20% shorter (smaller hex icon/padding/type), orange typography preserved. **Bottom nav:** tightened to reference proportions — white rounded tiles, larger illustrated icons, prominent central orange Withdraw with larger wallet art, safe-area spacing kept.
- **Tests:** `tsc` pass, 20/20 node tests pass, `vite build` pass. **Screenshot:** not captured — this sandbox has no browser (chromium/firefox/glibc unavailable; attempts made), so visual sign-off against the reference still needs an on-device check. Backend, PostgreSQL, balances, mining/referral/withdrawal logic and routes unchanged; nothing deployed.

## Phase 1 — 3D idle mining game UI (2026-12-19, PR-GIGA)
- **Branch note:** the repository has no `main` branch; all work went to the default branch `PR-GIGA`. `main` was not created or modified, and nothing was deployed. No backend, database, auth, mining, referral or withdrawal logic changed. The app currency is DOGS (not BTC); every value shown comes from existing APIs.
- **3D factory scene (`MiningFactory.tsx` + `client/src/game.css`):** industrial factory with layered CSS 3D perspective (grid floor, hall girders, lamps, conveyor belt with moving ore), 4 animated mining rigs (spinning fans, screen bars, blinking LEDs, smoke), animated SVG workers (walk, bob, pickaxe swing) and the existing animated Axionet core token in the centre. CSS/SVG only — no WebGL or canvas, so it renders on every device and animates only transform/opacity; `prefers-reduced-motion` stops the animation. Idle scene pauses when mining is off.
- **Home mining hero (`DogsMiningCard`):** total balance, Miner ON/OFF, `+X.XX/h` on top; factory scene with token; status line; Start/Claim button; daily +0.50 GH chip; 4 live stats (Total Hashrate, Earning Rate, Total Mined from mining rewards in `/api/earnings`, Production). Existing mining endpoints, 4h sessions and 1 GH = 0.42 DOGS/hour are unchanged.
- **Game HUD (`GameHeader`):** avatar with level badge (left), DOGS balance + GH/MINING status (centre), Leaderboard and Tasks buttons (right). Reads `/api/auth/user`, `/api/mining/state`, `/api/xp/status`.
- **Game navigation (`BottomNav`):** Mine (`/`) · Shop (`/shop`) · Recruit (`/recruit`) · Tasks (`/tasks`) · Wallet (`/wallet`). Double-tap Mine still opens `/admin`. Friends moved from the tab bar to the Home menu and the Recruit invite flow.
- **Workers (`game/workers.ts`, `/recruit`):** roster derived from real `powerGh` (equal shares, sum equals `powerGh`), production from existing `hourlyDogs`/`sessionDogs`. Cards show worker avatar, name, role, level, GH, `+/h`, `+/4h`, status (Working/Standby) and disabled Upgrade (Phase 2). Up to 6 slots; locked slots are labelled placeholders. Invite a friend opens the real `/affiliates` flow (+1 GH per active friend).
- **Shop (`/shop`):** game-style hub with Workers / Equipment / Boosts tabs. Links to Recruit and Boosters; Power Packs and Ad Boosts show real `/api/shop/catalogue` and `/api/boosters/status` data. Equipment and direct worker purchase are disabled "Phase 2" placeholders — no fake purchases or balances.
- **Home menu:** six shortcuts (Referrals, Daily Check-in, Mining Boosts, VIP, Leaderboard, Settings). Existing Home sections (today/streak/tasks cards, withdrawals ticker, featured tasks, promo, Telegram earnings) stay.
- **VIP (`/vip`):** honest "VIP is not live yet" page with real level/balance and planned perks.
- **Theme:** `.game-shell` steel-grid background and steel panel restyle for existing cards; Balance Dashboard keeps its own design, Wallet unchanged.
- **Tests:** `tests/ui-redesign.test.ts` updated for the new navigation, factory scene, HUD, worker roster and placeholder honesty; `npm run check` pass, 19/19 node tests pass, `npx vite build` pass. The UI was not viewed in a browser.

## Home screen mining game UI replacement (2026-12-19, PR-GIGA)
- **Home replaced (UI only):** the old dashboard stack (balance/mining card, reference stats, live withdrawals, featured tasks, promo code, Telegram earnings) is removed from Home and replaced with a colorful idle-mining game screen matching the reference layout: avatar + BTC-style balance pill, heart/diamond row, Check-in Pass banner, left shortcuts (Settings, FAQs, Alerts, Rate Us), right shortcuts (Daily, Free, Starter, Value Power, Demon King, Angel, Hero), central animated SVG mining scene (golden crystal rock + miners), Total Hashrate panel, Free Recruit + three worker placeholder cards, and a fixed five-item bottom nav (Shop → `/shop`, Recruit → `/recruit`, Withdraw → `/wallet`, Task → `/tasks`, VIP → `/vip`, the Phase 1 pages). Shared `GameHeader`/`BottomNav` are hidden on `/` only; every other page (including Phase 1 Shop/Recruit/VIP) is unchanged. Note: this supersedes the Phase 1 Home hero/menu and its "existing Home sections stay" decision for the Home screen only — `DogsMiningCard`/`MiningFactory` and all other components remain in the repo.
- **No invented data:** BTC pill is a zero placeholder (`0.00000000`, no BTC ledger exists yet), hearts show `—`, Total Hashrate shows `0 GH/s` and worker cards are visual placeholders (`— GH/s`, "Soon") — no fake balances, workers, or hashrates. Real data used: avatar, diamond = real TON balance, check-in banner reuses `/api/daily-checkin/status` + `/api/missions/daily-checkin/claim`.
- **Backend preserved:** no changes to `server/`, `shared/`, `migrations/`, mining/reward calculations, APIs, auth, or DOGS balances/records. Removed Home components remain in the repo for future integration. Project memory recorded in `AI_PROJECT_MEMORY.md`.
- **Tests:** `tests/ui-redesign.test.ts` updated (Home uses `MiningHomeScreen`, five-item nav, no invented 155 GH/s), plus `pnpm check` and `pnpm build`.

## Mining token smaller + stronger animation (2026-12-19, PR-GIGA)
- Home mining image reduced from 168px to 122px (was too large) and its float/glow/tap animations made slightly more visible (same keyframe behaviour as the old Mine card). Tap on the token still starts a session when idle.
- **Tests:** `pnpm check` pass, `pnpm build` pass.

## Mining token animation (2026-12-18, PR-GIGA)
- The Home mining image is no longer static: it reuses the float + glow animation from the old Mine card, a squash/rotate animation on tap, and the burst of light points. Tapping the token also starts a session when none is running.
- **Files modified:** `client/src/components/HomeMiningSection.tsx`.
- **Tests:** `pnpm check` pass, `pnpm build` pass.

## Balance Dashboard → Wallet, Axionet mining layout, 4h sessions, Friends tab (2026-12-18, PR-GIGA)
- **Balance Dashboard restored on Wallet:** original Balance Dashboard layout/styling (BALANCE header + streak chip, big DOGS balance, withdrawal progress bar, TODAY/EARNED/RANK strip, Payout Proof + Withdraw, optional earnings period card) replaces the old Wallet balance card; Wallet tiles, today's earnings, Activity/Payouts history, weekly chart, market card, Deposit and Withdraw popups are unchanged.
- **DOGS market valuation:** dashboard shows current DOGS price and Total Value = DOGS Balance × Current DOGS Market Price. Prices come from the existing `/api/market/prices` proxy (120s server cache), whose CoinGecko query now also requests the `dogs` id; missing/failed price data shows `unavailable` / `—` and no valuation is invented. USD is display-only, never an earning currency.
- **Home:** complete Balance Dashboard removed from Home. Mining section is now a full-width, card-free Axionet-style layout: Total balance → DOGS balance → Miner ON/OFF → dynamic `+X.XXXX DOGS/h` → centered `/assets/axionet-mining.webp` → “Tap to start your 4 hours session” → Start Mining/Claim button (+ existing daily +0.5 GH bonus chip). No outer box, border or background.
- **Mining sessions: 4 hours:** `MINING_SESSION_SECONDS` changed from 6h to 4h in `shared/miningCalc.ts` (`sessionDogs = GH × 0.42 × 4`); `/api/mining/*` endpoints, claim security (server-side recompute, conditional reset, no duplicate claims) and all other DOGS rules (+1 GH per referral, +0.5 GH daily bonus, 25 DOGS task rewards, 500–1000 DOGS withdrawal limits, 7% fee) are unchanged. Live accrued DOGS and remaining time tick on Home.
- **Navigation:** separate Mining/Farm page removed (`/mine` route, `pages/Mine.tsx`, `GameFarmingSection.tsx`, `FarmSections.tsx`; in-app ad links now go to Home’s ad section). Bottom nav is Home · Friends (`/affiliates`, existing Friends page) · Boosters · Wallet. Help still says the session lasts 4 hours.
- **Tests:** `tests/dogs-mining.test.ts`, `tests/market-valuation.test.ts`, `tests/ui-redesign.test.ts`, plus `pnpm check` and `pnpm build`.

## Home/Farm cleanup + Shop page removal (2026-12-18, PR-GIGA)
- **Home removed:** Invite & Earn, Leaderboard preview, Recent Activity, How Rewards Work and the market cards (Live Market, Market Cap, Kaspa Network, Crypto News). Home now: Balance Dashboard → DOGS Mining card → Today/Earning-rate, Streak, Tasks, Bonus spins, Boosters, Level (when enabled) → Live withdrawals → Featured tasks → Promo → Telegram earnings.
- **Farm (`/mine`) removed:** Today stats, Overview, How to earn, Activity sections (and their now-unused components). Page keeps the ad-claim card and the optional Boosters shortcut.
- **Shop deleted from the app:** `/shop` route, Shop bottom-nav tab (nav is now Home · Farm · Boosters · Wallet) and `client/src/pages/Shop.tsx`. The shop backend (`/api/shop/*`, `user_plans` data) is intentionally left intact so no balances/history are lost, and Power Packs remain purchasable in the Boosters tab.
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass, `tests/dogs-mining.test.ts` 6/6 pass.

## DOGS-only currency migration (2026-12-17, PR-GIGA)
- **Branch:** all work on `PR-GIGA` (fast-forwarded to the previous feature head first; `main` untouched, nothing deployed, no production DB/balances modified).
- **Mining:** GH-based DOGS mining replaces the 1-hour USD farming cycle — `shared/miningCalc.ts` (1 GH = 0.42 DOGS/hr, 6h sessions, elapsed-time accrual), additive `mining_power_gh`/`mining_referral_gh_granted`/`mining_bonus_last_at` columns, `/api/mining/state|start|claim|daily-bonus` (referral +1 GH lazy-idempotent, daily +0.5 GH with 24h server cooldown, conditional-reset claim), new `DogsMiningCard` on Home. `/api/farming/*` removed.
- **Tasks:** verified channel/bot tasks pay a fixed 25 DOGS (payout + display mirror); other task defaults rescaled ×40.
- **Withdrawals:** server-enforced 500–1000 DOGS, 7% fee (constants in `miningCalc`), TON-wallet destination labels; settings display defaults updated to 500/7.
- **Display sweep:** DOGS 2-decimal formatting everywhere user-facing (`lib/currency.ts`, `formatUserReward` → 2dp); spin/booster/XP/shop reward defaults and caps rescaled ×40 to DOGS scale; server notification texts in DOGS. Market price quotes remain $ (external data, not earnings). Internal storage keys/codes (`usd_balance` column, `earnings.currency='GRAM'`, `*_usd` setting keys) intentionally retained — see `DOGS_MIGRATION_AUDIT.md` for the full audit, prod-settings action list, and the existing-balance decision that still needs owner approval before any production migration.
- **Tests:** `tests/dogs-mining.test.ts` 6/6 pass (1 GH, 3.1 GH spec example, session cap, withdrawal quote), `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass.

## Home top restructure + Clover farming card (2026-12-17)
- **Home:** the reference-style hero (balance section, Earn Center card and the Mine/Tasks/Wallet/Ranks/Invite/News quick-action buttons underneath it) is removed entirely. The Balance Dashboard now sits at the top of Home, with all other sections below it unchanged.
- **USD Farming card:** the exact farming card from `szxzyz/cloverbounty` (`main`, `GameFarmingSection.tsx` — 1-hour cycle, $0.0015 reward, Start/Claim with progress) is pasted into the app as `UsdFarmingCard` directly below the Balance Dashboard. Its backend was ported with it: `mining_*` user columns (additive migration) and `GET /api/farming/state`, `POST /api/farming/start`, `POST /api/farming/claim` (conditional reset prevents double-claims; earnings row `source='farming'`, currency GRAM for chart compatibility, plus a notification). The Farm page's tone-bucket claim card is unchanged.
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass.

## Header/Balance/Home-icon polish (2026-12-17)
- **Bottom nav:** Home icon replaced with a line-style home glyph matching Farm/Shop/Boosters/Wallet (the old clapperboard icon was inconsistent).
- **BalanceDashboard:** restyled after the new hero — big GRAM number with small GRAM suffix, `= $X.XX USD` line underneath (GRAM is credited 1:1 from USD-denominated rewards, verified in withdrawal code), green-dot "+N GRAM accruing" pill when today's earnings > 0, existing withdrawal progress bar kept, and a TODAY / EARNED / RANK stats strip (today summed from `/api/earnings`, rank from `/api/leaderboard`).
- **Header:** full-width bar, balance pill and reset-timer banner removed. Header is now floating round buttons only (ChatGPT-style): Tasks (with badge) + Leaderboard at top-left, profile avatar at top-right; content still offsets via measured `--header-height`.
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass.

## Slice S9 — Live statistics (2026-12-17) — roadmap complete
- **Backend proxies (server-side cache, auth-required):** `GET /api/market/prices` (CoinGecko markets: Kaspa/BTC/ETH/USDC/BNB USD + 24h change + rank, 120s cache), `GET /api/market/chart?range=1D|7D|30D|90D` (CoinGecko market_chart, 120s cache), `GET /api/market/kaspa` (api.kaspa.org hashrate/blockreward/marketcap, 60s cache), `GET /api/market/news` (Cointelegraph RSS parsed server-side, 15min cache, UTM stripped). Upstream failure returns 502 and the UI shows "unavailable" — no stale or invented values. Verified live during planning; difficulty/next-cut fields are omitted because the public Kaspa API has no difficulty endpoint (404 verified).
- **UX:** Home gains Live Market (price, 24h change, sparkline chart, range chips, low/high), Market Cap, Kaspa Network and News preview cards; Wallet gains a Market tile + live chart card; new `/news` page lists real headlines linking to the publisher. Hero quick actions include News (3-col grid).
- **Deferred with reasons:** Block Race Ledger (needs chain-tip polling + numeric plan hash rates — no TH/s field on plans yet), Tasks dwell-reward news row (no dwell verification backend; news stays read-only), App Lock/Appearance/Delete Account (PHASE3_PLAN §8).
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass. **Roadmap S1–S9 complete** on `feat/ui-migration`; `main` untouched, nothing deployed.

## Slice S8 — Wallet completion (2026-12-17)
- Wallet tiles (Withdraw / Address with saved-address preview / History scroll / Deposit), Today's-earnings row, Earned-this-week chart from `/api/earnings/chart`, history anchor. Withdraw popup gains numbered step labels (1 Payout method, 2 Address, 3 Amount); all validation/eligibility logic unchanged. Market tile deferred to S9 (needs live price API).
- **Tests:** `pnpm check` pass, `pnpm build` pass.

## Slice S7 — Shop, Rigs, Power Packs, Membership (2026-12-17)
- **Backend:** new `user_plans` table. Settings `shop_enabled` (default false), `shop_plans_json`, `shop_per_user_daily_cap_usd` (default $0.02), `shop_global_daily_cap_usd` (default $5) — validated on save (effective rate ≤ $0.05/day/plan). `GET /api/shop/catalogue` (plans, active plans with live accrual, TON balance, caps), `POST /api/shop/purchase` (TON debit in tx with row locks, timed-plan extension, forever duplicate guard, notification), `POST /api/shop/claim` (accrual computed server-side from elapsed days, per-user + global daily caps enforced, credits USD with `shop_accrual` earnings). Admin UI section added.
- **UX:** `/shop` page (your-plans claim card, Miners/Membership tabs, forever highlight card, plan cards with confirm-before-buy and no-refund terms, active-boosts list), Boosters Power Packs tab now lists real purchasable packs, Account PREMIUM chip for active memberships. Bottom navigation is now the reference set: **Home · Farm · Shop · Boosters · Wallet** (Tasks/Account remain reachable via header avatar, quick actions and Home cards).
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass. Remove Ads remains dropped (documented in PHASE3_PLAN).

## Slice S6 — XP, Achievements, Notifications, Account completion (2026-12-17)
- **Backend:** additive `users.xp/display_name/display_photo_url` columns; new `user_level_rewards`, `user_achievements`, `user_notifications` tables. `GET /api/xp/status` lazily derives XP from lifetime counters (ads/tasks/check-ins/referrals), watermarks `users.xp`, credits level-up + achievement USD rewards exactly once (unique rows, tx locks) with notifications. Settings (all default disabled): `xp_enabled`, per-source XP, `level_thresholds_json`, `level_rewards_json` (≤$0.01), `achievements_json` (≤$0.01) — validated on save. `GET /api/notifications`, `POST /api/notifications/read`, `POST /api/profile/update` (display-name/photo overrides with validation; Telegram login overwrites firstName/photo, so overrides take precedence in Account/Header/Leaderboard). Spin and booster credits now also write notifications. Admin UI section added.
- **UX:** `/notifications` page (marks read on open), `/help` page (About/Earning/FAQ/Terms/Privacy, numbers from settings, support link from config), Account completion (edit-profile form, LV badge, XP progress + level-rewards + achievements sections, Notification Center badge, Language switcher (en/ru), Currency USD row, Clear cache, Erase local data, Sign Out via existing `/api/logout`), Home level preview card. App Lock/Appearance/Delete Account remain unimplemented (documented, no fake rows).
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass. No existing balance/history data changed (XP watermark starts at 0; evaluation is additive).

## Slice S5 — Boosters (fixed USD bonus) (2026-12-17)
- **Backend:** new `user_boosters` table. Settings `boosters_enabled` (default false) + `boosters_json` (validated: 1–8 items, adsRequired 1–20, bonus ≤ $0.0025, duration 1–24h). Endpoints: `GET /api/boosters/status` (progress computed live from verified `ad_watch` earnings since cycle start; today-bonus total), `POST /api/boosters/select` (one target at a time), `POST /api/boosters/evaluate` (24h partial-progress expiry; completion credits the fixed bonus once per cycle in a transaction, `earnings` source `booster_bonus`). The existing ad-watch path was not modified. Admin UI section added.
- **UX:** `/boosters` page (state card, Ad Boosts/Power Packs tabs — packs tab honestly routes to Shop slice with a real Deposit action, boost cards with progress/bonus/duration, how-it-works), Home + Farm entry cards shown only when enabled.
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass.

## Slice S4 — Bonus Spin Wheel (2026-12-17)
- **Backend:** new `bonus_spins` table (schema + migration, unique user+period). `GET /api/bonus/spin/status`, `POST /api/bonus/spin` (transaction with row lock; weighted server-side pick; USD credit + `earnings` row `source='bonus_spin'` in the same tx; extra_spin grants +1). Admin settings `spin_enabled` (default false), `spin_free_per_day` (0–3), `spin_bonus_on_referral` (0–1), `spin_segments_json` — validated on save: 3–12 segments, segment ≤ $0.0025, expected value ≤ $0.0005/spin. Admin UI section added.
- **UX:** `/spin` page matching the Bonus Wheel reference screenshots (jackpot banner, animated SVG wheel, credits card, SPIN button, prize table with rarities) in Balance Dashboard chrome; Home spins card, Tasks "Spin Wheel Once" row and Account row appear/link when enabled. Disabled state is an honest off-card, not a dead button.
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass.

## Slices S2–S3 — Farm page + Tasks header (2026-12-17)
- **S2 Farm (`/mine`):** today-stats card (ad-slot squares from `adsWatchedToday` vs hourly limit, per-hour earning, next UTC reset), existing claim card unchanged, Session Overview (7-day bars from `/api/earnings/chart`, week/total earned, ads today, last payout date from `/api/withdrawals`, History → Wallet), How-to-earn stepper derived from real ad counters/limits, Activity card (per-hour/per-ad/streak/tasks-ready). No fake session/hash-rate.
- **S3 Tasks (`/mission`, `/tasks`):** reference progress header (complete/total + ready counts and dots from `/api/missions/status`, reset countdown to next 06:30/18:30 UTC) and quick rows (Daily login, Watch rewarded ad with settings amount, Daily quests) linking to the real flows. Existing Mission content below unchanged.
- **Tests:** `pnpm check` pass, `pnpm build` pass (per slice).

## Slice S1 — Home completion (2026-12-17)
- **Header (per reference):** payouts shortcut replaced with Tasks button (live ready-count badge from `/api/missions/status`) and Trophy → `/leaderboard`; balance pill and avatar→Account kept. Payout Proof remains reachable from BalanceDashboard/Wallet.
- **Offline toast:** new `NetworkToast` (navigator online/offline, Retry reloads), mounted in `Layout`.
- **Home sections** (`HomeReferenceSections`, all real data, Balance Dashboard style): Today ads progress + earning-rate (settings-derived), Streak card (week pills from `currentStreak`), Tasks summary (ready/done counts), Invite & Earn (copy/share referral code, invites + referral earnings from `/api/earnings?category=friends`), Leaderboard preview + YOU rank, Recent Activity preview, Reward-loop info card (values from app-settings only). Quick actions now include Invite (5 tiles). Bottom-nav Mine tab relabelled **Farm** (route unchanged; Shop/Boosters tabs join when those slices ship).
- **Tests:** `pnpm check` pass, `pnpm build` pass, `pnpm test:security` 15/15 pass. No backend/schema changes.

## UX gap analysis (2026-12-17)
- Added `UX_GAP_ANALYSIS.md`: section-by-section comparison of all 31 reference screenshots against the current app (global chrome, Home, Farm, Shop, Boosters, Wallet/Withdraw, Tasks, Leaderboard, Account, How-to-mine), each marked Done/Partial/Missing/Deferred with target UX in Balance Dashboard style, plus an S1–S9 roadmap that pairs every UX slice with its backend dependency from `PHASE3_PLAN.md` and 5 decisions (D1–D5) for approval. Docs only — no code/schema changes; awaiting approval.

## Phase 3 plan refinement (2026-12-17)
- `PHASE3_PLAN.md` §7–8: recommended admin-configurable defaults + hard server-side caps for Spin (segments/EV), Boosters (fixed USD bonuses, no multipliers in v1), XP/Levels/Achievements, and Shop/Rigs/Power Packs (TON prices, per-user $0.02/day and global $5/day accrual caps, kill switches). All features default disabled. Live-stats providers verified during planning (CoinGecko simple/price, api.kaspa.org hashrate/blockreward). §8 lists the exact decisions still requiring approval. Docs only — no code/schema changes.

## Phase 3 planning (2026-12-17)
- Added `PHASE3_PLAN.md`: research-backed plan for all remaining reference features (Spin Wheel P0; Boosters, XP/Levels/Achievements P1; Shop/Rigs + Power Packs P2; live stats/block ledger, notifications P3) with reward calculations, additive DB/API proposals, admin controls, conflicts with ads/withdrawals/referrals, risks and per-feature test requirements. **Planning only — no code, schema or deployment changes made; awaiting approval.**

## Phase 2 — Balance Dashboard design alignment (2026-12-17)
- **Direction change:** the new reference screens initially used a teal gradient theme. Per instruction, all of them now use the app's existing Balance Dashboard design language instead — `angular-page-card home-card-surface` cards (#17212C, 26px radius), `angular-cut-control` pill buttons, #9AA8B6 section labels, #25527C→#326B9C active gradient (matching `EarningsPeriodCard`), amber #E9B64D accents, green reward amounts via `.card-reward-amount`. No new theme, fonts or dependencies introduced.
- **Files restyled (logic/data unchanged):** `client/src/components/HomeReferenceHero.tsx`, `client/src/pages/Leaderboard.tsx`, `client/src/pages/Wallet.tsx`, `client/src/pages/Account.tsx`, `client/src/pages/Mine.tsx` (teal radial background removed; standard page padding).
- **Preserved:** USD-only earnings display, all existing APIs/behaviour, leaderboard endpoint, navigation routes, locally-persisted preferences. No backend, schema or data changes in this phase.
- **Tests:** `pnpm check` (tsc) pass, `pnpm build` pass, `pnpm test:security` 15/15 pass. Visual screenshot comparison still pending (no browser in this environment).
- `REFERENCE_MAP.md` updated with the design-language note.

## Reference redesign (Kaspa screenshots) — Phase 1–7 slice (2026-12-17)
- **Phase 1 (audit):** all 31 unique reference screenshots inspected (62 cached files = duplicates). Full screen-by-screen inventory, conflicts (KAS/INR/Google Play vs USD-only rule) and mapping in `REFERENCE_MAP.md`.
- **Phase 2 (existing-app audit):** documented in `REFERENCE_MAP.md` — routes, APIs and money fields identified; no schema changes made.
- **Implemented (real data, USD):**
  - `GET /api/leaderboard` (new, read-only): top 20 by lifetime USD earned + caller's rank/to-pass. No schema change.
  - Home reference hero (`HomeReferenceHero`): welcome/balance eye-toggle, Today (summed from `/api/earnings`)/Earned/Rank, earn-center card from `/api/app-settings`, quick actions to real routes. Existing Home sections preserved below.
  - New pages: `/leaderboard` (podium + rows + YOU bar), `/wallet` (balance, real Withdraw/Deposit popups, Activity from `/api/earnings`, Payouts from `/api/withdrawals`), `/account` (real level/streak/balance/referral code, links to existing pages, locally-persisted reduce-motion/haptics prefs).
  - `/tasks` route aliases the existing Mission page; Mine page gets the reference teal radial theme; header avatar opens Account.
  - Bottom navigation is now a 5-tab reference-style pill: Home · Mine · Tasks · Wallet · Account (double-tap Home → Admin preserved).
- **Not implemented (documented in REFERENCE_MAP.md, not faked):** live Kaspa network/block-race stats, market-cap/news price feeds, Google Play rig/power-pack/membership purchases, booster multipliers, spin-wheel backend, XP/achievements, app lock, account deletion — none have a backend in this fork; reference KAS amounts were not copied into the USD reward system.
- **Tests:** `pnpm check` (tsc) pass, `pnpm build` pass, `pnpm test:security` 15/15 pass. No browser available here, so visual/mobile screenshot comparison (Phase 8) could not be performed.
- **Known issues:** legacy components elsewhere still label the USD-balance column `GRAM` (pre-existing); new reference screens show USD. Leaderboard has no flag/country column in this app's schema.

## UI Migration from tone-bucket

### Phase 1 — Repository setup (2026-12-16)
- Created `szxzyz/DogeshMinerBot` from `szxzyz/cloverbounty` branch `PR-GIGA` (base commit `f5a34e0`), preserving the complete Git history of that branch.
- Working branch: `feat/ui-migration`. Nothing was pushed to `main`; both source repositories were left untouched.

### Phase 2 — Loading screen copied from tone-bucket (2026-12-17)
- **Components copied:** `LoadingFallback` from `tone-bucket/client/src/App.tsx`, verbatim (including the `axn-dot-bounce`, `axn-text-shimmer` and `axn-logo-glow` keyframes), added as `client/src/components/LoadingScreen.tsx`.
- **Assets added:** `client/public/axionet-logo-new.webp` (same file as the reference repository).
- **Files modified:** `client/src/App.tsx` — the membership-loading and Telegram-authentication splash states now render `<LoadingFallback />` instead of the old `swagbux-splash` markup; `client/index.html` — removed the inline pre-React loader so the React loading screen is the only one, matching the reference.
- **Tests performed:** `pnpm check` (tsc) passes; `pnpm build` (vite + esbuild) passes.
- **Known issues:** No browser is available in this environment, so the loading screen could not be visually tested or screenshotted; verification is build/type-check only.

### Phase 3 — Home page UI copied from tone-bucket (2026-12-17)
- **Mapping:** tone-bucket's Home route (`/`) renders `pages/Mining.tsx` → `Layout` + `GameFarmingSection`. DogeshMinerBot has no "Mine" page and no mining/farming backend, so its Home page (`pages/Home.tsx`, the app's main earning page) is the equivalent target.
- **Components copied:** `GameFarmingSection` from `tone-bucket/client/src/components/GameFarmingSection.tsx`. The markup, inline styles, stat pills, token tap animation and glow/burst keyframes are kept identical.
- **Assets added:** `client/public/assets/axionet-mining.webp`.
- **Data bindings (adapted, no backend change):** `/api/farming/*` does not exist in DogeshMinerBot, so the card reads existing APIs instead — `/api/auth/user` (level, GRAM balance, ads watched today, streak), `/api/app-settings` (AdsGram reward per ad) and `/api/config/app` (AdsGram block id). The claim button runs the existing ad pipeline (`/api/ads/register-session` → AdsGram SDK → `/api/ads/watch`); there are no static balances or dead buttons.
- **Files modified:** `client/src/pages/Home.tsx` (mining card added at the top of the Home page).
- **Not copied (deliberate):** tone-bucket's shared chrome (`GameHeader`, 5-tab `BottomNav`) and its miners/AXN-market routes. Copying them would replace DogeshMinerBot's navigation and link to routes that do not exist in this app, breaking the functionality Phase 4 requires preserving.
- **Tests performed:** `pnpm check` (tsc) passes; `pnpm build` (vite + esbuild) passes.
- **Known issues:** visual/mobile testing and screenshots are not possible here (no browser available). The mining countdown/level/pool mechanics are not ported because that would require the farming backend and database schema changes forbidden by Phase 4.

### Phase 4 + 5 — Integration and testing (2026-12-17)
- **Backend preserved:** the full diff against `PR-GIGA` touches only `CHANGELOG.md`, `client/index.html`, `client/public/*`, `client/src/App.tsx`, `client/src/components/*` and `client/src/pages/Home.tsx`. No changes to `server/`, `shared/`, `migrations/`, authentication, Telegram integration, API routes, balances or transaction history.
- **Integration:** the new Home card reads existing endpoints and its claim action reuses the existing server-verified ad pipeline (`/api/ads/register-session`, AdsGram SDK, `/api/ads/watch`); no new endpoints or hardcoded balances were added.
- **Dependency installation:** `pnpm install --frozen-lockfile` completed (pnpm 12.29.0). Note for local verification: pnpm's strict node_modules layout does not hoist `@types/pg`, which is only a transitive dependency; it was linked locally for the type check without changing the repository (the npm-flat layout used on Render is unaffected).
- **Tests performed:**
  - `pnpm check` (tsc): pass.
  - `pnpm build` (vite + esbuild server bundle): pass.
  - `pnpm test:security` (node --test): 15/15 pass.
  - Lint: no lint script or ESLint configuration exists in the repository; nothing to run.
- **Not tested (environment limitations):** loading screen and Home/Mine page were not opened in a browser. This machine has no browser or headless Chromium, so mobile/desktop responsive behaviour and screenshots could not be produced. Telegram authentication, live ad rewards and database-backed flows also cannot run here without the production bot token and database.
- **Known issues:** see Phase 3 notes (mining mechanics require the farming backend/schema, which Phase 4 forbids changing).

### Mine page moved to its own route + navigation (2026-12-17)
- **Corrects the Phase 3 placement:** the copied mining card is no longer on the Home page.
- **Files added:** `client/src/pages/Mine.tsx` (tone-bucket's `Mining.tsx` structure: `Layout` + `GameFarmingSection`).
- **Files modified:** `client/src/pages/Home.tsx` (mining card removed, original Home content restored), `client/src/App.tsx` (`/mine` route), `client/src/components/BottomNav.tsx` (new Mine tab with tone-bucket's pickaxe icon).
- **Tests performed:** `pnpm check` (tsc) and `pnpm build` (vite + esbuild) pass.

### GameHeader restored and rolled back before CloverBounty branding (2026-12-17)
- **Restored:** `GameHeader` is rendered again in `client/src/components/Layout.tsx`; the scroll container now offsets by `var(--header-height, …)`.
- **Rollback:** `client/src/components/GameHeader.tsx` restored from commit `de4fcba`, the last non-empty header version before the `CloverBounty` branding (`c95bd33`). The literal parent `c95bd33^` contains an empty spacer-only header, so the last meaningful pre-branding version was used instead. It shows the reset countdown banner and has no CloverBounty text.
- **Tests performed:** `pnpm check` (tsc) and `pnpm build` (vite + esbuild) pass.

### Mine card parity fixes (2026-12-17)
- **Restored tone-bucket's structure:** the helper text is the original "Complete one AdsGram rewarded ad for each mining claim." (the added streak sentence is gone) and the full action row is back: Explore Miners, Buy AXN, Sell AXN.
- **Wiring (no dead buttons):** Explore Miners → `/statistics` (live payouts), Buy AXN → existing `DepositPopup`, Sell AXN → existing `GameWithdrawPopup`.
- **Files modified:** `client/src/components/GameFarmingSection.tsx`.
- **Tests performed:** `pnpm check` (tsc) and `pnpm build` (vite + esbuild) pass.

### GameHeader upgraded to the fuller pre-branding version (2026-12-17)
- Replaced the timer-only rollback with the richer header from commit `83e864f`: live-payouts shortcut, GRAM balance (shown outside the Home route), profile photo/initial and the reset countdown.
- The old `user.usdBalance` binding was adapted to the current `user.gramBalance`/GRAM currency; everything else is the historical implementation.
- **Files modified:** `client/src/components/GameHeader.tsx`.
- **Tests performed:** `pnpm check` (tsc) and `pnpm build` (vite + esbuild) pass.

### Mine stats and header padding (2026-12-17)
- **Mine card:** removed the Level / Yield / Power / Pool pills. They are replaced by two pills: **Power** (ads watched today) and **Per hour** (AdsGram reward per ad × hourly ad limit). The token image keeps its original position (the old two-row spacing is preserved with the single row's bottom margin).
- **GameHeader:** removed all top padding (the Telegram safe-area spacer and the extra 32px offset), as requested.
- **Files modified:** `client/src/components/GameFarmingSection.tsx`, `client/src/components/GameHeader.tsx`.
- **Tests performed:** `pnpm check` (tsc) and `pnpm build` (vite + esbuild) pass.

## Membership requirement default (2026-12-17)
- **Changed:** mandatory Telegram channel + payment-group membership is now **off by default**; an admin has to enable it explicitly in Admin settings.
- **Files modified:** `server/membership.ts` (default and DB-error fallback now `false`), `server/routes.ts` (`/api/admin/settings` default), `client/src/pages/Admin.tsx` (toggle initial state, `aria-checked` and status text treat only an explicit `true` as enabled).
- **Tests performed:** `pnpm check` (tsc) passes.
- **Note:** deployments whose database already stores `mandatory_membership_enabled = 'true'` keep it enabled until an admin turns the toggle off and saves (the new default only applies when the row is absent).

## Unreleased (PR-GIGA)

### Added
- **Telegram-only access protection (dynamic launch config):** the access screen resolves the official launch URL from the new public GET /api/config/telegram-launch endpoint (bot username via Bot API getMe, Mini App short name from TELEGRAM_MINIAPP_SHORT_NAME/TELEGRAM_WEBAPP_NAME). QR and button share the exact same URL, regenerate on config change, and show a clear fallback when configuration is missing or invalid. No domain, username or URL is hardcoded in the frontend. opening the app outside the Telegram Mini App environment (no signed initData) now renders a dedicated access screen (SwagBux branding, QR code + "Open in Telegram" button for the official https://t.me/<bot>/MyWAdz Mini App URL) instead of the application. The app itself and all protected APIs remain gated by server-side initData validation; development mode without a bot token keeps its documented test bypass.

### Removed
- **Leaderboard / Rank system** (complete feature removal):
  - Frontend: `pages/Leaderboard.tsx`, `components/AdWatchContestSection.tsx`, `components/ReferralContestSection.tsx`, dead `components/GiveawaysSection.tsx`; `/leaderboard` route; Rank bottom-nav tab; Home "View ranks" button.
  - Backend: `/api/leaderboard/{monthly,weekly,ad-watch-weekly,referral}` endpoints, `/api/admin/contest-settings` GET/POST, weekly and monthly Ad Watch contest settlement functions, referral-contest settlement and monthly leaderboard Telegram messages, contest snapshot job, contest settings in the public settings response.
  - Scheduled jobs: the two 5-minute contest settlement intervals in `server/index.ts`.
  - Rewards: no background process can issue contest prizes any more. Previously credited rewards remain in the earnings ledger and transaction history (nothing deleted or reversed).
  - Database: `users.weekly_stars` column removed from the schema and migration (existing data is not dropped automatically beyond the additive `DROP COLUMN IF EXISTS` statement).
  - Admin: Contest tab, contest settings UI and "Reset weekly stars" control removed.
  - `shared/constants.ts`: contest prize/threshold constants removed.

### Preserved
- Referral system (join/activation rewards, L1 commissions), GRAM earnings, ad rewards, tasks, withdrawals, TON deposits, membership verification, mini games.
- Inert translation strings for the removed leaderboard remain in `useLanguage.tsx` (data only, no code path uses them).
- History title mapping for historical `*contest*` earning rows stays so past entries still display correctly.
