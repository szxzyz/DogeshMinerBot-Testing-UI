import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('Wallet renders the Balance Dashboard with market price and Total Value', () => {
  const wallet = read('client/src/pages/Wallet.tsx');
  assert.match(wallet, /import BalanceDashboard from "@\/components\/BalanceDashboard"/);
  assert.match(wallet, /<BalanceDashboard onWithdraw=\{\(\) => setWithdrawOpen\(true\)\} \/>/);
  // Existing wallet features remain
  assert.match(wallet, /Withdrawal · /);
  assert.match(wallet, /<LiveMarketCard \/>/);
  assert.match(wallet, /<DepositPopup /);
  assert.match(wallet, /<GameWithdrawPopup /);
});

test('BalanceDashboard shows DOGS price and dynamically computed Total Value', () => {
  const dash = read('client/src/components/BalanceDashboard.tsx');
  assert.match(dash, /balance-dashboard-card/);
  assert.match(dash, /\/api\/market\/prices/);
  assert.match(dash, /marketValueUsd\(balance, rawPrice\)/);
  assert.match(dash, /DOGS Price/);
  assert.match(dash, /Total Value/);
  assert.match(dash, /unavailable/);
  // No hardcoded DOGS price
  assert.doesNotMatch(dash, /0\.0001/);
  // Server market source includes DOGS and keeps the 120s cache
  const market = read('server/marketPrices.ts');
  assert.match(market, /ids=kaspa,bitcoin,ethereum,usd-coin,binancecoin,dogs/);
  assert.match(market, /cachedMarketFetch\('prices', 120_000/);
  const index = read('server/index.ts');
  assert.match(index, /registerMarketPrices\(app\);/);
});

test('Home uses the mining game screen; old dashboard sections removed, mining card preserved', () => {
  const home = read('client/src/pages/Home.tsx');
  assert.doesNotMatch(home, /BalanceDashboard|DogsMiningCard|HomeReferenceSections|LiveWithdrawalsTicker|FeaturedTasksSection|PromoCodeInput|TelegramEarningsSection/);
  assert.match(home, /<MiningHomeScreen \/>/);
  // UI-only replacement: the DOGS mining card component/engine stay in the repo.
  assert.equal(existsSync(new URL('../client/src/components/DogsMiningCard.tsx', import.meta.url)), true);
});

test('MiningHomeScreen reference rebuild: scene, shortcuts, dynamic hashrate/workers, honest placeholders', () => {
  const screen = read('client/src/components/MiningHomeScreen.tsx');
  // Island scene + contained side shortcuts (4 left + 7 right).
  assert.match(screen, /MiningScene/);
  for (const label of ['Settings', 'FAQs', 'Alerts', 'Rate Us', 'Daily', 'Free', 'Starter', 'Value Power', 'Demon King', 'Angel', 'Hero']) {
    assert.ok(screen.includes(`"${label}"`), `missing shortcut ${label}`);
  }
  assert.match(screen, /CHECK-IN PASS/);
  assert.match(screen, /Claim Daily Reward/);
  assert.match(screen, /Free Recruit/);
  assert.match(screen, /Total:/);
  // Five-item bottom nav (Withdraw central) mapped to existing routes.
  for (const route of ['"/shop"', '"/recruit"', '"/wallet"', '"/tasks"', '"/vip"']) {
    assert.ok(screen.includes(`setLocation(${route})`), `missing nav route ${route}`);
  }
  // No fake BTC balance; heart + diamond are "—" placeholders (no backend
  // resource exists). Total hashrate is dynamic from real powerGh.
  assert.doesNotMatch(screen, /155 GH|155 Gh/);
  assert.match(screen, /0\.00000000/);
  assert.match(screen, /formatTotalHashrate\(powerGh\)/);
  assert.match(screen, /TH\/s/);
  assert.doesNotMatch(screen, /tonBalance|formatTon/);
  // Check-in + mining reuse existing endpoints only.
  assert.match(screen, /\/api\/daily-checkin\/status/);
  assert.match(screen, /\/api\/missions\/daily-checkin\/claim/);
  assert.match(screen, /\/api\/mining\/state/);
  // Worker cards derive from the real roster (buildWorkers), Hero slot honest.
  assert.match(screen, /buildWorkers\(powerGh, userLevel/);
  assert.match(screen, /Farmer/);
  assert.match(screen, /Digger/);
  assert.match(screen, /Slave/);
  assert.match(screen, /Hero/);
});

test('Mining UI has no outer card, uses the Axionet image between status and instruction', () => {
  const mining = read('client/src/components/DogsMiningCard.tsx');
  assert.doesNotMatch(mining, /home-card-surface|angular-page-card/);
  assert.match(mining, /src="\/assets\/axionet-mining\.webp"/);
  assert.match(mining, /Tap to start your 4 hours session/);
  assert.match(mining, /Miner:/);
  assert.match(mining, /\/h/);
  assert.match(mining, /TOTAL BALANCE/);
  // Mining rate is dynamic, not hardcoded
  assert.match(mining, /fmtRate\(perHour\)/);
  // Image sits after miner status/rate and before the session instruction
  const imgAt = mining.indexOf('axionet-mining.webp');
  assert.ok(mining.indexOf('Miner:') < imgAt);
  assert.ok(imgAt < mining.indexOf('Tap to start your 4 hours session'));
  assert.ok(existsSync(new URL('../client/public/assets/axionet-mining.webp', import.meta.url)));
});

test('Mining UI keeps the old Mine route and farm components removed', () => {
  const app = read('client/src/App.tsx');
  assert.doesNotMatch(app, /pages\/Mine|<Route path="\/mine"/);
  assert.match(app, /<Route path="\/affiliates" component=\{Affiliates\} \/>/);
  assert.equal(existsSync(new URL('../client/src/pages/Mine.tsx', import.meta.url)), false);
  assert.equal(existsSync(new URL('../client/src/components/GameFarmingSection.tsx', import.meta.url)), false);
  assert.equal(existsSync(new URL('../client/src/components/FarmSections.tsx', import.meta.url)), false);
});

test('Game navigation: Mine, Shop, Recruit, Tasks, Wallet tabs', () => {
  const nav = read('client/src/components/BottomNav.tsx');
  assert.doesNotMatch(nav, /"\/mine"|MiningIcon|label: "Farm"/);
  for (const expected of [
    '{ id: "mine", label: "Mine", path: "/" }',
    '{ id: "shop", label: "Shop", path: "/shop" }',
    '{ id: "recruit", label: "Recruit", path: "/recruit" }',
    '{ id: "tasks", label: "Tasks", path: "/tasks" }',
    '{ id: "wallet", label: "Wallet", path: "/wallet" }',
  ]) {
    assert.ok(nav.includes(expected), `missing nav tab: ${expected}`);
  }
  const app = read('client/src/App.tsx');
  assert.match(app, /<Route path="\/shop" component=\{Shop\} \/>/);
  assert.match(app, /<Route path="\/recruit" component=\{Recruit\} \/>/);
  assert.match(app, /<Route path="\/vip" component=\{Vip\} \/>/);
});

test('3D mining factory scene is CSS/SVG only (no WebGL dependency) and has workers, rigs, token slot', () => {
  const factory = read('client/src/components/MiningFactory.tsx');
  const css = read('client/src/game.css');
  assert.match(factory, /mf-scene/);
  assert.match(factory, /mf-rig--a/);
  assert.match(factory, /mf-worker/);
  assert.match(factory, /mf-conveyor/);
  assert.match(factory, /mf-token-slot/);
  assert.match(css, /perspective: 900px/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(factory, /from ["']three|getContext\(|<canvas|webglcontext/i);
});

test('Game HUD header shows avatar, balance, level and mining stats', () => {
  const header = read('client/src/components/GameHeader.tsx');
  assert.match(header, /\/api\/auth\/user/);
  assert.match(header, /\/api\/mining\/state/);
  assert.match(header, /\/api\/xp\/status/);
  assert.match(header, /formatDogs\(balance\)/);
  assert.match(header, /game-hud__avatar/);
  assert.match(header, /Leaderboard/);
  assert.match(header, /Tasks/);
});

test('Worker roster is derived from real powerGh with existing miningCalc helpers', () => {
  const workers = read('client/src/game/workers.ts');
  assert.match(workers, /import \{ hourlyDogs, round8, sessionDogs \} from "\.\.\/\.\.\/\.\.\/shared\/miningCalc"/);
  assert.match(workers, /hourlyDogs\(/);
  assert.match(workers, /Math\.min\(MAX_WORKER_SLOTS, Math\.max\(1, Math\.floor\(power\)\)\)/);
  const recruit = read('client/src/pages/Recruit.tsx');
  assert.match(recruit, /buildWorkers\(power, level, !!state\?\.isActive\)/);
  assert.match(recruit, /TOTAL WORKER HASHRATE/);
});

test('Shop, Recruit and VIP placeholders never fake transactions', () => {
  const shop = read('client/src/pages/Shop.tsx');
  assert.match(shop, /\/api\/shop\/catalogue/);
  assert.match(shop, /Phase 2/);
  assert.match(shop, /setLocation\("\/boosters"\)/);
  assert.doesNotMatch(shop, /\/api\/shop\/purchase/);
  const vip = read('client/src/pages/Vip.tsx');
  assert.match(vip, /VIP is not live yet/);
  assert.doesNotMatch(vip, /\/api\/.*purchase|fetch\(/);
});

test('Mine scene uses a lazy React Three Fiber world with SVG/WebGL fallback (Phase 2)', () => {
  const screen = read('client/src/components/MiningHomeScreen.tsx');
  // 3D world is lazy-loaded; SVG scene remains the loading/WebGL fallback.
  assert.match(screen, /lazy\(\(\) => import\("@\/components\/tycoon\/MiningWorld3D"\)\)/);
  assert.match(screen, /webgl2/);
  assert.match(screen, /getContext\(/);
  assert.match(screen, /MiningScene/);
  assert.match(screen, /SceneErrorBoundary/);
  // The 3D component is presentational only: no endpoints, no fake economy.
  const world = read('client/src/components/tycoon/MiningWorld3D.tsx');
  assert.match(world, /from "@react-three\/fiber"/);
  assert.match(world, /<Canvas/);
  assert.match(world, /octahedronGeometry/);
  assert.match(world, /frameloop/);
  assert.doesNotMatch(world, /\/api\/|fetch\(/);
  // three/fiber/gsap are split into their own on-demand chunk.
  const vite = read('vite.config.ts');
  assert.match(vite, /'three-vendor': \['three', '@react-three\/fiber', 'gsap'\]/);
});

test('3D world has chibi workers with tool-swing animation and GSAP entrance (Phase 3)', () => {
  const world = read('client/src/components/tycoon/MiningWorld3D.tsx');
  // Three primitive-built worker classes with distinct tools/hats.
  for (const variant of ['farmer', 'digger', 'laborer']) {
    assert.match(world, new RegExp(`variant: "${variant}"|"${variant}"`), `missing worker variant ${variant}`);
  }
  assert.match(world, /WorkerRig/);
  assert.match(world, /torusGeometry/); // pickaxe head
  assert.match(world, /useFrame/);
  assert.match(world, /from "gsap"/);
  assert.match(world, /bounce\.out/);
  // Still presentational only — no invented economy data in the scene.
  assert.doesNotMatch(world, /\/api\/|fetch\(/);
});

test('Phase 3.1 polish: readable coins, clear worker spots, smaller path (screenshot audit)', () => {
  const world = read('client/src/components/tycoon/MiningWorld3D.tsx');
  // Coins tilt toward camera and sway instead of spinning edge-on.
  assert.match(world, /rotation=\{\[1\.05, c\.ry, 0\]\}/);
  assert.match(world, /Math\.sin\(t \* 0\.4\) \* 0\.3/);
  // Farmer front-left in clear view; laborer clear of the crystal.
  assert.match(world, /\[-1\.55, 0\.55, 1\.55\]/);
  assert.match(world, /\[1\.55, 0\.55, -1\.15\]/);
  // Smaller, warmer path disc.
  assert.match(world, /args=\{\[0\.8, 0\.86, 0\.05, 22\]\}/);
  assert.doesNotMatch(world, /\/api\/|fetch\(/);
});
