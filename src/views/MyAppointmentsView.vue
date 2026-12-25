<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../api.js';
import { auth, refreshUser, updateWalletBalance } from '../store/auth.js';
import { refreshUnreadCount } from '../store/notifications.js';
import { useAction } from '../composables/useAction.js';
import { useCountdown } from '../composables/useCountdown.js';
import {
  money,
  faNum,
  dateLong,
  timeOnly,
  delayMinutesOf,
  cancellationSourceLabel,
  cancellationRefundLabel,
  STATUS_TEXT,
  PAYMENT_TEXT,
  PAYMENT_METHOD_LABELS,
  REFUND_DEST_LABELS,
} from '../utils/format.js';
import { tehranTimeHHMM, snapToFiveMinutes } from '../utils/jalali.js';
import { isBarberOnLeaveError } from '../utils/phase6.js';
import Msg from '../components/Msg.vue';
import SlotPicker from '../components/SlotPicker.vue';
import ReviewModal from '../components/ReviewModal.vue';

const route = useRoute();
const items = ref([]);
const loading = ref(true);
const refreshing = ref(false);
const { error, notice, busy, run } = useAction();
const { formattedFor, isExpiredFor, isUrgentFor } = useCountdown();

// Per-hold selected payment method map { [apptId]: 'gateway' | 'wallet' }
const holdPayMethods = ref({});
const insufficientWalletHoldId = ref(null);

// Reschedule drawer state
const editingId = ref(null);
const editStart = ref('');
const reschedulePickerRef = ref(null);

function setReschedulePickerRef(el) {
  if (el) reschedulePickerRef.value = el;
}

// 2-Hour Cancellation Preview Drawer state
const cancellingId = ref(null);
const cancelPreviewLoading = ref(false);
const cancelPreview = ref(null);
const cancelReason = ref('');

// Review Modal state
const reviewModalOpen = ref(false);
const reviewTargetAppt = ref(null);

// Focused appointment from notification deep link
const focusedId = computed(() => (route.query.focus ? String(route.query.focus) : ''));
const walletBalance = computed(() => Number(auth.user?.walletBalance ?? 0));

let pollTimer = null;

function payMethodFor(a) {
  if (!holdPayMethods.value[a.id]) {
    holdPayMethods.value[a.id] =
      walletBalance.value >= Number(a.depositAmount || 0) ? 'wallet' : 'gateway';
  }
  return holdPayMethods.value[a.id];
}

function setPayMethodFor(a, method) {
  holdPayMethods.value[a.id] = method;
  insufficientWalletHoldId.value = null;
}

const load = async () => {
  items.value = (await api.get('/api/appointments')).items || [];
};

async function manualRefresh() {
  refreshing.value = true;
  try {
    await Promise.all([load(), refreshUser()]);
  } catch (err) {
    error.value = err.message;
  } finally {
    refreshing.value = false;
  }
}

