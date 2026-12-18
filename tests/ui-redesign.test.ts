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

test('Home has no Balance Dashboard and uses the full-width mining section', () => {
  const home = read('client/src/pages/Home.tsx');
  assert.doesNotMatch(home, /BalanceDashboard/);
  assert.match(home, /<DogsMiningCard \/>/);
});

test('Mining UI has no outer card, uses the Axionet image between status and instruction', () => {
  const mining = read('client/src/components/DogsMiningCard.tsx');
  assert.doesNotMatch(mining, /home-card-surface|angular-page-card/);
  assert.match(mining, /src="\/assets\/axionet-mining\.webp"/);
  assert.match(mining, /Tap to start your 4 hours session/);
  assert.match(mining, /Miner:/);
  assert.match(mining, /DOGS\/h/);
  assert.match(mining, /TOTAL BALANCE/);
  // Mining rate is dynamic, not hardcoded
  assert.match(mining, /fmtRate\(perHour\)/);
  // Image sits after miner status/rate and before the session instruction
  const imgAt = mining.indexOf('axionet-mining.webp');
  assert.ok(mining.indexOf('Miner:') < imgAt);
  assert.ok(imgAt < mining.indexOf('Tap to start your 4 hours session'));
  assert.ok(existsSync(new URL('../client/public/assets/axionet-mining.webp', import.meta.url)));
});

test('Bottom nav replaces Mining/Farm with Friends -> /affiliates; /mine route removed', () => {
  const nav = read('client/src/components/BottomNav.tsx');
  assert.doesNotMatch(nav, /"\/mine"|MiningIcon|label: "Farm"/);
  assert.match(nav, /\{ id: "friends", label: "Friends", path: "\/affiliates", kind: "friends" \}/);
  const app = read('client/src/App.tsx');
  assert.doesNotMatch(app, /pages\/Mine|<Route path="\/mine"/);
  assert.match(app, /<Route path="\/affiliates" component=\{Affiliates\} \/>/);
  assert.equal(existsSync(new URL('../client/src/pages/Mine.tsx', import.meta.url)), false);
  assert.equal(existsSync(new URL('../client/src/components/GameFarmingSection.tsx', import.meta.url)), false);
  assert.equal(existsSync(new URL('../client/src/components/FarmSections.tsx', import.meta.url)), false);
});
