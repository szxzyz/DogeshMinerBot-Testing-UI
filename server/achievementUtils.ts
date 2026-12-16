/**
 * Pure helpers for achievements and the activity streak.
 *
 * Keep this module free of Express/DB imports so it is unit-testable with
 * Node's built-in test runner (`node --test`).
 */

/** IST (Asia/Kolkata) calendar day key, e.g. 2026-12-16. */
export function istDayKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

/** Previous calendar day for a YYYY-MM-DD key (date-only UTC math). */
export function previousDayKey(dayKey: string): string {
  const date = new Date(`${dayKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Length of the consecutive activity run that ends today or yesterday.
 *
 * `dayKeysNewestFirst` must be unique YYYY-MM-DD keys, newest first. A run that
 * ended before yesterday is 0 (the streak was missed). Today's absence is
 * tolerated until IST midnight so an unbroken streak does not drop early.
 */
export function consecutiveActiveDays(dayKeysNewestFirst: string[], todayKey: string): number {
  if (!dayKeysNewestFirst.length) return 0;
  const newest = dayKeysNewestFirst[0];
  let expected: string | null =
    newest === todayKey ? todayKey
      : newest === previousDayKey(todayKey) ? previousDayKey(todayKey)
        : null;
  if (!expected) return 0;
  let count = 0;
  for (const key of dayKeysNewestFirst) {
    if (key !== expected) break;
    count += 1;
    expected = previousDayKey(expected);
  }
  return count;
}

/** Calendar day (1..7) for a run length; the 7-day cycle repeats. */
export function calendarDayFor(streakLength: number): number {
  if (!Number.isFinite(streakLength) || streakLength <= 0) return 1;
  return ((Math.floor(streakLength) - 1) % 7) + 1;
}
