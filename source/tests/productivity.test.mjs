import test from 'node:test';
import assert from 'node:assert/strict';
import { RECUR_FREQS, nextOccurrenceISO, totalTracked, fmtClock, fmtHours } from '../src/space/recurrence.js';

test('repeat rules offer the four ClickUp cadences', () => {
  assert.deepEqual(RECUR_FREQS, ['daily', 'weekly', 'monthly', 'custom']);
});

test('next occurrence for daily, weekly and custom intervals', () => {
  assert.equal(nextOccurrenceISO({ due: '2026-12-31', recurrence: { freq: 'daily', interval: 1 } }), '2027-01-01');
  assert.equal(nextOccurrenceISO({ due: '2026-12-31', recurrence: { freq: 'custom', interval: 10 } }), '2027-01-10');
  assert.equal(nextOccurrenceISO({ due: '2026-12-31', recurrence: { freq: 'weekly', interval: 1 } }), '2027-01-07');
  assert.equal(nextOccurrenceISO({ due: '2026-12-31', recurrence: { freq: 'weekly', interval: 2 } }), '2027-01-14');
});

test('weekly repeats land on the chosen weekdays', () => {
  // 31 Dec 2026 is a Thursday; asking for Monday + Thursday gives the next Monday
  assert.equal(nextOccurrenceISO({ due: '2026-12-31', recurrence: { freq: 'weekly', interval: 1, weekdays: [1, 4] } }), '2027-01-04');
  assert.equal(nextOccurrenceISO({ due: '2026-12-31', recurrence: { freq: 'weekly', interval: 1, weekdays: [5] } }), '2027-01-01');
});

test('monthly repeats clamp to the last day of a shorter month', () => {
  assert.equal(nextOccurrenceISO({ due: '2027-01-31', recurrence: { freq: 'monthly', interval: 1 } }), '2027-02-28');
  assert.equal(nextOccurrenceISO({ due: '2026-12-15', recurrence: { freq: 'monthly', interval: 3 } }), '2027-03-15');
  assert.equal(nextOccurrenceISO({ due: '2026-11-30', recurrence: { freq: 'monthly', interval: 1 } }), '2026-12-30');
});

test('a task without a repeat rule has no next occurrence', () => {
  assert.equal(nextOccurrenceISO({ due: '2026-12-31', recurrence: null }), null);
});

test('tracked totals add saved entries and the running timer', () => {
  assert.equal(totalTracked({ timeEntries: [{ secs: 90 }, { secs: 3630 }] }), 3720);
  assert.equal(totalTracked({}), 0);
  const running = totalTracked({ timeEntries: [{ secs: 60 }], timerStartedAt: new Date(Date.now() - 30000).toISOString() });
  assert.ok(running >= 88 && running <= 95, 'running total ' + running);
});

test('clock and hour formatting', () => {
  assert.equal(fmtClock(3720), '1:02:00');
  assert.equal(fmtClock(59), '0:00:59');
  assert.equal(fmtClock(0), '0:00:00');
  assert.equal(fmtHours(5400), '1.5h');
});
