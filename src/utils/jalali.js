import { faNum, dayKeyOf, localInputValue } from './format.js';

const pad2 = (n) => String(n).padStart(2, '0');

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

export const WEEKDAYS = [
  { key: 'sat', short: 'ش', label: 'شنبه' },
  { key: 'sun', short: 'ی', label: 'یکشنبه' },
  { key: 'mon', short: 'د', label: 'دوشنبه' },
  { key: 'tue', short: 'س', label: 'سه‌شنبه' },
  { key: 'wed', short: 'چ', label: 'چهارشنبه' },
  { key: 'thu', short: 'پ', label: 'پنج‌شنبه' },
  { key: 'fri', short: 'ج', label: 'جمعه' },
];

export const JALALI_WEEKDAYS_SHORT = WEEKDAYS.map((w) => w.short);
export const JALALI_WEEKDAYS_LONG = WEEKDAYS.map((w) => w.label);

export const FIVE_MIN_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

/**
 * Borkowski calendar breaks for accurate Jalali leap year calculation.
 */
const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
  1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178,
];

const div = (a, b) => Math.trunc(a / b);
const mod = (a, b) => a - Math.trunc(a / b) * b;

function jalCal(jy) {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm;
  let jump;
  let leap;
  let n;

  for (let i = 1; i < bl; i += 1) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) {
    leap = 4;
  }
  return { leap, gy, march };
}

