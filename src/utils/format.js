const pad = (n) => String(n).padStart(2, '0');

export const toFaDigits = (n) => String(n ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

export const dayKeyOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const faNum = (n) => Number(n ?? 0).toLocaleString('fa-IR');

export const money = (n) => `${faNum(n)} تومان`;

export const dateTime = (iso) => new Date(iso).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' });

export const dateLong = (iso) => new Date(iso).toLocaleString('fa-IR', { dateStyle: 'full', timeStyle: 'short' });

export const timeOnly = (iso) => new Date(iso).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

export const dayTitle = (dayKey) => new Date(`${dayKey}T12:00:00`).toLocaleDateString('fa-IR', { dateStyle: 'full' });

export const shiftDay = (dayKey, delta) => {
  const d = new Date(`${dayKey}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return dayKeyOf(d);
};

export const localInputValue = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  return `${dayKeyOf(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Formats remaining milliseconds as Persian MM:SS (e.g. '۰۸:۴۲', returns '۰۰:۰۰' when <= 0).
 */
export const formatCountdown = (ms) => {
  const safeMs = Number(ms);
  if (!Number.isFinite(safeMs) || safeMs <= 0) {
    return '۰۰:۰۰';
  }
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${toFaDigits(pad(minutes))}:${toFaDigits(pad(seconds))}`;
};

/**
 * Computes delay minutes for an appointment from appt.delayMinutes or (estimatedStart - start).
 */
export const delayMinutesOf = (appt) => {
  if (!appt) return 0;
  if (appt.delayMinutes !== undefined && appt.delayMinutes !== null) {
    return Math.max(0, Number(appt.delayMinutes) || 0);
  }
  if (!appt.start) return 0;
  const est = new Date(appt.estimatedStart || appt.start).getTime();
  const base = new Date(appt.start).getTime();
  if (Number.isNaN(est) || Number.isNaN(base)) return 0;
  return Math.max(0, Math.round((est - base) / 60000));
};

/**
 * Returns a Persian human-readable label for a cancellation's source / actor.
 */
export const cancellationSourceLabel = (cancellation, { forCustomer = false } = {}) => {
  if (!cancellation) return '';
  const src = String(
    cancellation.source || cancellation.kind || cancellation.type || cancellation.by || cancellation.cancelledByRole || '',
  );
  switch (src) {
    case 'customer':
    case 'customerSelf':
      return forCustomer ? 'توسط شما' : 'توسط مشتری';
    case 'mutual':
    case 'shopMutual':
    case 'cancelRequest':
    case 'mutualConsent':
    case 'shopRequestAccepted':
      return 'با توافق دوطرفه';
    case 'emergency':
    case 'shopEmergency':
    case 'emergencyCancel':
      return 'لغو اضطراری آرایشگاه';
    case 'admin':
    case 'superAdmin':
    case 'management':
    case 'forceCancel':
    case 'system':
    case 'shopPolicyChange':
      return 'توسط مدیریت';
    case 'shop':
    case 'shopOwner':
    case 'barber':
    case 'walkInCancel':
      return 'توسط آرایشگاه';
    default:
      return forCustomer ? 'لغو شده' : 'لغو شده';
  }
};

/**
 * Returns Persian label for whether the paid deposit was refunded on cancellation.
 */
export const cancellationRefundLabel = (cancellation, appt = null) => {
  if (!cancellation && !appt) return '';
  const hasPaidDeposit =
    Boolean(cancellation?.depositRefunded) ||
    Number(cancellation?.refundAmount || 0) > 0 ||
    Number(appt?.depositAmount || 0) > 0 ||
    appt?.paymentStatus === 'refunded' ||
    appt?.paymentStatus === 'paid';

  if (!hasPaidDeposit) return '';

  const refunded =
    cancellation?.depositRefunded === true ||
    cancellation?.refunded === true ||
    Number(cancellation?.refundAmount || 0) > 0 ||
    appt?.paymentStatus === 'refunded';

  return refunded ? 'بیعانه بازگشت داده شد' : 'بدون بازگشت بیعانه';
};

export const STATUS_TEXT = {
  held: 'رزرو موقت (در انتظار پرداخت)',
  pendingPayment: 'رزرو موقت (در انتظار پرداخت)',
  confirmed: 'تایید شده',
  booked: 'تایید شده',
  arrived: 'حاضر شده',
  inProgress: 'در حال انجام',
  completed: 'تکمیل شده',
  expired: 'منقضی شده',
  cancelled: 'لغو شده',
  noShow: 'عدم حضور',
};

export const PAYMENT_TEXT = {
  unpaid: 'پرداخت‌نشده',
  paid: 'بیعانه پرداخت شد',
  failed: 'پرداخت ناموفق',
  refunded: 'بازگشت داده شد',
};

export const SOURCE_TEXT = {
  online: 'آنلاین',
  walkIn: 'حضوری',
};

export const ROLE_LABELS = {
  superAdmin: 'سوپر ادمین',
  admin: 'ادمین',
  shopOwner: 'مالک آرایشگاه',
  barber: 'آرایشگر',
  customer: 'مشتری',
};

export const ROLE_ORDER = ['customer', 'barber', 'shopOwner', 'admin', 'superAdmin'];

export const WALLET_TX_LABELS = {
  topup: 'شارژ کیف پول',
  depositPay: 'پرداخت بیعانه از کیف پول',
  depositRefund: 'بازگشت بیعانه به کیف پول',
  adjustment: 'تعدیل دستی مدیریت',
};

export const PAYMENT_METHOD_LABELS = {
  none: 'بدون پرداخت',
  gateway: 'درگاه بانکی',
  wallet: 'کیف پول',
};

export const REFUND_DEST_LABELS = {
  none: 'بدون بازگشت وجه',
  gateway: 'درگاه بانکی',
  wallet: 'کیف پول مشتری',
};

export const NOTIFICATION_META = {
  'appointment.confirmed': { label: 'تایید نوبت', tone: 'completed', icon: '✓' },
  'appointment.delayed': { label: 'تاخیر در صف', tone: 'pendingPayment', icon: '⏱' },
  'cancelRequest.received': { label: 'درخواست لغو آرایشگاه', tone: 'pendingPayment', icon: '⚠' },
  'cancelRequest.responded': { label: 'پاسخ به درخواست لغو', tone: 'confirmed', icon: '↩' },
  'appointment.emergencyCancelled': { label: 'لغو اضطراری', tone: 'cancelled', icon: '!' },
  'appointment.noShow': { label: 'ثبت عدم حضور', tone: 'noShow', icon: '×' },
  'appointment.noShowReverted': { label: 'بازگشت نوبت از عدم حضور', tone: 'completed', icon: '↺' },
  'review.replied': { label: 'پاسخ به نظر شما', tone: 'inProgress', icon: '★' },
};

export const AUDIT_ACTION_LABELS = {
  'appointment.created': 'ثبت نوبت جدید',
  'appointment.paid': 'پرداخت بیعانه نوبت',
  'appointment.cancelled': 'لغو نوبت',
  'appointment.rescheduled': 'تغییر زمان نوبت',
  'appointment.arrived': 'ثبت حضور مشتری',
  'appointment.started': 'شروع خدمت',
  'appointment.completed': 'تکمیل خدمت و تسویه',
  'appointment.noShow': 'ثبت عدم حضور',
  'appointment.noShowReverted': 'بازگردانی از عدم حضور',
  'appointment.emergencyCancelled': 'لغو اضطراری نوبت',
  'cancelRequest.created': 'ارسال درخواست لغو',
  'cancelRequest.responded': 'پاسخ به درخواست لغو',
  'cancelRequest.withdrawn': 'پس گرفتن درخواست لغو',
  'wallet.topup': 'شارژ کیف پول',
  'wallet.adjusted': 'تعدیل دستی کیف پول',
  'shop.updated': 'ویرایش تنظیمات آرایشگاه',
  'barber.deactivated': 'غیرفعال‌سازی آرایشگر',
  'service.deleted': 'حذف خدمت آرایشگر',
  'review.created': 'ثبت امتیاز و نظر',
  'review.replied': 'پاسخ آرایشگاه به نظر',
  'review.deleted': 'حذف نظر',
};

export const AUDIT_ENTITY_LABELS = {
  appointment: 'نوبت',
  shop: 'آرایشگاه',
  barber: 'آرایشگر',
  service: 'خدمت',
  user: 'کاربر',
  wallet: 'کیف پول',
  walletTransaction: 'تراکنش کیف پول',
  review: 'نظر و امتیاز',
  cancelRequest: 'درخواست لغو',
};

export const ratingFormatted = (avg) => {
  const num = Number(avg ?? 0);
  if (!Number.isFinite(num) || num <= 0) return '۰.۰';
  return toFaDigits(num.toFixed(1));
};

export const formatSignedMoney = (signedAmount) => {
  const n = Number(signedAmount ?? 0);
  if (!Number.isFinite(n) || n === 0) return money(0);
  const absText = money(Math.abs(n));
  return n > 0 ? `+${absText}` : `−${absText}`;
};

export const formatQueueWaitSummary = (queueStatus) => {
  if (!queueStatus) return '';
  const wait = Math.max(0, Number(queueStatus.estimatedWaitMinutes ?? 0));
  const waitingCount = Math.max(0, Number(queueStatus.waitingCount ?? 0));
  const delay = Math.max(0, Number(queueStatus.currentDelayMinutes ?? 0));
  if (waitingCount === 0 && wait === 0) {
    return 'صف هم‌اکنون خالی است (بدون زمان انتظار)';
  }
  const delaySuffix = delay > 0 ? ` — ${faNum(delay)} دقیقه تاخیر جاری` : '';
  return `تخمین انتظار فعلی: ${faNum(wait)} دقیقه (${faNum(waitingCount)} نفر در صف)${delaySuffix}`;
};

