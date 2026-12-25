<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api.js';
import { auth, isAdmin, isOwner, refreshUser, updateWalletBalance } from '../store/auth.js';
import { refreshUnreadCount } from '../store/notifications.js';
import { useAction } from '../composables/useAction.js';
import { useCountdown } from '../composables/useCountdown.js';
import {
  money,
  faNum,
  formatQueueWaitSummary,
  PAYMENT_METHOD_LABELS,
} from '../utils/format.js';
import {
  WEEKDAYS,
  faDigits,
  tehranTodayKey,
  addDaysToDayKey,
  formatJalaliFull,
  formatJalaliShort,
  tehranTimeHHMM,
  snapToFiveMinutes,
} from '../utils/jalali.js';
import { isBarberOnLeaveError, fullDayLeavesToDisabledDates } from '../utils/phase6.js';
import Msg from '../components/Msg.vue';
import SlotPicker from '../components/SlotPicker.vue';
import StarRating from '../components/StarRating.vue';
import Pager from '../components/Pager.vue';

const route = useRoute();
const router = useRouter();
const shopId = route.params.id;
const { error: bookError, notice: bookNotice, busy, run } = useAction();

const shop = ref(null);
const barbers = ref([]);
const loading = ref(true);
const error = ref('');

const selected = ref(null);
const lastSelected = ref(null);
const selectedStartIso = ref('');
const slotRefreshKey = ref(0);
const slotPickerRef = ref(null);
const favBusy = ref(false);
const pendingAppt = ref(null);
const bookDone = ref(null);
const activeHoldConflict = ref(false);

// Payment Method & Conflict State
const payMethod = ref('gateway'); // 'gateway' | 'wallet'
const insufficientWallet = ref(false);
const holdExpiredFromServer = ref(false);

// Public Shop Reviews State
const REVIEWS_LIMIT = 10;
const reviews = ref([]);
const reviewsTotal = ref(0);
const reviewsPage = ref(1);
const reviewsBarberId = ref('');
const reviewsAvg = ref(0);
const reviewsCount = ref(0);
const reviewsLoading = ref(false);
const reviewsError = ref('');
const replyOpenId = ref(null);
const replyText = ref('');
const replyBusy = ref(false);

const {
  formatted: holdCountdownText,
  isExpired: isHoldExpired,
  isUrgent: isHoldUrgent,
  tick: tickCountdown,
} = useCountdown(() => pendingAppt.value?.heldUntil);

const initialOf = (name) => (name || 'آ').trim().slice(0, 1);

const walletBalance = computed(() => Number(auth.user?.walletBalance ?? 0));
const canReplyReviews = computed(
  () => Boolean(auth.user && (isAdmin() || (isOwner() && String(auth.user.shopId) === String(shopId)))),
);

function canDeleteReview(rev) {
  if (!auth.user || !rev) return false;
  return isAdmin() || String(rev.customerId) === String(auth.user.id);
}

function formatBookedJalaliTime(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const dayKey = tehranTodayKey(d);
  const timeFa = tehranTimeHHMM(isoStr, true);
  return `${formatJalaliFull(dayKey)} — ساعت ${timeFa}`;
}

function formatReviewDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return formatJalaliShort(tehranTodayKey(d));
}

function isPriceHidden(service) {
  if (!service) return true;
  if (service.priceHidden === true) return true;
  if (service.price === undefined || service.price === null || Number.isNaN(Number(service.price))) {
    return true;
  }
  if (!auth.user && shop.value?.priceVisibility !== 'public' && service.priceVisible === false) {
    return true;
  }
  return false;
}

const anyPriceHidden = computed(() =>
  barbers.value.some((b) => (b.services || []).some((s) => isPriceHidden(s))),
);

