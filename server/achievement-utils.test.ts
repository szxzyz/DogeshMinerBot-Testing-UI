import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDayFor, consecutiveActiveDays, istDayKey, previousDayKey } from './achievementUtils.ts';

test('previousDayKey handles month and year boundaries', () => {
  assert.equal(previousDayKey('2026-03-01'), '2026-02-28');
  assert.equal(previousDayKey('2026-01-01'), '2025-12-31');
  assert.equal(previousDayKey('2024-03-01'), '2024-02-29'); // leap year
});

test('istDayKey uses Asia/Kolkata date', () => {
  // 2026-12-15T19:00:00Z is 2026-12-16 00:30 IST
  assert.equal(istDayKey(new Date('2026-12-15T19:00:00Z')), '2026-12-16');
  // 2026-12-15T18:00:00Z is 2026-12-15 23:30 IST
  assert.equal(istDayKey(new Date('2026-12-15T18:00:00Z')), '2026-12-15');
});

test('consecutiveActiveDays: no days -> 0', () => {
  assert.equal(consecutiveActiveDays([], '2026-12-16'), 0);
});

test('consecutiveActiveDays: run ending today', () => {
  assert.equal(consecutiveActiveDays(['2026-12-16', '2026-12-15', '2026-12-14'], '2026-12-16'), 3);
});

test('consecutiveActiveDays: today not yet active, run ends yesterday', () => {
  assert.equal(consecutiveActiveDays(['2026-12-15', '2026-12-14'], '2026-12-16'), 2);
});

test('consecutiveActiveDays: gap resets the run', () => {
  assert.equal(consecutiveActiveDays(['2026-12-16', '2026-12-14', '2026-12-13'], '2026-12-16'), 1);
});

test('consecutiveActiveDays: stale run (ended before yesterday) is 0', () => {
  assert.equal(consecutiveActiveDays(['2026-12-10', '2026-12-09'], '2026-12-16'), 0);
});

test('consecutiveActiveDays: month boundary', () => {
  assert.equal(consecutiveActiveDays(['2026-03-01', '2026-02-28', '2026-02-27'], '2026-03-01'), 3);
});

test('calendarDayFor repeats the 7-day cycle', () => {
  assert.equal(calendarDayFor(0), 1);
  assert.equal(calendarDayFor(1), 1);
  assert.equal(calendarDayFor(7), 7);
  assert.equal(calendarDayFor(8), 1);
  assert.equal(calendarDayFor(15), 1);
});
