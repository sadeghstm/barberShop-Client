import { faNum } from './format.js';

/**
 * Pure helpers for Phase 6: advanced shop search, barber leaves, and admin overview.
 */

export const SHOP_SORT_OPTIONS = [
  { value: 'newest', label: 'جدیدترین' },
  { value: 'rating', label: 'بیشترین امتیاز' },
  { value: 'name', label: 'حروف الفبا' },
];

export const MIN_RATING_OPTIONS = [
  { value: 0, label: 'همه امتیازها' },
  { value: 3, label: '۳+ ستاره' },
  { value: 3.5, label: '۳.۵+ ستاره' },
  { value: 4, label: '۴+ ستاره' },
  { value: 4.5, label: '۴.۵+ ستاره' },
];

/**
 * Builds query parameters for GET /api/shops with all Phase 6 filters.
 */
export function buildShopListQuery({
  page = 1,
  limit = 10,
  search = '',
  province = '',
  city = '',
  serviceId = '',
  minRating = 0,
  sort = 'newest',
} = {}) {
  const qs = new URLSearchParams();
  qs.set('page', String(Math.max(1, Number(page) || 1)));
  qs.set('limit', String(Math.max(1, Number(limit) || 10)));

  const trimmedSearch = String(search || '').trim();
  if (trimmedSearch) qs.set('search', trimmedSearch);
  if (String(province || '').trim()) qs.set('province', String(province).trim());
  if (String(city || '').trim()) qs.set('city', String(city).trim());
  if (String(serviceId || '').trim()) qs.set('serviceId', String(serviceId).trim());

  const ratingNum = Number(minRating);
  if (Number.isFinite(ratingNum) && ratingNum > 0) {
    qs.set('minRating', String(Math.min(5, ratingNum)));
  }

  const validSorts = new Set(['newest', 'rating', 'name']);
  if (validSorts.has(sort) && sort !== 'newest') {
    qs.set('sort', sort);
  }
  return qs;
}

/**
 * Generates all 288 HH:mm time strings with strict 5-minute steps (00:00 .. 23:55).
 */
export function buildTimeOptions5Min() {
  const out = [];
  for (let h = 0; h < 24; h += 1) {
    const hh = String(h).padStart(2, '0');
    for (let m = 0; m < 60; m += 5) {
      const mm = String(m).padStart(2, '0');
      out.push(`${hh}:${mm}`);
    }
  }
  return out;
}

export function timeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return NaN;
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return NaN;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return NaN;
  return h * 60 + m;
}

export function isValidFiveMinHHMM(hhmm) {
  const mins = timeToMinutes(hhmm);
  return Number.isFinite(mins) && mins % 5 === 0;
}

/**
 * Validates and constructs payload for POST /api/shops/:shopId/barbers/:barberId/leaves.
 */
export function validateLeavePayload({ date, isFullDay, startTime, endTime, reason } = {}) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    return { valid: false, error: 'لطفاً تاریخ مرخصی را انتخاب کنید.', payload: null };
  }

  const trimmedReason = String(reason || '').trim();
  if (isFullDay) {
    const payload = { date: String(date), isFullDay: true };
    if (trimmedReason) payload.reason = trimmedReason;
    return { valid: true, error: '', payload };
  }

  if (!isValidFiveMinHHMM(startTime) || !isValidFiveMinHHMM(endTime)) {
    return { valid: false, error: 'ساعت شروع و پایان مرخصی باید مضرب ۵ دقیقه باشد.', payload: null };
  }

  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  if (endMins <= startMins) {
    return { valid: false, error: 'ساعت پایان مرخصی باید بعد از ساعت شروع باشد.', payload: null };
  }

  const payload = {
    date: String(date),
    isFullDay: false,
    startTime: String(startTime).trim(),
    endTime: String(endTime).trim(),
  };
  if (trimmedReason) payload.reason = trimmedReason;
  return { valid: true, error: '', payload };
}

/**
 * Detects whether an API error corresponds to BARBER_ON_LEAVE.
 */
export function isBarberOnLeaveError(err) {
  if (!err) return false;
  return (
    err.reasonCode === 'BARBER_ON_LEAVE' ||
    err.details?.reasonCode === 'BARBER_ON_LEAVE' ||
    err.code === 'BARBER_ON_LEAVE'
  );
}

/**
 * Computes inclusive calendar days between two YYYY-MM-DD keys.
 */
export function diffDaysInclusive(fromKey, toKey) {
  if (!fromKey || !toKey) return 0;
  const s = new Date(`${fromKey}T12:00:00Z`).getTime();
  const e = new Date(`${toKey}T12:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return Math.round((e - s) / 86400000) + 1;
}

/**
 * Formats leave cancellation summary returned when forceCancel succeeds.
 */
export function formatLeaveForceSummary(res) {
  const cancelled = Number(res?.cancelledAppointments ?? 0);
  const refundedCount = Number(res?.refundedCount ?? 0);
  const refundAmount = Number(res?.totalRefundAmount ?? 0);
  if (cancelled <= 0) return 'مرخصی آرایشگر با موفقیت ثبت شد.';
  const parts = [`مرخصی ثبت شد و ${faNum(cancelled)} نوبت متاثر لغو گردید`];
  if (refundedCount > 0 || refundAmount > 0) {
    parts.push(`(${faNum(refundedCount)} بیعانه به مبلغ ${faNum(refundAmount)} تومان به کیف پول مشتریان بازگشت داده شد)`);
  }
  return parts.join(' ') + '.';
}

/**
 * Extracts full-day leave entries for JalaliDatePicker disabledDates prop.
 */
export function fullDayLeavesToDisabledDates(leaves = []) {
  if (!Array.isArray(leaves)) return [];
  return leaves
    .filter((l) => l && l.date && l.isFullDay)
    .map((l) => ({
      date: String(l.date).slice(0, 10),
      reason: l.reason ? `مرخصی آرایشگر — ${l.reason}` : 'مرخصی تمام‌روز آرایشگر',
    }));
}
