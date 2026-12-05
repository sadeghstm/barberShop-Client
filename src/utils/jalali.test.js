import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toJalali,
  toGregorian,
  jalaliMonthLength,
  roundUpToFiveMinutes,
  snapToFiveMinutes,
  isValidFiveMinStep,
  getJalaliMonthGrid,
  combineDayAndTime,
} from './jalali.js';
import { localInputValue } from './format.js';

test('toJalali and toGregorian round-trip accurately across years including leap years', () => {
  // Nowruz 1404 -> 2025-03-21
  assert.deepEqual(toJalali(2025, 3, 21), { jy: 1404, jm: 1, jd: 1 });
  assert.deepEqual(toGregorian(1404, 1, 1), { gy: 2025, gm: 3, gd: 21 });

  // 2026-12-05 -> 1405-09-14 (14 Azar 1405)
  const j = toJalali(2026, 12, 5);
  assert.deepEqual(j, { jy: 1405, jm: 9, jd: 14 });
  assert.deepEqual(toGregorian(j.jy, j.jm, j.jd), { gy: 2026, gm: 12, gd: 5 });

  // 1403 was a leap year (Esfand had 30 days)
  assert.equal(jalaliMonthLength(1403, 12), 30);
  assert.equal(jalaliMonthLength(1404, 12), 29);
});

test('roundUpToFiveMinutes never produces non-5-minute steps like 02:01 or 02:06', () => {
  // Reproduce the exact bug scenario: page loaded at 02:01:15
  const loadedAt = new Date(2026, 11, 5, 2, 1, 15);
  const rounded = roundUpToFiveMinutes(loadedAt);
  assert.equal(rounded.getHours(), 2);
  assert.equal(rounded.getMinutes(), 5);
  assert.equal(rounded.getSeconds(), 0);
  assert.equal(isValidFiveMinStep(rounded), true);
  assert.equal(localInputValue(rounded), '2026-12-05T02:05');

  // At 02:06:00 -> rounds up to 02:10
  const at0206 = new Date(2026, 11, 5, 2, 6, 0);
  assert.equal(localInputValue(roundUpToFiveMinutes(at0206)), '2026-12-05T02:10');
});

test('snapToFiveMinutes snaps arbitrary minutes to clean 5-minute multiples', () => {
  const snapped1 = snapToFiveMinutes('2026-12-05T14:01');
  assert.equal(snapped1.getMinutes(), 0);
  assert.equal(isValidFiveMinStep(snapped1), true);

  const snapped2 = snapToFiveMinutes('2026-12-05T14:06');
  assert.equal(snapped2.getMinutes(), 5);
  assert.equal(isValidFiveMinStep(snapped2), true);

  const snapped3 = snapToFiveMinutes('2026-12-05T14:14');
  assert.equal(snapped3.getMinutes(), 15);
  assert.equal(isValidFiveMinStep(snapped3), true);
});

test('getJalaliMonthGrid generates correct day cells and combineDayAndTime produces valid 5-min step', () => {
  const grid = getJalaliMonthGrid(1405, 9, new Date(2026, 11, 5, 10, 0));
  const dayCells = grid.filter((c) => !c.empty);
  assert.equal(dayCells.length, 30);
  const todayCell = dayCells.find((c) => c.isToday);
  assert.ok(todayCell);
  assert.equal(todayCell.jd, 14);

  const combined = combineDayAndTime(todayCell.dayKey, 16, 25);
  assert.equal(combined, '2026-12-05T16:25');
  assert.equal(isValidFiveMinStep(combined), true);
});
