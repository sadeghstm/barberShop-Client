<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { auth, isOwner, isAdmin } from '../../store/auth.js';
import { useAction } from '../../composables/useAction.js';
import {
  shiftDay,
  dateTime,
  timeOnly,
  money,
  faNum,
  delayMinutesOf,
  cancellationSourceLabel,
  cancellationRefundLabel,
  STATUS_TEXT,
  PAYMENT_TEXT,
  SOURCE_TEXT,
} from '../../utils/format.js';
import {
  faDigits,
  tehranTodayKey,
  formatJalaliFull,
  tehranTimeHHMM,
  snapToFiveMinutes,
} from '../../utils/jalali.js';
import Msg from '../../components/Msg.vue';
import Pager from '../../components/Pager.vue';
import JalaliDatePicker from '../../components/JalaliDatePicker.vue';
import SlotPicker from '../../components/SlotPicker.vue';

const route = useRoute();
const shopId = computed(() => route.params.shopId);
const { error, notice, busy, run } = useAction();

const viewMode = ref('daily'); // 'daily' | 'history'
const todayKey = tehranTodayKey();
const day = ref(todayKey);
const filterBarberId = ref('');
const filterStatus = ref('');
const page = ref(1);
const LIMIT = 20;

const items = ref([]);
const total = ref(0);
const loading = ref(false);
const refreshing = ref(false);
const shopInfo = ref(null);
const overtimeWarning = ref(false);
const closingTime = ref('');

// Barbers & services (for filter & walk-in form)
const barbers = ref([]);
const walkInOpen = ref(false);
const walkInServices = ref([]);
const walkInForm = ref({ barberId: '', serviceId: '', customerName: '', customerMobile: '' });

// Inline reschedule drawer
const editingId = ref(null);
const editStart = ref('');

// Inline Finish Visit & Billing Drawer
const finishingId = ref(null);
const finishForm = ref({
  finalPrice: 0,
  paidInPerson: 0,
  depositPaid: 0,
  paidManuallyEdited: false,
});

// Inline Cancel Request / Walk-In Cancel / Emergency Cancel drawers
const cancelReqId = ref(null);
const cancelReqReason = ref('');

const walkInCancelId = ref(null);
const walkInCancelReason = ref('');

const emergencyId = ref(null);
const emergencyReason = ref('');

let pollTimer = null;

const isOwnerOrAdmin = computed(() => isOwner() || isAdmin());

const anyDrawerOpen = computed(() =>
  Boolean(
    walkInOpen.value ||
      editingId.value ||
      finishingId.value ||
      cancelReqId.value ||
      walkInCancelId.value ||
      emergencyId.value,
  ),
);

function closeAllRowDrawers() {
  editingId.value = null;
  finishingId.value = null;
  cancelReqId.value = null;
  cancelReqReason.value = '';
  walkInCancelId.value = null;
  walkInCancelReason.value = '';
  emergencyId.value = null;
  emergencyReason.value = '';
}

const waitingOrArrivedCount = computed(
  () =>
    items.value.filter((a) =>
      ['confirmed', 'booked', 'arrived', 'held', 'pendingPayment'].includes(a.status),
    ).length,
);
const inProgressCount = computed(
  () => items.value.filter((a) => a.status === 'inProgress').length,
);
const completedCount = computed(
  () => items.value.filter((a) => a.status === 'completed').length,
);
const missedOrCancelledCount = computed(
  () =>
    items.value.filter((a) =>
      ['noShow', 'cancelled', 'expired'].includes(a.status),
    ).length,
);

function isConfirmedLike(a) {
  return a.status === 'confirmed' || a.status === 'booked';
}

function isWalkInOrNoAccount(a) {
  return a.source === 'walkIn' || !a.customerId;
}

function isActiveForEmergency(a) {
  return ['confirmed', 'booked', 'arrived', 'inProgress'].includes(a.status);
}

function estimatedStartText(a) {
  const est = a.estimatedStart || a.start;
  return tehranTimeHHMM(est, true) || timeOnly(est);
}

function actualDurationText(a) {
  if (!a.startedAt || !a.finishedAt) return '';
  const s = new Date(a.startedAt);
  const f = new Date(a.finishedAt);
  if (Number.isNaN(s.getTime()) || Number.isNaN(f.getTime())) return '';
  const mins = Math.max(1, Math.round((f.getTime() - s.getTime()) / 60000));
  return `${tehranTimeHHMM(a.startedAt, true)} تا ${tehranTimeHHMM(a.finishedAt, true)} (${faNum(mins)} دقیقه)`;
}

