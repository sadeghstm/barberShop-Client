import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayKeyOf,
  shiftDay,
  localInputValue,
  faNum,
  money,
  formatCountdown,
  delayMinutesOf,
  cancellationSourceLabel,
  cancellationRefundLabel,
  ratingFormatted,
  formatSignedMoney,
  formatQueueWaitSummary,
  STATUS_TEXT,
  PAYMENT_TEXT,
  ROLE_LABELS,
  WALLET_TX_LABELS,
  PAYMENT_METHOD_LABELS,
  REFUND_DEST_LABELS,
  NOTIFICATION_META,
  AUDIT_ACTION_LABELS,
} from './format.js';

test('dayKeyOf formats YYYY-MM-DD with zero padding', () => {
  const d = new Date(2026, 0, 5, 12, 0, 0);
  assert.equal(dayKeyOf(d), '2026-01-05');
});

test('shiftDay shifts dates forward and backward accurately', () => {
  assert.equal(shiftDay('2026-05-10', 1), '2026-05-11');
  assert.equal(shiftDay('2026-05-10', -1), '2026-05-09');
});

test('localInputValue formats datetime-local string', () => {
  const d = new Date(2026, 4, 15, 9, 5, 0);
  assert.equal(localInputValue(d), '2026-05-15T09:05');
});

test('faNum and money format Persian numerals and currency label', () => {
  const formatted = money(250000);
  assert.ok(formatted.includes('تومان'));
  assert.ok(faNum(12).length > 0);
});

test('formatCountdown formats remaining milliseconds as Persian MM:SS and clamps <= 0 to ۰۰:۰۰', () => {
  assert.equal(formatCountdown(0), '۰۰:۰۰');
  assert.equal(formatCountdown(-5000), '۰۰:۰۰');
  assert.equal(formatCountdown(522000), '۰۸:۴۲');
  assert.equal(formatCountdown(59000), '۰۰:۵۹');
  assert.equal(formatCountdown(600000), '۱۰:۰۰');
});

test('delayMinutesOf returns explicit delayMinutes or computes difference between estimatedStart and start', () => {
  assert.equal(delayMinutesOf({ delayMinutes: 25 }), 25);
  assert.equal(
    delayMinutesOf({
      start: '2026-12-06T10:00:00.000Z',
      estimatedStart: '2026-12-06T10:20:00.000Z',
    }),
    20,
  );
  assert.equal(
    delayMinutesOf({
      start: '2026-12-06T10:00:00.000Z',
      estimatedStart: '2026-12-06T09:50:00.000Z',
    }),
    0,
  );
});

test('cancellationSourceLabel and cancellationRefundLabel format cancellation details in Persian', () => {
  assert.equal(cancellationSourceLabel({ source: 'customer' }, { forCustomer: true }), 'توسط شما');
  assert.equal(cancellationSourceLabel({ source: 'customer' }, { forCustomer: false }), 'توسط مشتری');
  assert.equal(cancellationSourceLabel({ source: 'mutual' }, { forCustomer: true }), 'با توافق دوطرفه');
  assert.equal(cancellationSourceLabel({ source: 'emergency' }), 'لغو اضطراری آرایشگاه');
  assert.equal(cancellationSourceLabel({ source: 'admin' }), 'توسط مدیریت');

  assert.equal(
    cancellationRefundLabel({ depositRefunded: true }, { depositAmount: 50000, paymentStatus: 'refunded' }),
    'بیعانه بازگشت داده شد',
  );
  assert.equal(
    cancellationRefundLabel({ depositRefunded: false }, { depositAmount: 50000, paymentStatus: 'paid' }),
    'بدون بازگشت بیعانه',
  );
  assert.equal(
    cancellationRefundLabel({ depositRefunded: false }, { depositAmount: 0, paymentStatus: 'unpaid' }),
    '',
  );
});

test('status and role dictionaries contain all Phase 3B/3C status keys', () => {
  assert.equal(STATUS_TEXT.held, 'رزرو موقت (در انتظار پرداخت)');
  assert.equal(STATUS_TEXT.pendingPayment, 'رزرو موقت (در انتظار پرداخت)');
  assert.equal(STATUS_TEXT.confirmed, 'تایید شده');
  assert.equal(STATUS_TEXT.booked, 'تایید شده');
  assert.equal(STATUS_TEXT.arrived, 'حاضر شده');
  assert.equal(STATUS_TEXT.inProgress, 'در حال انجام');
  assert.equal(STATUS_TEXT.completed, 'تکمیل شده');
  assert.equal(STATUS_TEXT.expired, 'منقضی شده');
  assert.equal(STATUS_TEXT.cancelled, 'لغو شده');
  assert.equal(STATUS_TEXT.noShow, 'عدم حضور');
  assert.equal(PAYMENT_TEXT.paid, 'بیعانه پرداخت شد');
  assert.equal(ROLE_LABELS.shopOwner, 'مالک آرایشگاه');
});

test('Phase 4 & 5 wallet, notification, audit, rating, and queue helpers format accurately in Persian', () => {
  assert.equal(WALLET_TX_LABELS.topup, 'شارژ کیف پول');
  assert.equal(WALLET_TX_LABELS.depositPay, 'پرداخت بیعانه از کیف پول');
  assert.equal(WALLET_TX_LABELS.depositRefund, 'بازگشت بیعانه به کیف پول');
  assert.equal(WALLET_TX_LABELS.adjustment, 'تعدیل دستی مدیریت');

  assert.equal(PAYMENT_METHOD_LABELS.wallet, 'کیف پول');
  assert.equal(PAYMENT_METHOD_LABELS.gateway, 'درگاه بانکی');
  assert.equal(REFUND_DEST_LABELS.wallet, 'کیف پول مشتری');

  assert.equal(NOTIFICATION_META['cancelRequest.received'].tone, 'pendingPayment');
  assert.equal(NOTIFICATION_META['review.replied'].icon, '★');
  assert.ok(AUDIT_ACTION_LABELS['wallet.adjusted']);

  assert.equal(ratingFormatted(4.67), '۴.۷');
  assert.equal(ratingFormatted(0), '۰.۰');
  assert.ok(formatSignedMoney(50000).startsWith('+'));
  assert.ok(formatSignedMoney(-25000).startsWith('−'));

  assert.equal(
    formatQueueWaitSummary({ estimatedWaitMinutes: 0, waitingCount: 0, currentDelayMinutes: 0 }),
    'صف هم‌اکنون خالی است (بدون زمان انتظار)',
  );
  const busyWait = formatQueueWaitSummary({
    estimatedWaitMinutes: 35,
    waitingCount: 3,
    currentDelayMinutes: 10,
  });
  assert.ok(busyWait.includes('۳۵ دقیقه') && busyWait.includes('۳ نفر') && busyWait.includes('۱۰ دقیقه'));
});
