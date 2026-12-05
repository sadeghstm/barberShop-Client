<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { auth } from '../../store/auth.js';
import { useAction } from '../../composables/useAction.js';
import {
  dayKeyOf,
  shiftDay,
  dayTitle,
  dateTime,
  timeOnly,
  localInputValue,
  money,
  faNum,
  STATUS_TEXT,
  PAYMENT_TEXT,
  SOURCE_TEXT,
} from '../../utils/format.js';
import { snapToFiveMinutes } from '../../utils/jalali.js';
import Msg from '../../components/Msg.vue';
import Pager from '../../components/Pager.vue';
import PersianDateTimePicker from '../../components/PersianDateTimePicker.vue';

const route = useRoute();
const shopId = computed(() => route.params.shopId);
const { error, notice, busy, run } = useAction();

const viewMode = ref('daily'); // 'daily' | 'history'
const todayKey = dayKeyOf(new Date());
const day = ref(todayKey);
const filterBarberId = ref('');
const filterStatus = ref('');
const page = ref(1);
const LIMIT = 20;

const items = ref([]);
const total = ref(0);
const loading = ref(false);

// Barbers & services (for filter & walk-in form)
const barbers = ref([]);
const walkInOpen = ref(false);
const walkInServices = ref([]);
const walkInForm = ref({ barberId: '', serviceId: '', customerName: '', customerMobile: '' });

// Inline reschedule
const editingId = ref(null);
const editStart = ref('');

const activeQueueCount = computed(() => items.value.filter((a) => a.status === 'booked' || a.status === 'inProgress').length);
const completedCount = computed(() => items.value.filter((a) => a.status === 'completed').length);

async function loadBarbers() {
  try {
    barbers.value = (await api.get(`/api/shops/${shopId.value}/barbers`)).items;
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
    walkInServices.value = (await api.get(`/api/shops/${shopId.value}/barbers/${walkInForm.value.barberId}/services`)).items;
    walkInForm.value.serviceId = walkInServices.value[0]?.serviceId ?? '';
  } catch {
    walkInServices.value = [];
  }
}

async function load() {
  loading.value = true;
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
    items.value = data.items;
    total.value = data.total ?? data.items.length;
  } catch (err) {
    error.value = err.message;
    items.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  await loadBarbers();
  await load();
});

watch([day, shopId, viewMode, filterBarberId, filterStatus, page], load);
watch(() => walkInForm.value.barberId, loadWalkInServices);
watch(walkInOpen, (open) => {
  if (open && !walkInServices.value.length) loadWalkInServices();
});

async function setStatus(a, status) {
  const labels = {
    inProgress: 'شروع خدمت این نوبت ثبت شود؟',
    completed: 'این نوبت «انجام شد» ثبت شود؟',
    cancelled: 'این نوبت لغو شود؟',
  };
  if (status !== 'inProgress' && !window.confirm(labels[status])) return;
  const ok = await run(
    () => api.patch(`/api/shops/${shopId.value}/appointments/${a.id}/status`, { status }),
    'وضعیت نوبت به‌روزرسانی شد',
  );
  if (ok) {
    const msg = notice.value;
    await load();
    notice.value = msg;
  }
}

async function submitWalkIn() {
  const ok = await run(
    () =>
      api.post(`/api/shops/${shopId.value}/appointments/walk-in`, {
        barberId: walkInForm.value.barberId,
        serviceId: walkInForm.value.serviceId,
        customerName: walkInForm.value.customerName,
        customerMobile: walkInForm.value.customerMobile || undefined,
        date: day.value,
      }),
    'مشتری حضوری به انتهای صف اضافه شد',
  );
  if (ok) {
    walkInForm.value.customerName = '';
    walkInForm.value.customerMobile = '';
    walkInOpen.value = false;
    const msg = notice.value;
    await load();
    notice.value = msg;
  }
}

function startEdit(a) {
  editingId.value = a.id;
  editStart.value = localInputValue(snapToFiveMinutes(a.start) || new Date(a.start));
}

async function saveEdit(a) {
  if (!editStart.value) return;
  const snapped = snapToFiveMinutes(editStart.value);
  if (!snapped) return;
  const ok = await run(
    () => api.patch(`/api/appointments/${a.id}`, { start: snapped.toISOString() }),
    'زمان نوبت جابه‌جا شد',
  );
  if (ok) {
    editingId.value = null;
    const msg = notice.value;
    await load();
    notice.value = msg;
  }
}
</script>