async function loadShopAndBarbers() {
  try {
    const [shopRes, barberRes] = await Promise.all([
      api.get(`/api/shops/${shopId.value}`).catch(() => ({ shop: null })),
      api.get(`/api/shops/${shopId.value}/barbers`).catch(() => ({ items: [] })),
    ]);
    shopInfo.value = shopRes.shop;
    barbers.value = barberRes.items || [];
    if (!walkInForm.value.barberId && barbers.value.length) {
      const own = barbers.value.find((b) => String(b.id) === String(auth.user?.barberId));
      walkInForm.value.barberId = own?.id || barbers.value[0].id;
    }
  } catch {
    barbers.value = [];
  }
}

async function loadWalkInServices() {
  walkInServices.value = [];
  walkInForm.value.serviceId = '';
  if (!walkInForm.value.barberId) return;
  try {
    walkInServices.value = (
      await api.get(`/api/shops/${shopId.value}/barbers/${walkInForm.value.barberId}/services`)
    ).items;
    walkInForm.value.serviceId = walkInServices.value[0]?.serviceId ?? '';
  } catch {
    walkInServices.value = [];
  }
}

async function load(silent = false) {
  if (!silent) loading.value = true;
  else refreshing.value = true;
  try {
    const qs = new URLSearchParams();
    if (viewMode.value === 'daily') {
      qs.set('date', day.value);
    } else {
      qs.set('page', page.value);
      qs.set('limit', LIMIT);
    }
    if (filterBarberId.value) qs.set('barberId', filterBarberId.value);
    if (filterStatus.value) qs.set('status', filterStatus.value);

    const data = await api.get(`/api/shops/${shopId.value}/appointments?${qs}`);
    items.value = data.items || [];
    total.value = data.total ?? items.value.length;
    overtimeWarning.value = Boolean(data.overtimeWarning);
    closingTime.value = data.closingTime || '';
  } catch (err) {
    if (!silent) {
      error.value = err.message;
      items.value = [];
    }
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
}

onMounted(async () => {
  await loadShopAndBarbers();
  await load();

  pollTimer = setInterval(() => {
    if (viewMode.value === 'daily' && !anyDrawerOpen.value && !busy.value) {
      load(true);
    }
  }, 20000);
});

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
});

watch([day, shopId, viewMode, filterBarberId, filterStatus, page], () => load(false));
watch(() => walkInForm.value.barberId, loadWalkInServices);
watch(walkInOpen, (open) => {
  if (open && !walkInServices.value.length) loadWalkInServices();
});

async function runQueueAction(fn, successMsg) {
  const ok = await run(fn, successMsg);
  if (ok) {
    const savedNotice = notice.value;
    await load(true);
    notice.value = savedNotice;
  }
  return ok;
}

// 1. Arrive (confirmed -> arrived)
async function markArrived(a) {
  await runQueueAction(
    () => api.post(`/api/shops/${shopId.value}/appointments/${a.id}/arrive`),
    `حضور «${a.customerName || 'مشتری'}» در سالن ثبت شد`,
  );
}

// 2. Start Visit (confirmed/arrived -> inProgress)
async function startVisit(a) {
  await runQueueAction(async () => {
    try {
      return await api.post(`/api/shops/${shopId.value}/appointments/${a.id}/start`);
    } catch (err) {
      if (err.status === 404) {
        return await api.patch(`/api/shops/${shopId.value}/appointments/${a.id}/status`, {
          status: 'inProgress',
        });
      }
      throw err;
    }
  }, 'شروع خدمت روی صندلی ثبت شد');
}

// 3. Toggle No-Show Hold (on confirmed booking)
async function toggleNoShowHold(a) {
  const nextHold = !a.noShowHold;
  await runQueueAction(
    () =>
      api.patch(`/api/shops/${shopId.value}/appointments/${a.id}/no-show-hold`, {
        hold: nextHold,
        noShowHold: nextHold,
      }),
    nextHold
      ? 'نوبت در وضعیت «نگه‌داشته شده برای حضور مشتری» قرار گرفت'
      : 'وضعیت نگه داشتن نوبت برداشته شد',
  );
}

// 4. Mark No-Show (confirmed -> noShow)
async function markNoShow(a) {
  if (!window.confirm(`عدم حضور «${a.customerName || 'مشتری'}» ثبت شود؟`)) return;
  await runQueueAction(
    () => api.post(`/api/shops/${shopId.value}/appointments/${a.id}/no-show`),
    'عدم حضور مشتری ثبت شد و صف به‌روزرسانی گردید',
  );
}

