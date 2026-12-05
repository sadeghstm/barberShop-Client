import { faNum, dayKeyOf, localInputValue } from './format.js';

export const faDigits = (n) => String(n ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const JALALI_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export const JALALI_WEEKDAYS_LONG = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
];

export const TIME_PERIODS = [
  { id: 'morning', label: 'صبح (۰۸ تا ۱۲)', startHour: 8, endHour: 11 },
  { id: 'noon', label: 'ظهر (۱۲ تا ۱۶)', startHour: 12, endHour: 15 },
  { id: 'evening', label: 'عصر (۱۶ تا ۲۰)', startHour: 16, endHour: 19 },
  { id: 'night', label: 'شب (۲۰ تا ۲۳)', startHour: 20, endHour: 22 },
];

export const FIVE_MIN_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

/**
 * Converts Gregorian (gy, gm, gd) [1-indexed] to Jalali (jy, jm, jd) [1-indexed].
 */
export function toJalali(gy, gm, gd) {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    g_d_m[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}

/**
 * Converts Jalali (jy, jm, jd) [1-indexed] to Gregorian (gy, gm, gd) [1-indexed].
 */
export function toGregorian(jy, jm, jd) {
  const jy1 = jy + 1595;
  let days =
    -355668 +
    365 * jy1 +
    Math.floor(jy1 / 33) * 8 +
    Math.floor(((jy1 % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const sal_a = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm;
  for (gm = 0; gm < 13 && gd > sal_a[gm]; gm++) {
    gd -= sal_a[gm];
  }
  return { gy, gm, gd };
}

export function isJalaliLeapYear(jy) {
  const g1 = toGregorian(jy, 12, 30);
  const jCheck = toJalali(g1.gy, g1.gm, g1.gd);
  return jCheck.jy === jy && jCheck.jm === 12 && jCheck.jd === 30;
}

export function jalaliMonthLength(jy, jm) {
  if (jm >= 1 && jm <= 6) return 31;
  if (jm >= 7 && jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function dateToJalali(date) {
  const d = date instanceof Date ? date : new Date(date);
  return toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function jalaliToDate(jy, jm, jd, hour = 0, minute = 0) {
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return new Date(gy, gm - 1, gd, hour, minute, 0, 0);
}

/**
 * Converts JS Date.getDay() (0=Sun..6=Sat) to Iranian week index (0=Sat..6=Fri).
 */
export function iranianWeekdayIndex(date) {
  return (date.getDay() + 1) % 7;
}

/**
 * Rounds any Date UP to the nearest multiple of 5 minutes (with 0 seconds and 0 ms).
 * If already on a 5-minute boundary with 0 seconds, keeps it; otherwise advances to next 5-min slot.
 */
export function roundUpToFiveMinutes(inputDate = new Date()) {
  const d = new Date(inputDate.getTime());
  const sec = d.getSeconds();
  const ms = d.getMilliseconds();
  const min = d.getMinutes();

  d.setSeconds(0, 0);
  const rem = min % 5;
  if (rem !== 0) {
    d.setMinutes(min + (5 - rem));
  } else if (sec > 0 || ms > 0) {
    d.setMinutes(min + 5);
  }
  return d;
}

/**
 * Snaps any Date or datetime-local string to a valid 5-minute multiple (00, 05, 10, ..., 55)
 * with seconds=0 and ms=0.
 */
export function snapToFiveMinutes(input) {
  const d = input instanceof Date ? new Date(input.getTime()) : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  d.setSeconds(0, 0);
  const min = d.getMinutes();
  const rem = min % 5;
  if (rem !== 0) {
    const snapped = rem >= 3 ? min + (5 - rem) : min - rem;
    d.setMinutes(snapped);
  }
  return d;
}

export function isValidFiveMinStep(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return false;
  return d.getMinutes() % 5 === 0 && d.getSeconds() === 0;
}

/**
 * Builds the calendar month grid for a Jalali year and month (1..12).
 */
export function getJalaliMonthGrid(jy, jm, now = new Date()) {
  const length = jalaliMonthLength(jy, jm);
  const firstDate = jalaliToDate(jy, jm, 1);
  const leadingEmpty = iranianWeekdayIndex(firstDate);
  const todayKey = dayKeyOf(now);

  const cells = [];
  for (let i = 0; i < leadingEmpty; i++) {
    cells.push({ empty: true, key: `empty-${i}` });
  }

  for (let jd = 1; jd <= length; jd++) {
    const dateObj = jalaliToDate(jy, jm, jd, 12, 0);
    const dayKey = dayKeyOf(dateObj);
    const weekdayIdx = iranianWeekdayIndex(dateObj);
    cells.push({
      empty: false,
      key: dayKey,
      jy,
      jm,
      jd,
      jdFa: faNum(jd),
      dayKey,
      weekdayIdx,
      weekdayName: JALALI_WEEKDAYS_LONG[weekdayIdx],
      isToday: dayKey === todayKey,
      isPast: dayKey < todayKey,
      isFriday: weekdayIdx === 6,
    });
  }

  return cells;
}

/**
 * Formats a selected dayKey ('YYYY-MM-DD') and time ('HH:mm') into a readable Persian summary.
 */
export function formatJalaliSelection(dayKey, timeStr) {
  if (!dayKey) return '';
  const [y, m, d] = dayKey.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dateObj = new Date(y, m - 1, d, 12, 0);
  const { jy, jm, jd } = dateToJalali(dateObj);
  const weekday = JALALI_WEEKDAYS_LONG[iranianWeekdayIndex(dateObj)];
  const datePart = `${weekday} ${faNum(jd)} ${JALALI_MONTHS[jm - 1]} ${faDigits(jy)}`;
  if (!timeStr) return datePart;
  return `${datePart} — ساعت ${timeStr}`;
}

/**
 * Combines dayKey ('YYYY-MM-DD') and timeStr ('HH:mm') into a localInputValue ('YYYY-MM-DDTHH:mm')
 * guaranteed to be on a 5-minute boundary.
 */
export function combineDayAndTime(dayKey, hour, minute) {
  if (!dayKey) return '';
  const [y, m, d] = dayKey.split('-').map(Number);
  const safeMin = Math.floor(Number(minute) / 5) * 5;
  const dateObj = new Date(y, m - 1, d, Number(hour), safeMin, 0, 0);
  return localInputValue(dateObj);
}
