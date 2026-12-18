import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hourlyDogs, sessionDogs, accruedDogs, remainingSeconds, withdrawalQuote, DOGS_CHANNEL_BOT_TASK_REWARD } from '../shared/miningCalc.ts';

test('1 GH earns 0.42 DOGS/hour and 1.68 per 4h session', () => {
  assert.equal(hourlyDogs(1), 0.42);
  assert.equal(sessionDogs(1), 1.68);
});

test('3.1 GH: 1.30/hour, 5.21 per 4h session, partial accrual', () => {
  assert.equal(hourlyDogs(3.1), 1.302);
  assert.equal(sessionDogs(3.1), 5.208);
  // 7 minutes elapsed -> ~0.15 DOGS, 3h53m left
  assert.equal(accruedDogs(3.1, 7 * 60), 0.1519);
  assert.equal(remainingSeconds(7 * 60), 3 * 3600 + 53 * 60);
});

test('accrual is capped at the 4-hour session length', () => {
  assert.equal(accruedDogs(2, 4 * 3600), sessionDogs(2));
  assert.equal(accruedDogs(2, 99 * 3600), sessionDogs(2));
  assert.equal(remainingSeconds(99 * 3600), 0);
});

test('zero/negative power earns nothing', () => {
  assert.equal(hourlyDogs(0), 0);
  assert.equal(accruedDogs(-5, 3600), 0);
});

test('withdrawal limits and 7% fee', () => {
  assert.equal(withdrawalQuote(499.99).ok, false);
  assert.equal(withdrawalQuote(1000.01).ok, false);
  const q = withdrawalQuote(1000);
  assert.equal(q.ok, true);
  assert.equal(q.fee, 70);
  assert.equal(q.net, 930);
  const q500 = withdrawalQuote(500);
  assert.equal(q500.fee, 35);
  assert.equal(q500.net, 465);
});

test('channel/bot task reward constant is 25 DOGS', () => {
  assert.equal(DOGS_CHANNEL_BOT_TASK_REWARD, 25);
});