// 5. Revert No-Show (noShow -> arrived, owner/admin only)
async function revertNoShow(a) {
  await runQueueAction(
    () => api.post(`/api/shops/${shopId.value}/appointments/${a.id}/revert-no-show`),
    'نوبت مشتری به وضعیت «حاضر شده» بازگردانده شد',
  );
}

// 6. Open Finish Visit & Billing Drawer (inProgress -> completed)
function openFinishDrawer(a) {
  closeAllRowDrawers();
  finishingId.value = a.id;
  const basePrice = Number(a.price) || 0;
  const depositPaid = a.paymentStatus === 'paid' ? Number(a.depositAmount) || 0 : 0;
  finishForm.value = {
    finalPrice: basePrice,
    paidInPerson: Math.max(0, basePrice - depositPaid),
    depositPaid,
    paidManuallyEdited: false,
  };
}

function onFinalPriceInput() {
  if (!finishForm.value.paidManuallyEdited) {
    const fp = Number(finishForm.value.finalPrice) || 0;
    finishForm.value.paidInPerson = Math.max(0, fp - finishForm.value.depositPaid);
  }
}

function onPaidInPersonInput() {
  finishForm.value.paidManuallyEdited = true;
}

async function submitFinishVisit(a) {
  const finalPrice = Math.max(0, Number(finishForm.value.finalPrice) || 0);
  const paidInPerson = Math.max(0, Number(finishForm.value.paidInPerson) || 0);
  const ok = await runQueueAction(async () => {
    try {
      return await api.post(`/api/shops/${shopId.value}/appointments/${a.id}/finish`, {
        finalPrice,
        paidInPerson,
      });
    } catch (err) {
      if (err.status === 404) {
        return await api.patch(`/api/shops/${shopId.value}/appointments/${a.id}/status`, {
          status: 'completed',
          finalPrice,
          paidInPerson,
        });
      }
      throw err;
    }
  }, 'پایان خدمت و تسویه مالی با موفقیت ثبت شد');

  if (ok) {
    finishingId.value = null;
  }
}

// 7A. Send Mutual Cancel Request (for online bookings)
function openCancelReqDrawer(a) {
  closeAllRowDrawers();
  cancelReqId.value = a.id;
  cancelReqReason.value = '';
}

async function submitCancelRequest(a) {
  const reason = cancelReqReason.value.trim();
  if (!reason) return;
  const ok = await runQueueAction(
    () =>
      api.post(`/api/shops/${shopId.value}/appointments/${a.id}/cancel-request`, {
        reason,
      }),
    'درخواست لغو برای مشتری ارسال شد؛ در انتظار تایید مشتری است',
  );
  if (ok) {
    closeAllRowDrawers();
  }
}

async function withdrawCancelRequest(a) {
  await runQueueAction(
    () => api.delete(`/api/shops/${shopId.value}/appointments/${a.id}/cancel-request`),
    'درخواست لغو پس گرفته شد',
  );
}

// 7B. Direct Cancel for Walk-In / Held bookings
function openWalkInCancelDrawer(a) {
  closeAllRowDrawers();
  walkInCancelId.value = a.id;
  walkInCancelReason.value = '';
}

async function submitDirectCancel(a) {
  const reason = walkInCancelReason.value.trim();
  const payload = reason ? { status: 'cancelled', reason } : { status: 'cancelled' };
  const ok = await runQueueAction(
    () => api.patch(`/api/shops/${shopId.value}/appointments/${a.id}/status`, payload),
    'نوبت لغو شد',
  );
  if (ok) {
    closeAllRowDrawers();
  }
}

async function cancelHeldBooking(a) {
  if (!window.confirm('این رزرو موقت لغو شود؟')) return;
  await runQueueAction(
    () => api.patch(`/api/shops/${shopId.value}/appointments/${a.id}/status`, { status: 'cancelled' }),
    'رزرو موقت لغو شد',
  );
}

// 7C. Audited Emergency Cancel (Owner & Admin Only)
function openEmergencyDrawer(a) {
  closeAllRowDrawers();
  emergencyId.value = a.id;
  emergencyReason.value = '';
}

async function submitEmergencyCancel(a) {
  const reason = emergencyReason.value.trim();
  if (reason.length < 5) return;
  const ok = await runQueueAction(
    () =>
      api.post(`/api/shops/${shopId.value}/appointments/${a.id}/emergency-cancel`, {
        reason,
      }),
    'لغو اضطراری ثبت شد، کل بیعانه مشتری بازگشت داده شد و صف روزانه به‌روزرسانی گردید',
  );
  if (ok) {
    closeAllRowDrawers();
  }
}

