import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShopListQuery,
  buildTimeOptions5Min,
  validateLeavePayload,
  isBarberOnLeaveError,
  diffDaysInclusive,
  formatLeaveForceSummary,
  fullDayLeavesToDisabledDates,
} from './phase6.js';

test('buildShopListQuery serializes search, location, service, minRating, sort, and pagination', () => {
  const qs = buildShopListQuery({
    page: 2,
    limit: 12,
    search: '  سراج ',
    province: 'تهران',
    city: 'تهران',
    serviceId: 'svc-1',
    minRating: 4.5,
    sort: 'rating',
  });
  assert.equal(qs.get('page'), '2');
  assert.equal(qs.get('limit'), '12');
  assert.equal(qs.get('search'), 'سراج');
  assert.equal(qs.get('province'), 'تهران');
  assert.equal(qs.get('city'), 'تهران');
  assert.equal(qs.get('serviceId'), 'svc-1');
  assert.equal(qs.get('minRating'), '4.5');
  assert.equal(qs.get('sort'), 'rating');

  const empty = buildShopListQuery({ minRating: 0, sort: 'newest' });
  assert.equal(empty.has('search'), false);
  assert.equal(empty.has('minRating'), false);
  assert.equal(empty.has('sort'), false);
});

test('buildTimeOptions5Min produces 288 strict 5-minute options', () => {
  const opts = buildTimeOptions5Min();
  assert.equal(opts.length, 288);
  assert.equal(opts[0], '00:00');
  assert.equal(opts[1], '00:05');
  assert.equal(opts[opts.length - 1], '23:55');
});

test('validateLeavePayload validates full-day and hourly 5-minute leave payloads', () => {
  const full = validateLeavePayload({ date: '2026-12-28', isFullDay: true, reason: 'سفر' });
  assert.equal(full.valid, true);
  assert.deepEqual(full.payload, { date: '2026-12-28', isFullDay: true, reason: 'سفر' });

  const badStep = validateLeavePayload({
    date: '2026-12-28',
    isFullDay: false,
    startTime: '10:03',
    endTime: '12:00',
  });
  assert.equal(badStep.valid, false);

  const badOrder = validateLeavePayload({
    date: '2026-12-28',
    isFullDay: false,
    startTime: '14:00',
    endTime: '13:00',
  });
  assert.equal(badOrder.valid, false);

  const hourly = validateLeavePayload({
    date: '2026-12-28',
    isFullDay: false,
    startTime: '10:00',
    endTime: '12:35',
  });
  assert.equal(hourly.valid, true);
  assert.deepEqual(hourly.payload, {
    date: '2026-12-28',
    isFullDay: false,
    startTime: '10:00',
    endTime: '12:35',
  });
});

test('isBarberOnLeaveError detects reasonCode, details.reasonCode, and code', () => {
  assert.equal(isBarberOnLeaveError({ status: 422, reasonCode: 'BARBER_ON_LEAVE' }), true);
  assert.equal(isBarberOnLeaveError({ details: { reasonCode: 'BARBER_ON_LEAVE' } }), true);
  assert.equal(isBarberOnLeaveError({ code: 'BARBER_ON_LEAVE' }), true);
  assert.equal(isBarberOnLeaveError({ code: 'OTHER' }), false);
  assert.equal(isBarberOnLeaveError(null), false);
});

test('diffDaysInclusive, formatLeaveForceSummary, and fullDayLeavesToDisabledDates work accurately', () => {
  assert.equal(diffDaysInclusive('2026-12-01', '2026-12-01'), 1);
  assert.equal(diffDaysInclusive('2026-12-01', '2026-12-10'), 10);
  const summary = formatLeaveForceSummary({ cancelledAppointments: 3, refundedCount: 2, totalRefundAmount: 200000 });
  assert.ok(summary.includes('۳'));
  assert.ok(summary.includes('۲۰۰'));

  const disabled = fullDayLeavesToDisabledDates([
    { date: '2026-12-28', isFullDay: true, reason: 'تعطیلی شخصی' },
    { date: '2026-12-29', isFullDay: false, startTime: '10:00', endTime: '12:00' },
  ]);
  assert.equal(disabled.length, 1);
  assert.equal(disabled[0].date, '2026-12-28');
});
