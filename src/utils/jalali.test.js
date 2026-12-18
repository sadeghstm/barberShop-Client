import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gregorianToJalali,
  jalaliToGregorian,
  jalaliMonthLength,
  dayKeyToJalali,
  jalaliToDayKey,
  formatJalaliFull,
  formatJalaliShort,
  buildJalaliMonthGrid,
  WEEKDAYS,
  roundUpToFiveMinutes,
  snapToFiveMinutes,
  isValidFiveMinStep,
  combineDayAndTime,
} from './jalali.js';
import { localInputValue } from './format.js';

test('gregorianToJalali and jalaliToGregorian round-trip accurately across years including leap years 1403/1404/1405', () => {
  assert.deepEqual(gregorianToJalali(2025, 3, 21), { jy: 1404, jm: 1, jd: 1 });
  assert.deepEqual(jalaliToGregorian(1404, 1, 1), { gy: 2025, gm: 3, gd: 21 });

  const j = gregorianToJalali(2026, 12, 6);
  assert.deepEqual(j, { jy: 1405, jm: 9, jd: 15 });
  assert.deepEqual(jalaliToGregorian(1405, 9, 15), { gy: 2026, gm: 12, gd: 6 });

  assert.equal(jalaliMonthLength(1403, 12), 30);
  assert.equal(jalaliMonthLength(1404, 12), 29);
  assert.equal(jalaliMonthLength(1405, 12), 29);
});

test('dayKeyToJalali, jalaliToDayKey, formatJalaliFull, and formatJalaliShort work accurately', () => {
  assert.equal(jalaliToDayKey(1405, 9, 14), '2026-12-05');
  assert.deepEqual(dayKeyToJalali('2026-12-05'), { jy: 1405, jm: 9, jd: 14 });
  assert.equal(formatJalaliFull('2026-12-05'), 'شنبه ۱۴ آذر ۱۴۰۵');
  assert.equal(formatJalaliShort('2026-12-05'), '۱۴۰۵/۰۹/۱۴');
  assert.equal(WEEKDAYS.length, 7);
  assert.equal(WEEKDAYS[0].key, 'sat');
  assert.equal(WEEKDAYS[6].key, 'fri');
});

test('roundUpToFiveMinutes and snapToFiveMinutes enforce strict 5-minute multiples', () => {
  const loadedAt = new Date(2026, 11, 5, 2, 1, 15);
  const rounded = roundUpToFiveMinutes(loadedAt);
  assert.equal(rounded.getHours(), 2);
  assert.equal(rounded.getMinutes(), 5);
  assert.equal(rounded.getSeconds(), 0);
  assert.equal(isValidFiveMinStep(rounded), true);
  assert.equal(localInputValue(rounded), '2026-12-05T02:05');

  const snapped = snapToFiveMinutes('2026-12-05T14:06');
  assert.equal(snapped.getMinutes(), 5);
  assert.equal(isValidFiveMinStep(snapped), true);
});

test('buildJalaliMonthGrid generates 7-column Saturday-first cells with weekdayKey', () => {
  const grid = buildJalaliMonthGrid(1405, 9, new Date('2026-12-05T10:00:00Z'));
  const dayCells = grid.filter((c) => !c.empty);
  assert.equal(dayCells.length, 30);
  const cell14 = dayCells.find((c) => c.jd === 14);
  assert.ok(cell14);
  assert.equal(cell14.dayKey, '2026-12-05');
  assert.equal(cell14.weekdayKey, 'sat');

  const combined = combineDayAndTime(cell14.dayKey, 16, 25);
  assert.equal(combined, '2026-12-05T16:25');
  assert.equal(isValidFiveMinStep(combined), true);
});