function g2d(gy, gm, gd) {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

/**
 * Converts Gregorian (gy, gm, gd) [1-indexed] to Jalali (jy, jm, jd) [1-indexed].
 */
export function gregorianToJalali(gy, gm, gd) {
  const jdn = g2d(Number(gy), Number(gm), Number(gd));
  const gy0 = d2g(jdn).gy;
  let jy = gy0 - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy0, 3, r.march);
  let k = jdn - jdn1f;
  let jm;
  let jd;

  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

/**
 * Converts Jalali (jy, jm, jd) [1-indexed] to Gregorian (gy, gm, gd) [1-indexed].
 */
export function jalaliToGregorian(jy, jm, jd) {
  const r = jalCal(Number(jy));
  const jdn1f = g2d(r.gy, 3, r.march);
  const m = Number(jm);
  const d = Number(jd);
  const jdn = jdn1f + (m - 1) * 31 - div(m, 7) * (m - 7) + d - 1;
  return d2g(jdn);
}

// Aliases for backward compatibility
export const toJalali = gregorianToJalali;
export const toGregorian = jalaliToGregorian;

export function isJalaliLeapYear(jy) {
  return jalCal(Number(jy)).leap === 0;
}

export function jalaliMonthLength(jy, jm) {
  const m = Number(jm);
  if (m >= 1 && m <= 6) return 31;
  if (m >= 7 && m <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function dayKeyToJalali(dayKey) {
  if (!dayKey || typeof dayKey !== 'string') return null;
  const [gy, gm, gd] = dayKey.slice(0, 10).split('-').map(Number);
  if (!gy || !gm || !gd) return null;
  return gregorianToJalali(gy, gm, gd);
}

export function jalaliToDayKey(jy, jm, jd) {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}

export function dateToJalali(date) {
  const d = date instanceof Date ? date : new Date(date);
  return gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function jalaliToDate(jy, jm, jd, hour = 0, minute = 0) {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return new Date(gy, gm - 1, gd, hour, minute, 0, 0);
}

/**
 * Converts JS Date.getDay() (0=Sun..6=Sat) to Iranian week index (0=Sat..6=Fri).
 */
export function iranianWeekdayIndex(date) {
  return (date.getDay() + 1) % 7;
}

export function weekdayOfDayKey(dayKey) {
  const [gy, gm, gd] = dayKey.slice(0, 10).split('-').map(Number);
  const dateObj = new Date(gy, gm - 1, gd, 12, 0, 0);
  const idx = iranianWeekdayIndex(dateObj);
  return WEEKDAYS[idx];
}

/**
 * Returns today's YYYY-MM-DD in Asia/Tehran timezone.
 */
export function tehranTodayKey(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback to UTC+03:30 offset calculation
  }
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const tehranDate = new Date(utcMs + 3.5 * 3600000);
  return dayKeyOf(tehranDate);
}

export function addDaysToDayKey(dayKey, deltaDays) {
  const [gy, gm, gd] = dayKey.slice(0, 10).split('-').map(Number);
  const d = new Date(gy, gm - 1, gd, 12, 0, 0);
  d.setDate(d.getDate() + Number(deltaDays));
  return dayKeyOf(d);
}

/**
 * Formats 'YYYY-MM-DD' as 'شنبه ۱۵ آذر ۱۴۰۵'
 */
export function formatJalaliFull(dayKey) {
  const j = dayKeyToJalali(dayKey);
  if (!j) return '';
  const wd = weekdayOfDayKey(dayKey);
  return `${wd.label} ${faDigits(j.jd)} ${JALALI_MONTHS[j.jm - 1]} ${faDigits(j.jy)}`;
}

/**
 * Formats 'YYYY-MM-DD' as '۱۴۰۵/۰۹/۱۵'
 */
export function formatJalaliShort(dayKey) {
  const j = dayKeyToJalali(dayKey);
  if (!j) return '';
  return `${faDigits(j.jy)}/${faDigits(pad2(j.jm))}/${faDigits(pad2(j.jd))}`;
}

/**
 * Builds a 7-column Saturday-first grid of cells { dayKey, jd, jdFa, isToday, weekdayKey, weekdayLabel, empty }
 */
export function buildJalaliMonthGrid(jy, jm, now = new Date()) {
  const length = jalaliMonthLength(jy, jm);
  const firstDayKey = jalaliToDayKey(jy, jm, 1);
  const [gy1, gm1, gd1] = firstDayKey.split('-').map(Number);
  const firstDate = new Date(gy1, gm1 - 1, gd1, 12, 0, 0);
  const leadingEmpty = iranianWeekdayIndex(firstDate);
  const todayKey = tehranTodayKey(now);

  const cells = [];
  for (let i = 0; i < leadingEmpty; i += 1) {
    cells.push({
      empty: true,
      key: `empty-${i}`,
      dayKey: null,
      jd: null,
      jdFa: '',
      isToday: false,
      weekdayKey: WEEKDAYS[i].key,
      weekdayLabel: WEEKDAYS[i].label,
    });
  }

  for (let jd = 1; jd <= length; jd += 1) {
    const dayKey = jalaliToDayKey(jy, jm, jd);
    const weekdayIdx = (leadingEmpty + jd - 1) % 7;
    const wd = WEEKDAYS[weekdayIdx];
    cells.push({
      empty: false,
      key: dayKey,
      jy,
      jm,
      jd,
      jdFa: faDigits(jd),
      dayKey,
      weekdayIdx,
      weekdayKey: wd.key,
      weekdayName: wd.label,
      weekdayLabel: wd.label,
      isToday: dayKey === todayKey,
      isPast: dayKey < todayKey,
      isFriday: wd.key === 'fri',
    });
  }

  return cells;
}

export const getJalaliMonthGrid = buildJalaliMonthGrid;

/**
 * Rounds any Date UP to the nearest multiple of 5 minutes (with 0 seconds and 0 ms).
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
 * Snaps any Date or datetime-local string to a valid 5-minute multiple (00, 05, 10, ..., 55).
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

export function formatJalaliSelection(dayKey, timeStr) {
  if (!dayKey) return '';
  const datePart = formatJalaliFull(dayKey);
  if (!timeStr) return datePart;
  return `${datePart} — ساعت ${faDigits(timeStr)}`;
}

export function combineDayAndTime(dayKey, hour, minute) {
  if (!dayKey) return '';
  const [y, m, d] = dayKey.split('-').map(Number);
  const safeMin = Math.floor(Number(minute) / 5) * 5;
  const dateObj = new Date(y, m - 1, d, Number(hour), safeMin, 0, 0);
  return localInputValue(dateObj);
}

/**
 * Formats an ISO UTC timestamp into HH:mm in Asia/Tehran (with English or Persian digits).
 */
export function tehranTimeHHMM(isoString, persianDigits = false) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  let hhmm = '';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const h = parts.find((p) => p.type === 'hour')?.value ?? pad2(d.getHours());
    const m = parts.find((p) => p.type === 'minute')?.value ?? pad2(d.getMinutes());
    hhmm = `${h}:${m}`;
  } catch {
    hhmm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  return persianDigits ? faDigits(hhmm) : hhmm;
}
