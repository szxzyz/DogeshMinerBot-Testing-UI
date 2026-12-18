import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marketValueUsd, formatUsdPrice, formatUsdValue } from '../shared/marketValuation.ts';

test('Total Value = DOGS Balance × Current DOGS Market Price', () => {
  assert.equal(marketValueUsd(1000, 0.0001), 0.1);
  assert.equal(marketValueUsd(0, 0.0001), 0);
  assert.equal(marketValueUsd(250.5, 0.0042), 1.0521);
});

test('unavailable or invalid price gives no valuation (never invented)', () => {
  assert.equal(marketValueUsd(1000, null), null);
  assert.equal(marketValueUsd(1000, undefined), null);
  assert.equal(marketValueUsd(1000, 0), null);
  assert.equal(marketValueUsd(1000, Number.NaN), null);
  assert.equal(marketValueUsd(-1, 0.0001), null);
});

test('USD formatting matches the requested example', () => {
  assert.equal(formatUsdPrice(0.0001), '$0.0001');
  assert.equal(formatUsdPrice(0.0042), '$0.0042');
  assert.equal(formatUsdPrice(1.5), '$1.50');
  assert.equal(formatUsdPrice(null), null);
  assert.equal(formatUsdValue(0.1), '$0.10');
  assert.equal(formatUsdValue(0), '$0.00');
  assert.equal(formatUsdValue(0.001), '<$0.01');
  assert.equal(formatUsdValue(null), null);
});