const workingHoursSummary = computed(() => {
  const wh = shop.value?.workingHours;
  if (!Array.isArray(wh) || wh.length === 0) {
    return WEEKDAYS.map((w) => ({
      key: w.key,
      label: w.label,
      isOpen: w.key !== 'fri',
      intervalsText: w.key === 'fri' ? 'تعطیل' : `${faDigits('09:00')} تا ${faDigits('21:00')}`,
    }));
  }
  return WEEKDAYS.map((w) => {
    const row = wh.find((r) => (r.day || r.weekday || r.key) === w.key);
    if (!row) {
      return {
        key: w.key,
        label: w.label,
        isOpen: false,
        intervalsText: 'تعطیل',
      };
    }
    const open =
      row.isOpen !== false &&
      row.closed !== true &&
      Array.isArray(row.intervals) &&
      row.intervals.length > 0;
    const text = open
      ? row.intervals.map((iv) => `${faDigits(iv.start)} تا ${faDigits(iv.end)}`).join(' و ')
      : 'تعطیل';
    return {
      key: w.key,
      label: w.label,
      isOpen: open,
      intervalsText: text,
    };
  });
});

const upcomingHolidays = computed(() => {
  const list = Array.isArray(shop.value?.holidays) ? shop.value.holidays : [];
  return list
    .map((h) => (typeof h === 'string' ? { date: h, reason: '' } : { date: h.date, reason: h.reason || '' }))
    .filter((h) => h.date)
    .sort((a, b) => a.date.localeCompare(b.date));
});

async function loadReviews() {
  reviewsLoading.value = true;
  reviewsError.value = '';
  try {
    const qs = new URLSearchParams({
      page: String(reviewsPage.value),
      limit: String(REVIEWS_LIMIT),
    });
    if (reviewsBarberId.value) qs.set('barberId', reviewsBarberId.value);
    const data = await api.get(`/api/shops/${shopId}/reviews?${qs}`);
    reviews.value = data.items || [];
    reviewsTotal.value = Number(data.total ?? reviews.value.length);
    reviewsAvg.value = Number(data.ratingAverage ?? data.averageRating ?? shop.value?.ratingAverage ?? 0);
    reviewsCount.value = Number(data.ratingCount ?? shop.value?.ratingCount ?? reviewsTotal.value);
  } catch (err) {
    reviewsError.value = err.message;
  } finally {
    reviewsLoading.value = false;
  }
}

watch(reviewsBarberId, () => {
  if (reviewsPage.value === 1) loadReviews();
  else reviewsPage.value = 1;
});
watch(reviewsPage, loadReviews);

function setSlotPickerRef(el) {
  if (el) slotPickerRef.value = el;
}

