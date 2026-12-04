const pad = (n) => String(n).padStart(2, '0');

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

export const STATUS_TEXT = {
  pendingPayment: 'در انتظار پرداخت بیعانه',
  booked: 'رزرو شده',
  inProgress: 'در حال انجام',
  completed: 'انجام شد',
  cancelled: 'لغو شد',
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