onMounted(async () => {
  await run(load);
  loading.value = false;

  if (focusedId.value && typeof document !== 'undefined') {
    await nextTick();
    const el = document.getElementById(`appt-${focusedId.value}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  pollTimer = setInterval(() => {
    if (!editingId.value && !cancellingId.value && !reviewModalOpen.value && !busy.value) {
      load().catch(() => {});
    }
  }, 30000);
});

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
});

const HELD_STATUSES = new Set(['held', 'pendingPayment']);
const UPCOMING_STATUSES = new Set(['confirmed', 'booked', 'arrived', 'inProgress']);

const pendingPay = computed(() =>
  items.value.filter((a) => HELD_STATUSES.has(a.status)),
);

const upcoming = computed(() =>
  items.value.filter((a) => UPCOMING_STATUSES.has(a.status)),
);

const history = computed(() =>
  items.value.filter(
    (a) => !HELD_STATUSES.has(a.status) && !UPCOMING_STATUSES.has(a.status),
  ),
);

const pendingShopCancelRequestsCount = computed(
  () => upcoming.value.filter((a) => a.cancelRequest?.status === 'pending').length,
);

function isHoldClientExpired(a) {
  if (!a.heldUntil) return false;
  return isExpiredFor(a.heldUntil);
}

function canRescheduleOrCancel(a) {
  return a.status === 'confirmed' || a.status === 'booked';
}

function estimatedTimeText(a) {
  const estIso = a.estimatedStart || a.start;
  return tehranTimeHHMM(estIso, true) || timeOnly(estIso);
}

async function pay(a, outcome = 'success') {
  if (isHoldClientExpired(a) || busy.value) return;
  const method = payMethodFor(a);
  insufficientWalletHoldId.value = null;
  error.value = '';
  notice.value = '';
  busy.value = true;

  try {
    const payload = {
      method,
      outcome: method === 'wallet' ? 'success' : outcome,
    };
    const res = await api.post(`/api/appointments/${a.id}/pay`, payload);
    if (res?.walletBalance !== undefined) {
      updateWalletBalance(res.walletBalance);
    } else if (res?.balance !== undefined) {
      updateWalletBalance(res.balance);
    } else {
      await refreshUser();
    }
    refreshUnreadCount();

    notice.value =
      payload.outcome === 'success'
        ? method === 'wallet'
          ? 'بیعانه از کیف پول پرداخت شد و نوبت قطعی گردید'
          : 'بیعانه پرداخت شد و نوبت قطعی گردید'
        : 'پرداخت ناموفق ثبت و نوبت لغو شد';

    await load();
  } catch (err) {
    if (err.code === 'INSUFFICIENT_WALLET_BALANCE') {
      insufficientWalletHoldId.value = a.id;
      error.value = err.message || 'موجودی کیف پول برای پرداخت بیعانه کافی نیست.';
    } else if (err.code === 'HOLD_EXPIRED') {
      error.value = err.message || 'مهلت پرداخت این رزرو موقت به پایان رسیده است.';
      await load().catch(() => {});
    } else {
      error.value = err.message || 'خطا در پرداخت بیعانه';
    }
  } finally {
    busy.value = false;
  }
}

async function releaseHold(a) {
  const ok = await run(async () => {
    try {
      await api.post(`/api/appointments/${a.id}/release`);
    } catch {
      await api.patch(`/api/appointments/${a.id}/cancel`);
    }
  }, 'رزرو موقت لغو و بازه زمانی آزاد شد');
  if (ok) {
    const savedNotice = notice.value;
    await run(load);
    notice.value = savedNotice;
  }
}

function startEdit(a) {
  cancellingId.value = null;
  cancelPreview.value = null;
  editingId.value = a.id;
  editStart.value = a.start || '';
}

async function saveEdit(a) {
  if (!editStart.value) return;
  const snapped = snapToFiveMinutes(editStart.value);
  if (!snapped) return;
  error.value = '';
  notice.value = '';
  busy.value = true;
  try {
    await api.patch(`/api/appointments/${a.id}`, { start: snapped.toISOString() });
    editingId.value = null;
    await load();
    notice.value = 'زمان نوبت با موفقیت ویرایش شد';
  } catch (err) {
    error.value = err.message || 'خطا در تغییر زمان نوبت';
    if (isBarberOnLeaveError(err)) {
      editStart.value = '';
      if (reschedulePickerRef.value && typeof reschedulePickerRef.value.refresh === 'function') {
        reschedulePickerRef.value.refresh();
      }
    }
  } finally {
    busy.value = false;
  }
}

// 2-Hour Rule Cancellation Preview Drawer
async function openCancelPreview(a) {
  editingId.value = null;
  cancellingId.value = a.id;
  cancelReason.value = '';
  cancelPreview.value = null;
  cancelPreviewLoading.value = true;
  error.value = '';

  try {
    const data = await api.get(`/api/appointments/${a.id}/cancel-preview`);
    cancelPreview.value = data.preview || data;
  } catch (err) {
    const msUntilStart = new Date(a.start).getTime() - Date.now();
    const freeCancelHours = 2;
    const hasPaidDeposit = a.paymentStatus === 'paid' && Number(a.depositAmount || 0) > 0;
    const willRefundDeposit = hasPaidDeposit && msUntilStart >= freeCancelHours * 3600000;
    cancelPreview.value = {
      freeCancelHours,
      hasPaidDeposit,
      willRefundDeposit,
      refundAmount: willRefundDeposit ? Number(a.depositAmount || 0) : 0,
    };
    if (err.status && err.status !== 404) {
      error.value = err.message;
    }
  } finally {
    cancelPreviewLoading.value = false;
  }
}

function closeCancelDrawer() {
  cancellingId.value = null;
  cancelPreview.value = null;
  cancelReason.value = '';
}

async function confirmCancel(a) {
  const payload = cancelReason.value.trim() ? { reason: cancelReason.value.trim() } : {};
  const willRefundToWallet = Boolean(cancelPreview.value?.willRefundDeposit);
  const res = await run(
    () => api.patch(`/api/appointments/${a.id}/cancel`, payload),
    willRefundToWallet
      ? 'نوبت لغو شد و مبلغ بیعانه به کیف پول شما بازگشت داده شد'
      : 'نوبت با موفقیت لغو شد',
  );
  if (res) {
    closeCancelDrawer();
    const savedNotice = notice.value;
    await Promise.all([run(load), refreshUser()]);
    refreshUnreadCount();
    notice.value = savedNotice;
  }
}

// Mutual Shop Cancel Request Response (accept / reject)
async function respondCancelRequest(a, decision) {
  const hasPaidDeposit = a.paymentStatus === 'paid' && Number(a.depositAmount || 0) > 0;
  const successMsg =
    decision === 'accept'
      ? hasPaidDeposit
        ? 'با لغو نوبت موافقت شد و کل بیعانه به کیف پول شما بازگشت داده شد'
        : 'با لغو نوبت موافقت شد'
      : 'درخواست لغو رد شد و نوبت شما همچنان پابرجاست';

  const ok = await run(
    () => api.post(`/api/appointments/${a.id}/cancel-request/respond`, { decision }),
    successMsg,
  );
  if (ok) {
    const savedNotice = notice.value;
    await Promise.all([run(load), refreshUser()]);
    refreshUnreadCount();
    notice.value = savedNotice;
  }
}

// Customer Review Modal
function openReviewModal(a) {
  reviewTargetAppt.value = a;
  reviewModalOpen.value = true;
}

function onReviewSubmitted({ appointment }) {
  reviewModalOpen.value = false;
  if (appointment) {
    appointment.hasReview = true;
  }
  notice.value = 'امتیاز و نظر شما با موفقیت ثبت شد';
}
</script>

<template>
  <div class="page-head with-actions">
    <div>
      <span class="page-kicker">دفترچه نوبت‌ها، وضعیت زنده صف و تاریخچه</span>
      <h1>نوبت‌های من</h1>
    </div>
    <div class="row">
      <RouterLink to="/wallet" class="btn btn-sm">
        کیف پول: <strong>{{ money(walletBalance) }}</strong>
      </RouterLink>
      <button
        type="button"
        class="btn-sm"
        :disabled="loading || refreshing"
        @click="manualRefresh"
      >
        {{ refreshing ? 'در حال به‌روزرسانی...' : '↻ به‌روزرسانی' }}
      </button>
      <RouterLink to="/" class="btn primary btn-sm">رزرو نوبت جدید</RouterLink>
    </div>
  </div>

  <div v-if="loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال بارگذاری نوبت‌ها...</span>
  </div>

  <template v-else>
    <Msg :error="error" :notice="notice" />

    <!-- Insufficient Wallet Balance Quick Topup Callout -->
    <div v-if="insufficientWalletHoldId" class="active-hold-banner">
      <div>
        <strong>موجودی کیف پول کافی نیست</strong>
        <p class="muted" style="margin: 4px 0 0">
          موجودی فعلی کیف پول شما {{ money(walletBalance) }} است. می‌توانید کیف پول را شارژ کنید یا روش «درگاه بانکی» را انتخاب نمایید.
        </p>
      </div>
      <RouterLink to="/wallet" class="btn primary btn-sm">شارژ سریع کیف پول ←</RouterLink>
    </div>

    <!-- High-Priority Summary Notice for Pending Shop Cancel Requests -->
    <div v-if="pendingShopCancelRequestsCount > 0" class="pending-requests-alert">
      <span class="overtime-icon" aria-hidden="true">⚠</span>
      <div>
        <strong>
          {{ faNum(pendingShopCancelRequestsCount) }} درخواست لغو از سمت آرایشگاه در انتظار پاسخ شماست
        </strong>
        <p class="muted" style="margin: 2px 0 0">
          لطفاً در کارت نوبت مربوطه تصمیم خود (موافقت با لغو و بازگشت کامل بیعانه به کیف پول یا حفظ نوبت) را ثبت کنید.
        </p>
      </div>
    </div>

    <div v-if="items.length === 0" class="empty-state">
      <p>هنوز نوبتی ثبت نکرده‌اید.</p>
      <RouterLink to="/" class="btn primary btn-sm">مشاهده فهرست آرایشگاه‌ها</RouterLink>
    </div>

    <!-- 1. در انتظار پرداخت بیعانه (held / pendingPayment) -->
    <template v-if="pendingPay.length">
      <h3>در انتظار پرداخت بیعانه</h3>
      <article v-for="a in pendingPay" :id="`appt-${a.id}`" :key="a.id" class="ticket pending-ticket">
        <div class="ticket-top">
          <div>
            <div class="ticket-title">{{ a.serviceTitle }}</div>
            <div class="ticket-date">زمان رزرو: {{ dateLong(a.start) }}</div>
          </div>

          <div class="row" style="gap: 8px">
            <span
              v-if="a.heldUntil"
              class="countdown-pill"
              :class="{
                urgent: isUrgentFor(a.heldUntil),
                expired: isHoldClientExpired(a),
              }"
            >
              <template v-if="isHoldClientExpired(a)">مهلت تمام شد (۰۰:۰۰)</template>
              <template v-else>مهلت پرداخت: {{ formattedFor(a.heldUntil) }}</template>
            </span>

            <span v-if="isHoldClientExpired(a)" class="badge expired">
              {{ STATUS_TEXT.expired }}
            </span>
            <span v-else class="badge" :class="a.status">
              {{ STATUS_TEXT[a.status] ?? a.status }}
            </span>
          </div>
        </div>

        <div class="muted">
          <RouterLink :to="`/shops/${a.shopId}`" style="font-weight: 600">{{ a.shopName }}</RouterLink>
          <span> — آرایشگر: {{ a.barberName }} — مبلغ کل: {{ money(a.price) }} — بیعانه: <strong>{{ money(a.depositAmount) }}</strong></span>
        </div>

        <!-- Deposit Payment Method Selection -->
        <div class="pay-method-grid" style="margin-top: 14px">
          <label class="policy-option" :class="{ selected: payMethodFor(a) === 'gateway' }">
            <input
              type="radio"
              :name="`payMethod-${a.id}`"
              value="gateway"
              :checked="payMethodFor(a) === 'gateway'"
              @change="setPayMethodFor(a, 'gateway')"
            />
            <div>
              <div class="policy-title">درگاه بانکی (پیش‌فرض)</div>
              <div class="muted">پرداخت مستقیم از درگاه بانکی آزمایشی</div>
            </div>
          </label>

          <label class="policy-option" :class="{ selected: payMethodFor(a) === 'wallet' }">
            <input
              type="radio"
              :name="`payMethod-${a.id}`"
              value="wallet"
              :checked="payMethodFor(a) === 'wallet'"
              @change="setPayMethodFor(a, 'wallet')"
            />
            <div>
              <div class="policy-title">
                پرداخت از کیف پول
                <span
                  class="badge"
                  :class="walletBalance >= Number(a.depositAmount || 0) ? 'completed' : 'pendingPayment'"
                  style="margin-inline-start: 6px"
                >
                  موجودی: {{ money(walletBalance) }}
                </span>
              </div>
              <div class="muted">
                <template v-if="walletBalance >= Number(a.depositAmount || 0)">
                  کسر مستقیم از موجودی کیف پول شما
                </template>
                <template v-else>
                  موجودی کم است — <RouterLink to="/wallet" style="text-decoration: underline">شارژ کیف پول</RouterLink>
                </template>
              </div>
            </div>
          </label>
        </div>

        <div class="ticket-foot">
          <div class="row">
            <button
              v-if="payMethodFor(a) === 'wallet'"
              class="ok-btn btn-sm"
              :disabled="busy || isHoldClientExpired(a)"
              @click="pay(a, 'success')"
            >
              پرداخت از کیف پول
            </button>
            <template v-else>
              <button
                class="ok-btn btn-sm"
                :disabled="busy || isHoldClientExpired(a)"
                @click="pay(a, 'success')"
              >
                پرداخت موفق (آزمایشی)
              </button>
              <button
                class="btn-sm"
                :disabled="busy || isHoldClientExpired(a)"
                @click="pay(a, 'failure')"
              >
                شبیه‌سازی شکست
              </button>
            </template>
          </div>
          <button class="danger btn-sm" :disabled="busy" @click="releaseHold(a)">
            انصراف و آزادسازی
          </button>
        </div>
      </article>
    </template>

    <!-- 2. نوبت‌های پیش رو (confirmed, booked, arrived, inProgress) -->
    <template v-if="upcoming.length">
      <h3>نوبت‌های پیش رو</h3>
      <article
        v-for="a in upcoming"
        :id="`appt-${a.id}`"
        :key="a.id"
        class="ticket"
        :class="{
          'in-progress-ticket': a.status === 'inProgress',
          'has-cancel-request': a.cancelRequest?.status === 'pending',
          'focused-ticket': focusedId === String(a.id),
        }"
      >
        <div class="ticket-top">
          <div>
            <div class="row" style="gap: 8px; margin-bottom: 4px">
              <span v-if="a.queueNumber" class="badge queue-num">نوبت {{ faNum(a.queueNumber) }}</span>
              <div class="ticket-title">{{ a.serviceTitle }}</div>
            </div>
            <div class="ticket-date">زمان رزرو: {{ dateLong(a.start) }}</div>

            <!-- Live Delay Callout Pill -->
            <div v-if="delayMinutesOf(a) > 0 && a.estimatedStart" class="delay-tag" style="margin-top: 8px">
              <span>⏱ زمان پیش‌بینی‌شده جدید: ساعت {{ estimatedTimeText(a) }} ({{ faNum(delayMinutesOf(a)) }} دقیقه تاخیر)</span>
            </div>
          </div>

          <div class="row" style="gap: 6px">
            <span v-if="a.noShowHold" class="badge no-show-hold">
              در انتظار حضور شما (ثبت توسط آرایشگر)
            </span>
            <span v-if="a.paymentStatus" class="badge" :class="a.paymentStatus">
              {{ PAYMENT_TEXT[a.paymentStatus] ?? a.paymentStatus }}
            </span>
            <span class="badge" :class="a.status">
              {{ STATUS_TEXT[a.status] ?? a.status }}
            </span>
          </div>
        </div>

        <div class="muted">
          <RouterLink :to="`/shops/${a.shopId}`" style="font-weight: 600">{{ a.shopName }}</RouterLink>
          <span> — آرایشگر: {{ a.barberName }}</span>
          <span v-if="a.paymentMethod && a.paymentMethod !== 'none'">
            — روش پرداخت: <strong>{{ PAYMENT_METHOD_LABELS[a.paymentMethod] ?? a.paymentMethod }}</strong>
          </span>
          <span v-if="a.paymentRef"> — کد پیگیری: <span class="ltr">{{ a.paymentRef }}</span></span>
        </div>

        <!-- Pending Shop Cancel Request Box (High Priority) -->
        <div v-if="a.cancelRequest?.status === 'pending'" class="cancel-request-box">
          <div class="cancel-request-head">
            <strong>درخواست لغو از سمت آرایشگاه</strong>
            <span class="badge pendingPayment">در انتظار تصمیم شما</span>
          </div>
          <p class="cancel-request-reason">
            دلیل: «{{ a.cancelRequest.reason }}»
          </p>
          <p class="muted" style="margin: 0 0 14px; font-size: 0.84rem">
            در صورت موافقت، نوبت لغو شده و کل بیعانه شما بدون کسر جریمه به کیف پول بازگشت داده می‌شود. تا زمانی که موافقت نکنید، نوبت شما پابرجاست.
          </p>
          <div class="row">
            <button
              type="button"
              class="ok-btn btn-sm"
              :disabled="busy"
              @click="respondCancelRequest(a, 'accept')"
            >
              موافقت با لغو و بازگشت کامل بیعانه
            </button>
            <button
              type="button"
              class="btn-sm"
              :disabled="busy"
              @click="respondCancelRequest(a, 'reject')"
            >
              رد درخواست (حفظ نوبت)
            </button>
          </div>
        </div>

        <!-- Inline Reschedule Drawer -->
        <form v-if="editingId === a.id && canRescheduleOrCancel(a)" class="inline-editor" @submit.prevent="saveEdit(a)">
          <SlotPicker
            :ref="setReschedulePickerRef"
            v-model="editStart"
            :shop-id="a.shopId"
            :barber-id="a.barberId"
            :service-id="a.serviceId"
            :exclude-appointment-id="a.id"
          />
          <div class="row" style="margin-top: 16px">
            <button class="primary btn-sm" :disabled="busy || !editStart">ذخیره زمان جدید</button>
            <button type="button" class="ghost btn-sm" @click="editingId = null">انصراف</button>
          </div>
        </form>

        <!-- 2-Hour Rule Cancellation Preview Drawer -->
        <form
          v-if="cancellingId === a.id && canRescheduleOrCancel(a)"
          class="inline-editor"
          @submit.prevent="confirmCancel(a)"
        >
          <div v-if="cancelPreviewLoading" class="loading-state" style="padding: 16px">
            <span class="spinner" aria-hidden="true"></span>
            <span>در حال بررسی قوانین بازگشت بیعانه...</span>
          </div>

          <template v-else-if="cancelPreview">
            <div v-if="cancelPreview.willRefundDeposit === true" class="cancel-preview-box refund">
              <strong>بازگشت کامل بیعانه به کیف پول</strong>
              <p style="margin: 4px 0 0">
                بیش از {{ faNum(cancelPreview.freeCancelHours ?? 2) }} ساعت تا نوبت باقی مانده است؛ بیعانه شما ({{ money(cancelPreview.refundAmount ?? a.depositAmount) }}) به‌طور کامل به کیف پول شما بازگشت داده می‌شود.
              </p>
            </div>

            <div
              v-else-if="cancelPreview.hasPaidDeposit && !cancelPreview.willRefundDeposit"
              class="cancel-preview-box forfeit"
            >
              <strong>هشدار کسر بیعانه (قانون {{ faNum(cancelPreview.freeCancelHours ?? 2) }} ساعته)</strong>
              <p style="margin: 4px 0 0">
                کمتر از {{ faNum(cancelPreview.freeCancelHours ?? 2) }} ساعت تا شروع نوبت باقی مانده است؛ در صورت لغو، مبلغ بیعانه ({{ money(a.depositAmount) }}) بازگشت داده نمی‌شود.
              </p>
            </div>

            <div v-else class="cancel-preview-box neutral">
              <p style="margin: 0">
                برای این نوبت بیعانه‌ای پرداخت نشده است. با تایید، نوبت لغو شده و زمان آن برای دیگران آزاد می‌شود.
              </p>
            </div>

            <div class="field" style="margin: 12px 0">
              <label>دلیل لغو نوبت (اختیاری)</label>
              <input
                v-model="cancelReason"
                placeholder="مثلاً تغییر برنامه شخصی..."
                maxlength="200"
              />
            </div>

            <div class="row">
              <button type="submit" class="danger btn-sm" :disabled="busy">
                تایید لغو نوبت
              </button>
              <button type="button" class="ghost btn-sm" :disabled="busy" @click="closeCancelDrawer">
                انصراف
              </button>
            </div>
          </template>
        </form>

        <div class="ticket-foot">
          <div>
            <strong style="font-size: 0.94rem">{{ money(a.price) }}</strong>
            <span v-if="a.depositAmount > 0 && a.paymentStatus === 'paid'" class="muted" style="margin-inline-start: 8px">
              (بیعانه پرداخت‌شده: {{ money(a.depositAmount) }})
            </span>
          </div>

          <div v-if="canRescheduleOrCancel(a)" class="row">
            <button class="btn-sm" :disabled="busy" @click="startEdit(a)">تغییر زمان</button>
            <button
              class="danger btn-sm"
              :disabled="busy"
              @click="cancellingId === a.id ? closeCancelDrawer() : openCancelPreview(a)"
            >
              {{ cancellingId === a.id ? 'بستن پنجره لغو' : 'لغو نوبت' }}
            </button>
          </div>
        </div>
      </article>
    </template>

    <!-- 3. تاریخچه نوبت‌ها (completed, noShow, expired, cancelled) -->
    <template v-if="history.length">
      <h3>تاریخچه نوبت‌ها</h3>
      <article
        v-for="a in history"
        :id="`appt-${a.id}`"
        :key="a.id"
        class="ticket muted-ticket"
        :class="{ 'focused-ticket': focusedId === String(a.id) }"
      >
        <div class="ticket-top">
          <div>
            <div class="ticket-title">{{ a.serviceTitle }}</div>
            <div class="muted">{{ dateLong(a.start) }}</div>
          </div>
          <div class="row" style="gap: 6px">
            <span v-if="a.paymentStatus" class="badge" :class="a.paymentStatus">
              {{ PAYMENT_TEXT[a.paymentStatus] ?? a.paymentStatus }}
            </span>
            <span class="badge" :class="a.status">
              {{ STATUS_TEXT[a.status] ?? a.status }}
            </span>
          </div>
        </div>

        <div class="muted">
          <RouterLink :to="`/shops/${a.shopId}`" style="font-weight: 500">{{ a.shopName }}</RouterLink>
          <span> — آرایشگر: {{ a.barberName }}</span>
          <span v-if="a.paymentMethod && a.paymentMethod !== 'none'">
            — روش پرداخت: {{ PAYMENT_METHOD_LABELS[a.paymentMethod] ?? a.paymentMethod }}
          </span>
          <span v-if="a.paymentRef"> — کد پیگیری: <span class="ltr">{{ a.paymentRef }}</span></span>
        </div>

        <!-- Billing Breakdown + Review Action for Completed Visits -->
        <template v-if="a.status === 'completed'">
          <div class="completed-billing-strip">
            <span>
              مبلغ نهایی:
              <strong>{{ money(a.finalPrice ?? a.price) }}</strong>
              <template v-if="a.finalPrice != null && a.finalPrice !== a.price">
                <span class="muted"> (تعرفه پایه: {{ money(a.price) }})</span>
              </template>
            </span>
            <span v-if="a.depositAmount > 0 && a.paymentStatus === 'paid'">
              بیعانه آنلاین: <strong>{{ money(a.depositAmount) }}</strong>
            </span>
            <span v-if="a.paidInPerson != null">
              پرداخت حضوری: <strong>{{ money(a.paidInPerson) }}</strong>
            </span>
          </div>

          <div class="row between" style="margin-top: 12px">
            <RouterLink :to="`/shops/${a.shopId}#reviews`" class="muted" style="font-size: 0.84rem; text-decoration: underline">
              مشاهده نظرات این آرایشگاه
            </RouterLink>
            <button
              v-if="a.hasReview === false"
              type="button"
              class="primary btn-sm"
              @click="openReviewModal(a)"
            >
              ★ ثبت امتیاز و نظر
            </button>
            <span v-else-if="a.hasReview === true" class="badge completed">
              ★ نظر شما ثبت شده است
            </span>
          </div>
        </template>

        <!-- Cancellation Details + Refund Destination in History -->
        <div v-else-if="a.status === 'cancelled' && a.cancellation" class="cancellation-meta-strip">
          <span>
            وضعیت لغو:
            <strong>{{ cancellationSourceLabel(a.cancellation, { forCustomer: true }) }}</strong>
          </span>
          <span v-if="a.cancellation.reason">
            دلیل: «{{ a.cancellation.reason }}»
          </span>
          <span
            v-if="cancellationRefundLabel(a.cancellation, a)"
            class="badge"
            :class="a.cancellation.depositRefunded || a.paymentStatus === 'refunded' ? 'completed' : 'cancelled'"
          >
            {{ cancellationRefundLabel(a.cancellation, a) }}
          </span>
          <span v-if="a.cancellation.refundAmount > 0">
            مبلغ مستردشده: <strong>{{ money(a.cancellation.refundAmount) }}</strong>
          </span>
          <span v-if="a.cancellation.refundDestination && a.cancellation.refundDestination !== 'none'">
            مقصد بازگشت: <strong>{{ REFUND_DEST_LABELS[a.cancellation.refundDestination] ?? a.cancellation.refundDestination }}</strong>
          </span>
        </div>

        <div v-else class="muted" style="margin-top: 8px">
          مبلغ خدمت: {{ money(a.price) }}
        </div>
      </article>
    </template>
  </template>

  <ReviewModal
    :open="reviewModalOpen"
    :appointment="reviewTargetAppt"
    @close="reviewModalOpen = false"
    @submitted="onReviewSubmitted"
  />
</template>