<template>
  <!-- Mode & Action Bar -->
  <div class="row between" style="margin-bottom: 16px">
    <div class="mode-switch">
      <button type="button" :class="{ active: viewMode === 'daily' }" @click="viewMode = 'daily'">صف روزانه</button>
      <button type="button" :class="{ active: viewMode === 'history' }" @click="viewMode = 'history'; page = 1">تاریخچه کل نوبت‌ها</button>
    </div>

    <div class="row">
      <select v-if="barbers.length > 1" v-model="filterBarberId" style="width: auto; min-width: 150px" aria-label="فیلتر آرایشگر">
        <option value="">همه آرایشگران</option>
        <option v-for="b in barbers" :key="b.id" :value="b.id">{{ b.displayName }}</option>
      </select>

      <select v-model="filterStatus" style="width: auto; min-width: 145px" aria-label="فیلتر وضعیت">
        <option value="">همه وضعیت‌ها</option>
        <option value="booked">رزرو شده</option>
        <option value="inProgress">در حال انجام</option>
        <option value="completed">انجام شد</option>
        <option value="cancelled">لغو شد</option>
        <option value="pendingPayment">در انتظار پرداخت</option>
      </select>

      <button v-if="viewMode === 'daily'" class="accent btn-sm" @click="walkInOpen = !walkInOpen">
        {{ walkInOpen ? 'بستن فرم حضوری' : '+ افزودن مشتری حضوری' }}
      </button>
    </div>
  </div>

  <!-- Day Navigation (Daily Mode) -->
  <div v-if="viewMode === 'daily'" class="day-toolbar">
    <button class="btn-sm" @click="day = shiftDay(day, -1)">→ روز قبل</button>
    <div class="day-center">
      <span class="day-label">{{ dayTitle(day) }}</span>
      <button v-if="day !== todayKey" class="ghost btn-sm" @click="day = todayKey">بازگشت به امروز</button>
    </div>
    <button class="btn-sm" @click="day = shiftDay(day, 1)">روز بعد ←</button>
  </div>

  <!-- Walk-in Quick Form -->
  <form v-if="walkInOpen && viewMode === 'daily'" class="card" @submit.prevent="submitWalkIn">
    <h2 class="card-title">
      <span>ثبت مشتری حضوری در انتهای صف</span>
      <span class="muted" style="font-family: var(--font-sans); font-weight: 400">زمان به‌صورت خودکار پس از آخرین نوبت صف تنظیم می‌شود</span>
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
        <input v-model="walkInForm.customerMobile" class="ltr" inputmode="numeric" placeholder="0912..." />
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
    <span>در حال بارگذاری نوبت‌ها...</span>
  </div>

  <div v-else-if="items.length === 0" class="empty-state">
    <p>{{ viewMode === 'daily' ? 'برای این روز نوبتی ثبت نشده است.' : 'نوبتی با این فیلتر یافت نشد.' }}</p>
  </div>

  <template v-else>
    <div v-if="viewMode === 'daily'" class="ledger-stats">
      <span>کل نوبت‌های روز: <strong>{{ faNum(items.length) }}</strong></span>
      <span>در صف / در حال انجام: <strong>{{ faNum(activeQueueCount) }}</strong></span>
      <span>انجام‌شده: <strong>{{ faNum(completedCount) }}</strong></span>
    </div>

    <div
      v-for="a in items"
      :key="a.id"
      class="ledger-row"
      :class="{ 'in-progress': a.status === 'inProgress' }"
    >
      <div class="ledger-time">
        <div v-if="viewMode === 'daily'">
          <div class="ledger-time-start">{{ timeOnly(a.start) }}</div>
          <div class="ledger-time-end">تا {{ timeOnly(a.end) }}</div>
        </div>
        <div v-else style="font-size: 0.82rem; font-weight: 600">
          {{ dateTime(a.start) }}
        </div>
      </div>

      <div>
        <div class="ledger-body-title">
          <span v-if="a.queueNumber" class="badge queue-num">نوبت {{ faNum(a.queueNumber) }}</span>
          <span class="ledger-service">{{ a.serviceTitle }}</span>
          <span class="badge" :class="a.status">{{ STATUS_TEXT[a.status] ?? a.status }}</span>
          <span class="badge">{{ SOURCE_TEXT[a.source] ?? 'آنلاین' }}</span>
          <span v-if="a.depositAmount > 0 || a.paymentStatus === 'paid'" class="badge" :class="a.paymentStatus">
            {{ PAYMENT_TEXT[a.paymentStatus] ?? a.paymentStatus }}
          </span>
        </div>

        <div class="ledger-meta">
          <span>
            مشتری: <strong>{{ a.customerName || 'بدون نام' }}</strong>
            <template v-if="a.customerMobile"> (<span class="ltr">{{ a.customerMobile }}</span>)</template>
          </span>
          <span>آرایشگر: {{ a.barberName }}</span>
          <span>{{ money(a.price) }}</span>
        </div>

        <form v-if="editingId === a.id" class="inline-editor" @submit.prevent="saveEdit(a)">
          <PersianDateTimePicker v-model="editStart" :disable-past="false" label="جابه‌جایی زمان نوبت (مضرب ۵ دقیقه)" />
          <div class="row" style="margin-top: 14px">
            <button class="primary btn-sm" :disabled="busy">ذخیره</button>
            <button type="button" class="ghost btn-sm" @click="editingId = null">انصراف</button>
          </div>
        </form>
      </div>

      <div class="row">
        <button v-if="a.status === 'booked'" class="btn-sm" :disabled="busy" @click="setStatus(a, 'inProgress')">شروع خدمت</button>
        <button v-if="a.status === 'booked' || a.status === 'inProgress'" class="ok-btn btn-sm" :disabled="busy" @click="setStatus(a, 'completed')">انجام شد</button>
        <button v-if="a.status === 'booked'" class="ghost btn-sm" :disabled="busy" @click="startEdit(a)">تغییر زمان</button>
        <button v-if="a.status === 'booked' || a.status === 'inProgress' || a.status === 'pendingPayment'" class="danger btn-sm" :disabled="busy" @click="setStatus(a, 'cancelled')">لغو</button>
      </div>
    </div>

    <Pager v-if="viewMode === 'history'" :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
  </template>
</template>