// 8. Walk-In submission
async function submitWalkIn() {
  const ok = await runQueueAction(
    () =>
      api.post(`/api/shops/${shopId.value}/appointments/walk-in`, {
        barberId: walkInForm.value.barberId,
        serviceId: walkInForm.value.serviceId,
        customerName: walkInForm.value.customerName,
        customerMobile: walkInForm.value.customerMobile || undefined,
        date: day.value,
      }),
    'مشتری حضوری با وضعیت «حاضر شده» به انتهای صف اضافه شد',
  );
  if (ok) {
    walkInForm.value.customerName = '';
    walkInForm.value.customerMobile = '';
    walkInOpen.value = false;
  }
}

// 9. Reschedule appointment
function startEdit(a) {
  closeAllRowDrawers();
  editingId.value = a.id;
  editStart.value = a.start || '';
}

async function saveEdit(a) {
  if (!editStart.value) return;
  const snapped = snapToFiveMinutes(editStart.value);
  if (!snapped) return;
  const ok = await runQueueAction(
    () => api.patch(`/api/appointments/${a.id}`, { start: snapped.toISOString() }),
    'زمان نوبت جابه‌جا شد',
  );
  if (ok) {
    editingId.value = null;
  }
}
</script>

<template>
  <!-- Top Control Strip -->
  <div class="row between" style="margin-bottom: 16px">
    <div class="row" style="gap: 10px">
      <div class="mode-switch">
        <button type="button" :class="{ active: viewMode === 'daily' }" @click="viewMode = 'daily'">صف روزانه</button>
        <button type="button" :class="{ active: viewMode === 'history' }" @click="viewMode = 'history'; page = 1">تاریخچه کل نوبت‌ها</button>
      </div>

      <!-- Live Auto-Refresh Status Pill -->
      <div v-if="viewMode === 'daily'" class="live-refresh-pill" :class="{ paused: anyDrawerOpen }">
        <span class="live-dot" aria-hidden="true"></span>
        <span>{{ anyDrawerOpen ? 'توقف موقت به‌روزرسانی' : 'به‌روزرسانی خودکار' }}</span>
        <button
          type="button"
          class="live-refresh-btn"
          title="به‌روزرسانی لحظه‌ای صف"
          :disabled="loading || refreshing"
          @click="load(true)"
        >
          ↻
        </button>
      </div>
    </div>

    <div class="row">
      <select v-if="barbers.length > 1" v-model="filterBarberId" style="width: auto; min-width: 150px" aria-label="فیلتر آرایشگر">
        <option value="">همه آرایشگران</option>
        <option v-for="b in barbers" :key="b.id" :value="b.id">{{ b.displayName }}</option>
      </select>

      <select v-model="filterStatus" style="width: auto; min-width: 160px" aria-label="فیلتر وضعیت">
        <option value="">همه وضعیت‌ها</option>
        <option value="held">رزرو موقت (در انتظار پرداخت)</option>
        <option value="confirmed">تایید شده</option>
        <option value="arrived">حاضر شده</option>
        <option value="inProgress">در حال انجام</option>
        <option value="completed">تکمیل شده</option>
        <option value="noShow">عدم حضور</option>
        <option value="cancelled">لغو شده</option>
        <option value="expired">منقضی شده</option>
      </select>

      <button v-if="viewMode === 'daily'" class="accent btn-sm" @click="walkInOpen = !walkInOpen">
        {{ walkInOpen ? 'بستن فرم حضوری' : '+ افزودن مشتری حضوری' }}
      </button>
    </div>
  </div>

  <!-- Day Navigation (Daily Mode) with JalaliDatePicker Popover -->
  <div v-if="viewMode === 'daily'" class="day-toolbar">
    <button class="btn-sm" @click="day = shiftDay(day, -1)">→ روز قبل</button>
    <div class="day-center">
      <span class="day-label">{{ formatJalaliFull(day) }}</span>
      <JalaliDatePicker
        v-model="day"
        :disabled-dates="shopInfo?.holidays || []"
      />
      <button v-if="day !== todayKey" class="ghost btn-sm" @click="day = todayKey">بازگشت به امروز</button>
    </div>
    <button class="btn-sm" @click="day = shiftDay(day, 1)">روز بعد ←</button>
  </div>

  <!-- Overtime Warning Banner -->
  <div v-if="viewMode === 'daily' && overtimeWarning" class="overtime-banner">
    <span class="overtime-icon" aria-hidden="true">⚠</span>
    <span>
      <strong>هشدار عبور از ساعت کاری:</strong>
      تاخیرهای امروز باعث شده پایان برخی نوبت‌ها از ساعت تعطیلی ({{ faDigits(closingTime || 'پایان وقت') }}) بگذرد.
    </span>
  </div>

  <!-- Walk-in Quick Form -->
  <form v-if="walkInOpen && viewMode === 'daily'" class="card" @submit.prevent="submitWalkIn">
    <h2 class="card-title">
      <span>ثبت مشتری حضوری در انتهای صف</span>
      <span class="muted" style="font-family: var(--font-sans); font-weight: 400">
        مشتری حضوری در انتهای صف امروز قرار می‌گیرد و مستقیم با وضعیت حاضر شده ثبت می‌شود.
      </span>
    </h2>
    <div class="form-grid">
      <div class="field">
        <label>آرایشگر</label>
        <select v-model="walkInForm.barberId">
          <option v-for="b in barbers" :key="b.id" :value="b.id">{{ b.displayName }}</option>
        </select>
      </div>
      <div class="field">
        <label>خدمت</label>
        <select v-model="walkInForm.serviceId" :disabled="!walkInServices.length">
          <option v-if="!walkInServices.length" value="">خدمتی برای این آرایشگر تعریف نشده</option>
          <option v-for="s in walkInServices" :key="s.serviceId" :value="s.serviceId">
            {{ s.title }} ({{ money(s.price) }} — {{ faNum(s.durationMinutes) }} دقیقه)
          </option>
        </select>
      </div>
      <div class="field">
        <label>نام مشتری</label>
        <input v-model="walkInForm.customerName" placeholder="مثلاً علی رضایی" required />
      </div>
      <div class="field">
        <label>موبایل مشتری (اختیاری)</label>
        <input v-model="walkInForm.customerMobile" class="ltr" inputmode="numeric" placeholder="۰۹۱۲..." />
      </div>
      <div class="span-2 row">
        <button class="accent" :disabled="busy || !walkInForm.serviceId">ثبت در انتهای صف</button>
        <button type="button" class="ghost" @click="walkInOpen = false">انصراف</button>
      </div>
    </div>
  </form>

  <Msg :error="error" :notice="notice" />

  <div v-if="loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال بارگذاری تابلوی صف...</span>
  </div>

  <div v-else-if="items.length === 0" class="empty-state">
    <p>{{ viewMode === 'daily' ? 'برای این روز نوبتی ثبت نشده است.' : 'نوبتی با این فیلتر یافت نشد.' }}</p>
  </div>

  <template v-else>
    <!-- Queue Summary Bar (ledger-stats) -->
    <div v-if="viewMode === 'daily'" class="ledger-stats">
      <span>کل نوبت‌ها: <strong>{{ faNum(items.length) }}</strong></span>
      <span>در انتظار / حاضر: <strong>{{ faNum(waitingOrArrivedCount) }}</strong></span>
      <span>در حال انجام: <strong>{{ faNum(inProgressCount) }}</strong></span>
      <span>تکمیل شده: <strong>{{ faNum(completedCount) }}</strong></span>
      <span>عدم حضور / لغو: <strong>{{ faNum(missedOrCancelledCount) }}</strong></span>
    </div>

    <div
      v-for="a in items"
      :key="a.id"
      class="ledger-row"
      :class="{
        'in-progress': a.status === 'inProgress',
        'arrived-row': a.status === 'arrived',
      }"
    >
      <!-- Time Column -->
      <div class="ledger-time">
        <div v-if="viewMode === 'daily'">
          <div class="ledger-time-start">{{ timeOnly(a.start) }}</div>
          <div class="ledger-time-end">تا {{ timeOnly(a.end) }}</div>
          <div v-if="delayMinutesOf(a) > 0" class="delay-tag compact" style="margin-top: 6px">
            پیش‌بینی: {{ estimatedStartText(a) }} (+{{ faNum(delayMinutesOf(a)) }} دقیقه)
          </div>
        </div>
        <div v-else style="font-size: 0.82rem; font-weight: 600">
          {{ dateTime(a.start) }}
        </div>
      </div>

      <!-- Main Details & Inline Drawers Column -->
      <div>
        <div class="ledger-body-title">
          <span v-if="a.queueNumber" class="badge queue-num">نوبت {{ faNum(a.queueNumber) }}</span>
          <span class="ledger-service">{{ a.serviceTitle }}</span>
          <span class="badge" :class="a.status">{{ STATUS_TEXT[a.status] ?? a.status }}</span>
          <span class="badge">{{ SOURCE_TEXT[a.source] ?? 'آنلاین' }}</span>
          <span v-if="a.depositAmount > 0 || a.paymentStatus === 'paid'" class="badge" :class="a.paymentStatus">
            {{ PAYMENT_TEXT[a.paymentStatus] ?? a.paymentStatus }}
          </span>
          <span v-if="a.noShowHold" class="badge no-show-hold">نگه‌داشته شده</span>
          <span v-if="a.cancelRequest?.status === 'pending'" class="badge pendingPayment">
            در انتظار تایید لغو مشتری
          </span>
          <span v-else-if="a.cancelRequest?.status === 'rejected'" class="badge expired">
            مشتری درخواست لغو را رد کرد
          </span>
          <span v-if="a.status === 'inProgress'" class="chair-active-pill">
            ● در حال انجام روی صندلی
          </span>
        </div>

        <div class="ledger-meta">
          <span>
            مشتری: <strong>{{ a.customerName || 'بدون نام' }}</strong>
            <template v-if="a.customerMobile"> (<span class="ltr">{{ a.customerMobile }}</span>)</template>
          </span>
          <span>آرایشگر: {{ a.barberName }}</span>
          <span>تعرفه: {{ money(a.price) }}</span>
          <span v-if="a.depositAmount > 0 && a.paymentStatus === 'paid'">
            بیعانه: {{ money(a.depositAmount) }}
          </span>
        </div>

        <!-- Completed Billing & Actual Duration Summary -->
        <div v-if="a.status === 'completed'" class="completed-billing-strip">
          <span>مبلغ نهایی: <strong>{{ money(a.finalPrice ?? a.price) }}</strong></span>
          <span>پرداخت حضوری: <strong>{{ money(a.paidInPerson ?? Math.max(0, (a.finalPrice ?? a.price) - (a.paymentStatus === 'paid' ? (a.depositAmount || 0) : 0))) }}</strong></span>
          <span v-if="actualDurationText(a)" class="muted">
            زمان انجام: {{ actualDurationText(a) }}
          </span>
        </div>

        <!-- Cancellation Details inside Cancelled Rows -->
        <div v-if="a.status === 'cancelled' && a.cancellation" class="cancellation-meta-strip">
          <span>
            منبع لغو:
            <strong>{{ cancellationSourceLabel(a.cancellation, { forCustomer: false }) }}</strong>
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
        </div>
      </div>

      <!-- Lifecycle Action Buttons Column -->
      <div class="row ledger-actions">
        <!-- 1. confirmed / booked actions -->
        <template v-if="isConfirmedLike(a)">
          <button type="button" class="btn-sm primary" :disabled="busy" @click="markArrived(a)">
            حاضر شد
          </button>
          <button type="button" class="btn-sm" :disabled="busy" @click="startVisit(a)">
            شروع خدمت
          </button>
          <button
            type="button"
            class="btn-sm"
            :class="{ 'hold-active-btn': a.noShowHold }"
            :disabled="busy"
            @click="toggleNoShowHold(a)"
          >
            {{ a.noShowHold ? 'لغو نگه داشتن' : 'نگه داشتن' }}
          </button>
          <button
            type="button"
            class="btn-sm danger"
            :disabled="busy || a.cancelRequest?.status === 'pending'"
            :title="a.cancelRequest?.status === 'pending' ? 'تا زمان پاسخ مشتری به درخواست لغو غیرفعال است' : ''"
            @click="markNoShow(a)"
          >
            عدم حضور
          </button>
          <button type="button" class="ghost btn-sm" :disabled="busy" @click="startEdit(a)">
            تغییر زمان
          </button>

          <!-- Walk-in direct cancel vs Online mutual cancel request -->
          <button
            v-if="isWalkInOrNoAccount(a)"
            type="button"
            class="danger btn-sm"
            :disabled="busy"
            @click="walkInCancelId === a.id ? closeAllRowDrawers() : openWalkInCancelDrawer(a)"
          >
            لغو نوبت
          </button>
          <button
            v-else-if="a.cancelRequest?.status !== 'pending'"
            type="button"
            class="btn-sm"
            :disabled="busy"
            @click="cancelReqId === a.id ? closeAllRowDrawers() : openCancelReqDrawer(a)"
          >
            درخواست لغو
          </button>
        </template>

        <!-- 2. arrived actions -->
        <template v-else-if="a.status === 'arrived'">
          <button type="button" class="accent btn-sm" :disabled="busy" @click="startVisit(a)">
            شروع خدمت
          </button>
          <button
            v-if="isWalkInOrNoAccount(a)"
            type="button"
            class="danger btn-sm"
            :disabled="busy"
            @click="walkInCancelId === a.id ? closeAllRowDrawers() : openWalkInCancelDrawer(a)"
          >
            لغو نوبت
          </button>
          <button
            v-else-if="a.cancelRequest?.status !== 'pending'"
            type="button"
            class="btn-sm"
            :disabled="busy"
            @click="cancelReqId === a.id ? closeAllRowDrawers() : openCancelReqDrawer(a)"
          >
            درخواست لغو
          </button>
        </template>

        <!-- 3. inProgress actions -->
        <template v-else-if="a.status === 'inProgress'">
          <button
            type="button"
            class="ok-btn btn-sm"
            :disabled="busy"
            @click="finishingId === a.id ? closeAllRowDrawers() : openFinishDrawer(a)"
          >
            {{ finishingId === a.id ? 'بستن تسویه' : 'پایان خدمت' }}
          </button>
        </template>

        <!-- 4. noShow recovery action (owner or admin) -->
        <template v-else-if="a.status === 'noShow' && isOwnerOrAdmin">
          <button type="button" class="btn-sm primary" :disabled="busy" @click="revertNoShow(a)">
            بازگشت به حاضر شده
          </button>
        </template>

        <!-- 5. held / pendingPayment cancel -->
        <template v-else-if="a.status === 'held' || a.status === 'pendingPayment'">
          <button type="button" class="danger btn-sm" :disabled="busy" @click="cancelHeldBooking(a)">
            لغو رزرو موقت
          </button>
        </template>

        <!-- Audited Emergency Cancel (Owner & Admin Only, on active appointments) -->
        <button
          v-if="isOwnerOrAdmin && isActiveForEmergency(a)"
          type="button"
          class="danger ghost-danger btn-sm"
          :disabled="busy"
          @click="emergencyId === a.id ? closeAllRowDrawers() : openEmergencyDrawer(a)"
        >
          لغو اضطراری
        </button>
      </div>

      <!-- Full-Width Expandable Drawers & Pending Cancel Request Strip -->
      <div
        v-if="
          a.cancelRequest?.status === 'pending' ||
          (finishingId === a.id && a.status === 'inProgress') ||
          cancelReqId === a.id ||
          walkInCancelId === a.id ||
          (emergencyId === a.id && isOwnerOrAdmin) ||
          editingId === a.id
        "
        class="ledger-drawer-row"
      >
        <!-- Pending Cancel Request Info Strip -->
        <div v-if="a.cancelRequest?.status === 'pending'" class="cancel-request-box compact">
          <div class="row between" style="gap: 10px">
            <div>
              <div style="font-weight: 700; font-size: 0.86rem">
                دلیل ارسال‌شده برای مشتری: «{{ a.cancelRequest.reason }}»
              </div>
              <div class="muted" style="font-size: 0.78rem; margin-top: 2px">
                ثبت خودکار عدم حضور تا زمان پاسخ مشتری متوقف شده است.
              </div>
            </div>
            <button
              type="button"
              class="btn-sm"
              :disabled="busy"
              @click="withdrawCancelRequest(a)"
            >
              انصراف از درخواست لغو
            </button>
          </div>
        </div>

        <!-- Finish Visit & Billing Drawer (for inProgress) -->
        <form
          v-if="finishingId === a.id && a.status === 'inProgress'"
          class="finish-drawer"
          @submit.prevent="submitFinishVisit(a)"
        >
          <div class="finish-drawer-head">
            <strong>ثبت پایان خدمت و تسویه حساب «{{ a.customerName || 'مشتری' }}»</strong>
            <span v-if="finishForm.depositPaid > 0" class="badge paid">
              بیعانه پرداخت‌شده آنلاین: {{ money(finishForm.depositPaid) }}
            </span>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>مبلغ نهایی (تومان)</label>
              <input
                v-model.number="finishForm.finalPrice"
                type="number"
                min="0"
                step="1000"
                class="ltr"
                required
                @input="onFinalPriceInput"
              />
            </div>

            <div class="field">
              <label>مبلغ دریافت‌شده حضوری (تومان)</label>
              <input
                v-model.number="finishForm.paidInPerson"
                type="number"
                min="0"
                step="1000"
                class="ltr"
                required
                @input="onPaidInPersonInput"
              />
            </div>
          </div>

          <div class="row" style="margin-top: 14px">
            <button type="submit" class="ok-btn btn-sm" :disabled="busy">
              ثبت پایان و تسویه
            </button>
            <button type="button" class="ghost btn-sm" @click="closeAllRowDrawers">
              انصراف
            </button>
          </div>
        </form>

        <!-- Inline Mutual Cancel Request Drawer (for online confirmed/arrived bookings) -->
        <form
          v-if="cancelReqId === a.id"
          class="cancel-req-drawer"
          @submit.prevent="submitCancelRequest(a)"
        >
          <div style="font-weight: 700; margin-bottom: 6px">
            ارسال درخواست لغو به «{{ a.customerName || 'مشتری' }}»
          </div>
          <p class="muted" style="margin: 0 0 10px; font-size: 0.82rem">
            نوبت‌های آنلاین فقط با موافقت مشتری لغو می‌شوند؛ پس از موافقت، کل بیعانه به مشتری بازگشت داده می‌شود.
          </p>
          <div class="field" style="margin-bottom: 12px">
            <label>دلیل درخواست لغو (الزامی)</label>
            <input
              v-model="cancelReqReason"
              placeholder="مثلاً تداخل غیرمنتظره یا جابه‌جایی برنامه کاری..."
              required
            />
          </div>
          <div class="row">
            <button
              type="submit"
              class="primary btn-sm"
              :disabled="busy || !cancelReqReason.trim()"
            >
              ارسال درخواست لغو به مشتری
            </button>
            <button type="button" class="ghost btn-sm" @click="closeAllRowDrawers">
              انصراف
            </button>
          </div>
        </form>

        <!-- Inline Direct Cancel Drawer (for walk-in bookings) -->
        <form
          v-if="walkInCancelId === a.id"
          class="inline-editor"
          @submit.prevent="submitDirectCancel(a)"
        >
          <div style="font-weight: 700; margin-bottom: 8px">
            لغو نوبت حضوری «{{ a.customerName || 'مشتری' }}»
          </div>
          <div class="field" style="margin-bottom: 12px">
            <label>دلیل لغو (اختیاری)</label>
            <input
              v-model="walkInCancelReason"
              placeholder="مثلاً انصراف مشتری در سالن..."
            />
          </div>
          <div class="row">
            <button type="submit" class="danger btn-sm" :disabled="busy">تایید لغو نوبت</button>
            <button type="button" class="ghost btn-sm" @click="closeAllRowDrawers">انصراف</button>
          </div>
        </form>

        <!-- Audited Emergency Cancel Drawer (Owner & Admin Only) -->
        <form
          v-if="emergencyId === a.id && isOwnerOrAdmin"
          class="emergency-drawer"
          @submit.prevent="submitEmergencyCancel(a)"
        >
          <div style="font-weight: 700; color: var(--bad); margin-bottom: 6px">
            لغو اضطراری نوبت «{{ a.customerName || 'مشتری' }}»
          </div>
          <p class="muted" style="margin: 0 0 12px; font-size: 0.83rem">
            این عملیات ویژه شرایط اضطراری (بیماری آرایشگر، قطعی برق و ...) است، در گزارش عملیات ثبت می‌شود و کل بیعانه مشتری برمی‌گردد.
          </p>
          <div class="field" style="margin-bottom: 12px">
            <label>دلیل لغو اضطراری (حداقل ۵ حرف)</label>
            <textarea
              v-model="emergencyReason"
              rows="2"
              placeholder="توضیح دقیق علت اضطراری لغو..."
              required
            ></textarea>
          </div>
          <div class="row">
            <button
              type="submit"
              class="danger btn-sm"
              :disabled="busy || emergencyReason.trim().length < 5"
            >
              تایید لغو اضطراری و بازگشت بیعانه
            </button>
            <button type="button" class="ghost btn-sm" @click="closeAllRowDrawers">انصراف</button>
          </div>
        </form>

        <!-- Inline Reschedule Drawer (for confirmed/booked) -->
        <form v-if="editingId === a.id" class="inline-editor" @submit.prevent="saveEdit(a)">
          <SlotPicker
            v-model="editStart"
            :shop-id="shopId"
            :barber-id="a.barberId"
            :service-id="a.serviceId"
            :exclude-appointment-id="a.id"
            :holidays="shopInfo?.holidays || []"
            :working-hours="shopInfo?.workingHours || []"
          />
          <div class="row" style="margin-top: 14px">
            <button class="primary btn-sm" :disabled="busy || !editStart">ذخیره زمان جدید</button>
            <button type="button" class="ghost btn-sm" @click="closeAllRowDrawers">انصراف</button>
          </div>
        </form>
      </div>
    </div>

    <Pager v-if="viewMode === 'history'" :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
  </template>
</template>
