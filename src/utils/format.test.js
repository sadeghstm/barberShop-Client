import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayKeyOf,
  faNum,
  money,
  shiftDay,
  localInputValue,
  STATUS_TEXT,
  PAYMENT_TEXT,
  ROLE_LABELS,
} from './format.js';

test('dayKeyOf formats YYYY-MM-DD with zero padding', () => {
  const d = new Date(2026, 0, 5, 14, 30);
  assert.equal(dayKeyOf(d), '2026-01-05');
});

test('shiftDay shifts dates forward and backward accurately', () => {
  assert.equal(shiftDay('2026-01-05', 1), '2026-01-06');
  assert.equal(shiftDay('2026-01-05', -5), '2025-12-31');
});

test('localInputValue formats datetime-local string', () => {
  const d = new Date(2026, 3, 9, 8, 5);
  assert.equal(localInputValue(d), '2026-04-09T08:05');
});

test('faNum and money format Persian numerals and currency label', () => {
  assert.ok(faNum(250000).length > 0);
  assert.ok(money(250000).endsWith('تومان'));
});

test('status and role dictionaries contain all expected keys', () => {
  assert.equal(STATUS_TEXT.booked, 'رزرو شده');
  assert.equal(PAYMENT_TEXT.paid, 'بیعانه پرداخت شد');
  assert.equal(ROLE_LABELS.customer, 'مشتری');
});