async function fetchBarberLeaves(barberId) {
  const from = tehranTodayKey();
  const to = addDaysToDayKey(from, 60);
  try {
    const res = await api.get(`/api/shops/${shopId}/barbers/${barberId}/leaves?from=${from}&to=${to}`);
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

async function toggleShopFavorite() {
  if (!auth.user) {
    router.push({ name: 'login', query: { redirect: route.fullPath } });
    return;
  }
  if (!shop.value || favBusy.value) return;
  favBusy.value = true;
  const prev = Boolean(shop.value.isFavorite);
  shop.value.isFavorite = !prev;
  try {
    if (prev) {
      await api.delete(`/api/favorites/${shopId}`);
    } else {
      await api.post(`/api/favorites/${shopId}`);
    }
  } catch (err) {
    shop.value.isFavorite = prev;
    bookError.value = err.message || 'خطا در به‌روزرسانی علاقه‌مندی‌ها';
  } finally {
    favBusy.value = false;
  }
}

onMounted(async () => {
  try {
    shop.value = (await api.get(`/api/shops/${shopId}`)).shop;
    const list = (await api.get(`/api/shops/${shopId}/barbers`)).items;
    barbers.value = await Promise.all(
      list.map(async (b) => {
        const [svcRes, queueRes, leaves] = await Promise.all([
          api.get(`/api/shops/${shopId}/barbers/${b.id}/services`),
          api.get(`/api/shops/${shopId}/barbers/${b.id}/queue-status`).catch(() => null),
          fetchBarberLeaves(b.id),
        ]);
        const priceVisible = svcRes.priceVisible;
        const items = (svcRes.items || []).map((s) => ({
          ...s,
          priceVisible,
          priceHidden:
            s.priceHidden === true ||
            priceVisible === false ||
            s.price === undefined ||
            s.price === null ||
            (!auth.user && shop.value?.priceVisibility !== 'public' && s.priceHidden !== false && priceVisible !== true),
        }));
        return {
          ...b,
          services: items,
          queueStatus: queueRes,
          leaves,
        };
      }),
    );
    await loadReviews();
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
});

function choose(barber, service) {
  if (!auth.user) {
    router.push({ name: 'login', query: { redirect: route.fullPath } });
    return;
  }
  selected.value = { barber, service };
  lastSelected.value = { barber, service };
  selectedStartIso.value = '';
  slotRefreshKey.value += 1;
  bookError.value = '';
  bookNotice.value = '';
  bookDone.value = null;
  activeHoldConflict.value = false;
  insufficientWallet.value = false;
  holdExpiredFromServer.value = false;
}

const isSelected = (barber, service) =>
  selected.value &&
  selected.value.barber.id === barber.id &&
  selected.value.service.serviceId === service.serviceId;

async function book() {
  if (!selectedStartIso.value) {
    bookError.value = 'لطفاً یک زمان آزاد را از تقویم انتخاب کنید';
    return;
  }
  const normalizedDate = snapToFiveMinutes(selectedStartIso.value);
  if (!normalizedDate) {
    bookError.value = 'تاریخ و ساعت انتخاب‌شده معتبر نیست';
    return;
  }

  bookError.value = '';
  bookNotice.value = '';
  activeHoldConflict.value = false;
  insufficientWallet.value = false;
  holdExpiredFromServer.value = false;
  busy.value = true;

  try {
    const result = await api.post('/api/appointments', {
      barberId: selected.value.barber.id,
      serviceId: selected.value.service.serviceId,
      start: normalizedDate.toISOString(),
    });

    if (result?.appointment) {
      const appt = result.appointment;
      if (appt.status === 'held' || appt.status === 'pendingPayment') {
        const heldUntil =
          appt.heldUntil || new Date(Date.now() + 10 * 60 * 1000).toISOString();
        pendingAppt.value = {
          ...appt,
          heldUntil,
          barberName: selected.value.barber.displayName,
          serviceTitle: selected.value.service.title,
        };
        payMethod.value = walletBalance.value >= Number(appt.depositAmount || 0) ? 'wallet' : 'gateway';
        tickCountdown();
      } else {
        bookDone.value = appt;
      }
      lastSelected.value = selected.value;
      selected.value = null;
      selectedStartIso.value = '';
    }
  } catch (err) {
    bookError.value = err.message || 'خطا در ثبت نوبت';
    if (isBarberOnLeaveError(err)) {
      selectedStartIso.value = '';
      if (selected.value?.barber?.id) {
        const updatedLeaves = await fetchBarberLeaves(selected.value.barber.id);
        const target = barbers.value.find((b) => b.id === selected.value.barber.id);
        if (target) target.leaves = updatedLeaves;
      }
      if (slotPickerRef.value && typeof slotPickerRef.value.refresh === 'function') {
        slotPickerRef.value.refresh();
      } else {
        slotRefreshKey.value += 1;
      }
    } else if (err.code === 'ACTIVE_HOLD_EXISTS' || err.status === 409) {
      activeHoldConflict.value = true;
    }
  } finally {
    busy.value = false;
  }
}

async function payMock(outcome) {
  if (!pendingAppt.value || isHoldExpired.value || holdExpiredFromServer.value) return;
  insufficientWallet.value = false;
  bookError.value = '';
  busy.value = true;
  try {
    const payload = {
      method: payMethod.value,
      outcome: payMethod.value === 'wallet' ? 'success' : outcome,
    };
    const result = await api.post(`/api/appointments/${pendingAppt.value.id}/pay`, payload);
    if (result?.walletBalance !== undefined) {
      updateWalletBalance(result.walletBalance);
    } else if (result?.balance !== undefined) {
      updateWalletBalance(result.balance);
    } else if (payMethod.value === 'wallet') {
      await refreshUser();
    }
    refreshUnreadCount();

    if (result?.appointment) {
      if (payload.outcome === 'success') {
        bookDone.value = result.appointment;
        pendingAppt.value = null;
        slotRefreshKey.value += 1;
      } else {
        bookError.value = 'پرداخت بیعانه ناموفق شبیه‌سازی شد؛ نوبت لغو و بازه زمانی آزاد شد.';
        pendingAppt.value = null;
        slotRefreshKey.value += 1;
      }
    }
  } catch (err) {
    if (err.code === 'INSUFFICIENT_WALLET_BALANCE') {
      insufficientWallet.value = true;
      bookError.value = err.message || 'موجودی کیف پول برای پرداخت بیعانه کافی نیست.';
    } else if (err.code === 'HOLD_EXPIRED') {
      holdExpiredFromServer.value = true;
      bookError.value = err.message || 'مهلت پرداخت رزرو موقت به پایان رسیده است.';
    } else {
      bookError.value = err.message || 'خطا در پرداخت بیعانه';
    }
  } finally {
    busy.value = false;
  }
}

async function releaseHold() {
  if (!pendingAppt.value) return;
  const holdId = pendingAppt.value.id;
  await run(async () => {
    try {
      await api.post(`/api/appointments/${holdId}/release`);
    } catch {
      await api.patch(`/api/appointments/${holdId}/cancel`);
    }
  }, 'رزرو موقت لغو و بازه زمانی آزاد شد');
  pendingAppt.value = null;
  pickNewSlotAfterExpiry();
}

function pickNewSlotAfterExpiry() {
  pendingAppt.value = null;
  holdExpiredFromServer.value = false;
  insufficientWallet.value = false;
  bookError.value = '';
  selectedStartIso.value = '';
  slotRefreshKey.value += 1;
  if (lastSelected.value) {
    selected.value = { ...lastSelected.value };
  }
}

function openReply(rev) {
  replyOpenId.value = rev.id;
  replyText.value = rev.reply?.text || '';
}

async function submitReply(rev) {
  const txt = replyText.value.trim();
  if (txt.length < 2) return;
  replyBusy.value = true;
  reviewsError.value = '';
  try {
    const res = await api.post(`/api/shops/${shopId}/reviews/${rev.id}/reply`, { text: txt });
    if (res?.review) {
      rev.reply = res.review.reply;
    } else {
      await loadReviews();
    }
    replyOpenId.value = null;
    replyText.value = '';
  } catch (err) {
    reviewsError.value = err.message;
  } finally {
    replyBusy.value = false;
  }
}

async function deleteReview(rev) {
  if (!window.confirm('این نظر حذف شود؟')) return;
  replyBusy.value = true;
  reviewsError.value = '';
  try {
    await api.delete(`/api/reviews/${rev.id}`);
    await loadReviews();
    const updatedShop = await api.get(`/api/shops/${shopId}`).catch(() => null);
    if (updatedShop?.shop) shop.value = updatedShop.shop;
  } catch (err) {
    reviewsError.value = err.message;
  } finally {
    replyBusy.value = false;
  }
}
</script>

<template>
  <div v-if="loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال بارگذاری اطلاعات آرایشگاه...</span>
  </div>

  <div v-else-if="error" class="alert error">{{ error }}</div>

  <template v-else>
    <RouterLink to="/" class="back-link">→ بازگشت به همه آرایشگاه‌ها</RouterLink>

    <div class="page-head with-actions">
      <div>
        <span class="page-kicker">{{ [shop.province, shop.city].filter(Boolean).join(' — ') || 'آرایشگاه' }}</span>
        <h1>{{ shop.name }}</h1>
        <div class="meta-strip">
          <span>{{ shop.address }}</span>
          <span v-if="shop.phone">تلفن: <span class="ltr">{{ faDigits(shop.phone) }}</span></span>
          <a href="#reviews">
            <StarRating :average="shop.ratingAverage" :count="shop.ratingCount" />
          </a>
        </div>
      </div>

      <button
        type="button"
        class="btn fav-header-btn"
        :class="{ active: shop.isFavorite }"
        :disabled="favBusy"
        :aria-pressed="Boolean(shop.isFavorite)"
        @click="toggleShopFavorite"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" :fill="shop.isFavorite ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
        <span>{{ shop.isFavorite ? 'در علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها' }}</span>
      </button>
    </div>

    <!-- Guest Visitor Price Hiding Banner -->
    <div v-if="!auth.user && anyPriceHidden" class="guest-price-banner">
      <div class="guest-price-banner-text">
        <span class="guest-lock-icon" aria-hidden="true">🔒</span>
        <span>برای مشاهده تعرفه خدمات و ثبت نوبت، وارد حساب کاربری خود شوید.</span>
      </div>
      <RouterLink
        :to="{ name: 'login', query: { redirect: route.fullPath } }"
        class="btn primary btn-sm"
      >
        ورود / ثبت‌نام
      </RouterLink>
    </div>

    <!-- Weekly Working Hours & Holidays Summary Card -->
    <section class="card working-hours-summary-card">
      <div class="card-title" style="margin-bottom: 14px">
        <span>ساعات کاری هفتگی آرایشگاه</span>
        <span class="muted" style="font-size: 0.82rem; font-weight: 400">برنامه حضور و پذیرش نوبت</span>
      </div>

      <div class="wh-summary-grid">
        <div
          v-for="day in workingHoursSummary"
          :key="day.key"
          class="wh-summary-chip"
          :class="{ closed: !day.isOpen }"
        >
          <span class="wh-day-name">{{ day.label }}</span>
          <span class="wh-day-time">{{ day.intervalsText }}</span>
        </div>
      </div>

      <div v-if="upcomingHolidays.length" class="wh-holidays-strip">
        <span class="wh-holidays-title">تعطیلات ثبت‌شده:</span>
        <span v-for="h in upcomingHolidays" :key="h.date" class="badge pendingPayment">
          {{ formatJalaliFull(h.date) }}<template v-if="h.reason"> ({{ h.reason }})</template>
        </span>
      </div>
    </section>

    <Msg :error="bookError" :notice="bookNotice" />

    <!-- Insufficient Wallet Quick Action -->
    <div v-if="insufficientWallet" class="active-hold-banner">
      <div>
        <strong>موجودی کیف پول کافی نیست</strong>
        <p class="muted" style="margin: 4px 0 0">
          موجودی فعلی شما {{ money(walletBalance) }} است و برای پرداخت بیعانه از کیف پول باید موجودی را افزایش دهید یا از درگاه بانکی استفاده کنید.
        </p>
      </div>
      <RouterLink to="/wallet" class="btn primary btn-sm">شارژ سریع کیف پول ←</RouterLink>
    </div>

    <!-- 409 ACTIVE_HOLD_EXISTS helper callout with direct link to /appointments -->
    <div v-if="activeHoldConflict" class="active-hold-banner">
      <div>
        <strong>رزرو موقت فعالی در انتظار پرداخت دارید</strong>
        <p class="muted" style="margin: 4px 0 0">
          شما یک نوبت در حالت «رزرو موقت» دارید. ابتدا پرداخت آن را تکمیل کنید یا آن را آزاد نمایید تا بتوانید نوبت جدیدی بگیرید.
        </p>
      </div>
      <RouterLink to="/appointments" class="btn primary btn-sm">
        مدیریت رزرو موقت در نوبت‌های من ←
      </RouterLink>
    </div>

    <!-- 10-Minute Hold Deposit Payment Card with Gateway / Wallet Choice -->
    <section v-if="pendingAppt" class="pay-box" style="margin-bottom: 24px">
      <div class="row between" style="margin-bottom: 12px">
        <span class="step-tag" style="margin-bottom: 0">پرداخت بیعانه نوبت (رزرو موقت ۱۰ دقیقه‌ای)</span>
        <span
          class="countdown-pill"
          :class="{ urgent: isHoldUrgent, expired: isHoldExpired || holdExpiredFromServer }"
        >
          <template v-if="isHoldExpired || holdExpiredFromServer">مهلت پرداخت منقضی شد (۰۰:۰۰)</template>
          <template v-else>مهلت تکمیل پرداخت: {{ holdCountdownText }}</template>
        </span>
      </div>

      <h2 style="font-size: 1.25rem; margin-bottom: 6px">پرداخت بیعانه برای قطعی شدن نوبت</h2>
      <p class="muted" style="margin: 0">
        نوبت «<strong>{{ pendingAppt.serviceTitle }}</strong>» نزد <strong>{{ pendingAppt.barberName }}</strong> برای
        <strong style="color: var(--ink)">{{ formatBookedJalaliTime(pendingAppt.start) }}</strong>
        به‌صورت موقت برای شما نگه داشته شده است.
      </p>

      <div class="pay-summary">
        <span>مبلغ کل خدمت: <strong>{{ money(pendingAppt.price) }}</strong></span>
        <span>مبلغ بیعانه: <strong style="color: var(--accent)">{{ money(pendingAppt.depositAmount) }}</strong></span>
        <span>وضعیت: <span class="badge held">رزرو موقت (در انتظار پرداخت)</span></span>
      </div>

      <!-- Payment Method Picker -->
      <div class="pay-method-grid">
        <label class="policy-option" :class="{ selected: payMethod === 'gateway' }">
          <input v-model="payMethod" type="radio" name="payMethod" value="gateway" />
          <div>
            <div class="policy-title">پرداخت با درگاه بانکی (پیش‌فرض)</div>
            <div class="muted">پرداخت مستقیم آنلاین از طریق درگاه بانکی آزمایشی</div>
          </div>
        </label>

        <label class="policy-option" :class="{ selected: payMethod === 'wallet' }">
          <input v-model="payMethod" type="radio" name="payMethod" value="wallet" />
          <div>
            <div class="policy-title">
              پرداخت از کیف پول
              <span
                class="badge"
                :class="walletBalance >= pendingAppt.depositAmount ? 'completed' : 'pendingPayment'"
                style="margin-inline-start: 6px"
              >
                موجودی: {{ money(walletBalance) }}
              </span>
            </div>
            <div v-if="walletBalance >= pendingAppt.depositAmount" class="muted">
              کسر آنی {{ money(pendingAppt.depositAmount) }} از موجودی کیف پول بدون نیاز به درگاه
            </div>
            <div v-else class="muted">
              موجودی کیف پول برای این بیعانه کافی نیست؛ می‌توانید
              <RouterLink to="/wallet" style="text-decoration: underline">کیف پول را شارژ</RouterLink>
              کنید یا از درگاه بانکی بپردازید.
            </div>
          </div>
        </label>
      </div>

      <div v-if="isHoldExpired || holdExpiredFromServer" class="hold-expired-warning" style="margin-top: 14px">
        <p style="margin: 0 0 12px; font-weight: 700">
          مهلت ۱۰ دقیقه‌ای پرداخت به پایان رسید و بازه زمانی آزاد شد.
        </p>
        <button type="button" class="btn primary btn-sm" @click="pickNewSlotAfterExpiry">
          انتخاب بازه زمانی جدید
        </button>
      </div>

      <div class="row" style="margin-top: 16px">
        <button
          v-if="payMethod === 'wallet'"
          type="button"
          class="ok-btn"
          :disabled="busy || isHoldExpired || holdExpiredFromServer"
          @click="payMock('success')"
        >
          پرداخت فوری از کیف پول و قطعی کردن نوبت
        </button>

        <template v-else>
          <button
            type="button"
            class="ok-btn"
            :disabled="busy || isHoldExpired || holdExpiredFromServer"
            @click="payMock('success')"
          >
            پرداخت موفق و قطعی کردن نوبت
          </button>
          <button
            type="button"
            class="danger"
            :disabled="busy || isHoldExpired || holdExpiredFromServer"
            @click="payMock('failure')"
          >
            شبیه‌سازی پرداخت ناموفق
          </button>
        </template>

        <button
          type="button"
          class="ghost"
          :disabled="busy"
          @click="releaseHold"
        >
          انصراف و آزادسازی نوبت
        </button>
      </div>
    </section>

    <div v-if="bookDone" class="alert notice">
      <span>
        نوبت شما برای <strong>{{ formatBookedJalaliTime(bookDone.start) }}</strong> با موفقیت قطعی شد
        <template v-if="bookDone.paymentMethod && bookDone.paymentMethod !== 'none'">
          (روش پرداخت: {{ PAYMENT_METHOD_LABELS[bookDone.paymentMethod] ?? bookDone.paymentMethod }})
        </template>
        <template v-if="bookDone.paymentRef"> — کد پیگیری: <strong class="ltr">{{ bookDone.paymentRef }}</strong></template>.
        <RouterLink to="/appointments" style="text-decoration: underline; margin-inline-start: 6px">مشاهده در نوبت‌های من</RouterLink>
      </span>
    </div>

    <div v-if="barbers.length === 0" class="empty-state">
      <p>هنوز آرایشگری برای این آرایشگاه ثبت نشده است.</p>
    </div>

    <section v-for="barber in barbers" :key="barber.id" class="barber-card">
      <div class="barber-head">
        <div class="barber-identity">
          <span class="avatar-circle">{{ initialOf(barber.displayName) }}</span>
          <div>
            <div class="row" style="gap: 10px">
              <div class="barber-name">{{ barber.displayName }}</div>
              <StarRating :average="barber.ratingAverage" :count="barber.ratingCount" compact />
            </div>
            <div class="muted" style="font-size: 0.8rem; margin-top: 2px">
              {{ barber.services.length > 0 ? `${faNum(barber.services.length)} خدمت فعال` : 'بدون خدمت فعال' }}
            </div>
          </div>
        </div>
        <span v-if="barber.isOwner" class="badge owner">مالک آرایشگاه</span>
      </div>

      <!-- Public Live Queue Status Bar (no login required) -->
      <div v-if="barber.queueStatus" class="public-queue-strip">
        <div class="public-queue-main">
          <span class="queue-pulse-dot" :class="{ busy: barber.queueStatus.waitingCount > 0 }" aria-hidden="true"></span>
          <span>{{ formatQueueWaitSummary(barber.queueStatus) }}</span>
          <span v-if="barber.queueStatus.estimatedFreeAt" class="muted">
            — زمان آزاد شدن تخمینی: <strong>{{ tehranTimeHHMM(barber.queueStatus.estimatedFreeAt, true) }}</strong>
          </span>
        </div>
        <span v-if="barber.queueStatus.overtimeWarning" class="badge pendingPayment">
          ⚠ هشدار شلوغی پایان روز ({{ faNum(barber.queueStatus.overtimeMinutes || 0) }} دقیقه اضافه بر ساعت کاری)
        </span>
      </div>

      <p v-if="barber.services.length === 0" class="muted" style="margin: 12px 0 0">خدمتی برای این آرایشگر تعریف نشده است.</p>

      <div v-else>
        <div
          v-for="service in barber.services"
          :key="service.serviceId"
          class="service-row"
          :class="{ selected: isSelected(barber, service) }"
        >
          <div>
            <div class="service-title">{{ service.title }}</div>
            <div class="service-sub">
              <RouterLink
                v-if="isPriceHidden(service)"
                :to="{ name: 'login', query: { redirect: route.fullPath } }"
                class="price-locked"
              >
                🔒 برای مشاهده قیمت وارد شوید
              </RouterLink>
              <span v-else class="service-price">{{ money(service.price) }}</span>
              <span>•</span>
              <span>{{ faNum(service.durationMinutes) }} دقیقه</span>
            </div>
          </div>
          <button
            class="btn-sm"
            :class="isSelected(barber, service) ? 'accent' : ''"
            @click="choose(barber, service)"
          >
            {{ isSelected(barber, service) ? 'در حال انتخاب زمان' : auth.user ? 'گرفتن نوبت' : 'ورود و گرفتن نوبت' }}
          </button>
        </div>
      </div>

      <form v-if="selected && selected.barber.id === barber.id" class="booking-drawer" @submit.prevent="book">
        <div class="booking-drawer-head">
          <span class="booking-drawer-title">رزرو «{{ selected.service.title }}» نزد {{ barber.displayName }}</span>
          <span class="muted">
            <template v-if="!isPriceHidden(selected.service)">{{ money(selected.service.price) }} — </template>
            {{ faNum(selected.service.durationMinutes) }} دقیقه
          </span>
        </div>

        <SlotPicker
          :ref="setSlotPickerRef"
          :key="slotRefreshKey"
          v-model="selectedStartIso"
          :shop-id="shopId"
          :barber-id="selected.barber.id"
          :service-id="selected.service.serviceId"
          :duration-minutes="selected.service.durationMinutes"
          :holidays="shop.holidays || []"
          :leave-dates="fullDayLeavesToDisabledDates(barber.leaves)"
          :working-hours="shop.workingHours || []"
        />

        <div v-if="bookError" class="alert error" style="margin-top: 14px; margin-bottom: 0">
          {{ bookError }}
        </div>

        <div class="row" style="margin-top: 18px">
          <button class="accent" :disabled="busy || !selectedStartIso">ادامه و ثبت نوبت</button>
          <button type="button" class="ghost" @click="selected = null">انصراف</button>
        </div>
      </form>
    </section>

    <!-- Public Customer Reviews & Ratings Section -->
    <section id="reviews" class="card" style="margin-top: 28px">
      <div class="card-title">
        <div class="row" style="gap: 12px">
          <span>نظرات مشتریان</span>
          <StarRating :average="reviewsAvg" :count="reviewsCount" />
        </div>

        <select v-if="barbers.length > 1" v-model="reviewsBarberId" style="width: auto; min-width: 180px" aria-label="فیلتر نظرات بر اساس آرایشگر">
          <option value="">همه آرایشگران</option>
          <option v-for="b in barbers" :key="b.id" :value="b.id">{{ b.displayName }}</option>
        </select>
      </div>

      <div v-if="reviewsError" class="alert error">{{ reviewsError }}</div>

      <div v-if="reviewsLoading" class="loading-state" style="padding: 28px">
        <span class="spinner" aria-hidden="true"></span>
        <span>در حال بارگذاری نظرات مشتریان...</span>
      </div>

      <div v-else-if="reviews.length === 0" class="empty-state">
        <p style="margin: 0">هنوز نظری برای این آرایشگاه ثبت نشده است.</p>
      </div>

      <div v-else class="reviews-list">
        <article v-for="rev in reviews" :key="rev.id" class="review-item">
          <div class="review-head">
            <div>
              <strong>{{ rev.customerName || 'مشتری' }}</strong>
              <span class="muted" style="font-size: 0.82rem; margin-inline-start: 8px">
                آرایشگر: {{ rev.barberName }}
                <template v-if="rev.serviceTitle"> • {{ rev.serviceTitle }}</template>
              </span>
            </div>
            <div class="row" style="gap: 10px">
              <span class="rating-stars" aria-label="امتیاز">
                <span v-for="i in 5" :key="i" class="rating-star" :class="{ filled: i <= rev.rating }">★</span>
              </span>
              <span class="muted" style="font-size: 0.78rem">{{ formatReviewDate(rev.createdAt) }}</span>
            </div>
          </div>

          <p v-if="rev.comment" class="review-comment">{{ rev.comment }}</p>
          <p v-else class="muted" style="margin: 6px 0 0; font-size: 0.84rem">بدون متن توضیحی</p>

          <!-- Shop Reply Box -->
          <div v-if="rev.reply?.text" class="review-reply-box">
            <div class="row between" style="font-size: 0.8rem; margin-bottom: 4px">
              <strong style="color: var(--accent)">پاسخ آرایشگاه ({{ rev.reply.repliedByName || rev.reply.repliedBy || 'مدیریت' }})</strong>
              <span v-if="rev.reply.repliedAt" class="muted">{{ formatReviewDate(rev.reply.repliedAt) }}</span>
            </div>
            <p style="margin: 0; font-size: 0.88rem">{{ rev.reply.text }}</p>
          </div>

          <!-- Reply Form (Owner/Admin) -->
          <form v-if="replyOpenId === rev.id && canReplyReviews" class="inline-editor" @submit.prevent="submitReply(rev)">
            <div class="field" style="margin-bottom: 10px">
              <label>متن پاسخ آرایشگاه (۲ تا ۴۰۰ کاراکتر)</label>
              <textarea v-model="replyText" rows="2" maxlength="400" minlength="2" required></textarea>
            </div>
            <div class="row">
              <button type="submit" class="primary btn-sm" :disabled="replyBusy || replyText.trim().length < 2">ثبت پاسخ</button>
              <button type="button" class="ghost btn-sm" @click="replyOpenId = null">انصراف</button>
            </div>
          </form>

          <div v-if="canReplyReviews || canDeleteReview(rev)" class="row" style="margin-top: 10px; justify-content: flex-end">
            <button
              v-if="canReplyReviews"
              type="button"
              class="btn-sm"
              :disabled="replyBusy"
              @click="replyOpenId === rev.id ? (replyOpenId = null) : openReply(rev)"
            >
              {{ rev.reply?.text ? 'ویرایش پاسخ' : 'پاسخ به نظر' }}
            </button>
            <button
              v-if="canDeleteReview(rev)"
              type="button"
              class="danger btn-sm"
              :disabled="replyBusy"
              @click="deleteReview(rev)"
            >
              حذف نظر
            </button>
          </div>
        </article>

        <Pager :page="reviewsPage" :total="reviewsTotal" :limit="REVIEWS_LIMIT" @change="(p) => (reviewsPage = p)" />
      </div>
    </section>
  </template>
</template>
