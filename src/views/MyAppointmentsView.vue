<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '../api.js';
import { useAction } from '../composables/useAction.js';
import { money, dateLong, localInputValue, STATUS_TEXT, PAYMENT_TEXT } from '../utils/format.js';
import { snapToFiveMinutes } from '../utils/jalali.js';
import Msg from '../components/Msg.vue';
import PersianDateTimePicker from '../components/PersianDateTimePicker.vue';

const items = ref([]);
const loading = ref(true);
const { error, notice, busy, run } = useAction();

const editingId = ref(null);
const editStart = ref('');

const load = async () => {
  items.value = (await api.get('/api/appointments')).items;
};

onMounted(async () => {
  await run(load);
  loading.value = false;
});

const pendingPay = computed(() => items.value.filter((a) => a.status === 'pendingPayment'));
const upcoming = computed(() =>
  items.value.filter((a) => (a.status === 'booked' || a.status === 'inProgress') && new Date(a.end) > new Date()),
);
const history = computed(() =>
  items.value.filter((a) => a.status !== 'pendingPayment' && !upcoming.value.includes(a)),
);

async function pay(a, outcome) {
  const msg = outcome === 'success' ? 'بیعانه پرداخت شد و نوبت قطعی گردید' : 'پرداخت ناموفق ثبت و نوبت لغو شد';
  if (await run(() => api.post(`/api/appointments/${a.id}/pay`, { outcome }), msg)) {
    const savedNotice = notice.value;
    await run(load);
    notice.value = savedNotice;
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
    'زمان نوبت با موفقیت ویرایش شد',
  );
  if (ok) {
    editingId.value = null;
    const savedNotice = notice.value;
    await run(load);
    notice.value = savedNotice;
  }
}

async function cancel(a) {
  if (!window.confirm('این نوبت لغو شود؟')) return;
  if (await run(() => api.patch(`/api/appointments/${a.id}/cancel`), 'نوبت لغو شد')) {
    const savedNotice = notice.value;
    await run(load);
    notice.value = savedNotice;
  }
}
</script>

<template>
  <div class="page-head">
    <div>
      <span class="page-kicker">دفترچه نوبت‌ها و تاریخچه</span>
      <h1>نوبت‌های من</h1>
    </div>
    <RouterLink to="/" class="btn btn-sm">رزرو نوبت جدید</RouterLink>
  </div>

  <div v-if="loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال بارگذاری نوبت‌ها...</span>
  </div>

  <template v-else>
    <Msg :error="error" :notice="notice" />

    <div v-if="items.length === 0" class="empty-state">
      <p>هنوز نوبتی ثبت نکرده‌اید.</p>
      <RouterLink to="/" class="btn primary btn-sm">مشاهده فهرست آرایشگاه‌ها</RouterLink>
    </div>

    <!-- Pending Payment -->
    <template v-if="pendingPay.length">
      <h3>در انتظار پرداخت بیعانه</h3>
      <article v-for="a in pendingPay" :key="a.id" class="ticket pending-ticket">
        <div class="ticket-top">
          <div>
            <div class="ticket-title">{{ a.serviceTitle }}</div>
            <div class="ticket-date">{{ dateLong(a.start) }}</div>
          </div>
          <span class="badge" :class="a.status">{{ STATUS_TEXT[a.status] }}</span>
        </div>

        <div class="muted">
          <RouterLink :to="`/shops/${a.shopId}`" style="font-weight: 500">{{ a.shopName }}</RouterLink>
          <span> — آرایشگر: {{ a.barberName }} — مبلغ کل: {{ money(a.price) }} — بیعانه: <strong>{{ money(a.depositAmount) }}</strong></span>
        </div>

        <div class="ticket-foot">
          <div class="row">
            <button class="ok-btn btn-sm" :disabled="busy" @click="pay(a, 'success')">پرداخت موفق (ماک)</button>
            <button class="btn-sm" :disabled="busy" @click="pay(a, 'failure')">شبیه‌سازی شکست پرداخت</button>
          </div>
          <button class="danger btn-sm" :disabled="busy" @click="cancel(a)">انصراف</button>
        </div>
      </article>
    </template>

    <!-- Upcoming -->
    <template v-if="upcoming.length">
      <h3>نوبت‌های پیش رو</h3>
      <article v-for="a in upcoming" :key="a.id" class="ticket">
        <div class="ticket-top">
          <div>
            <div class="ticket-title">{{ a.serviceTitle }}</div>
            <div class="ticket-date">{{ dateLong(a.start) }}</div>
          </div>
          <div class="row" style="gap: 6px">
            <span class="badge" :class="a.paymentStatus">{{ PAYMENT_TEXT[a.paymentStatus] ?? a.paymentStatus }}</span>
            <span class="badge" :class="a.status">{{ STATUS_TEXT[a.status] ?? a.status }}</span>
          </div>
        </div>

        <div class="muted">
          <RouterLink :to="`/shops/${a.shopId}`" style="font-weight: 500">{{ a.shopName }}</RouterLink>
          <span> — آرایشگر: {{ a.barberName }}</span>
          <span v-if="a.paymentRef"> — کد پیگیری: <span class="ltr">{{ a.paymentRef }}</span></span>
        </div>

        <form v-if="editingId === a.id" class="inline-editor" @submit.prevent="saveEdit(a)">
          <PersianDateTimePicker v-model="editStart" label="انتخاب زمان جدید نوبت (مضرب ۵ دقیقه)" />
          <div class="row" style="margin-top: 16px">
            <button class="primary btn-sm" :disabled="busy">ذخیره زمان جدید</button>
            <button type="button" class="ghost btn-sm" @click="editingId = null">انصراف</button>
          </div>
        </form>

        <div class="ticket-foot">
          <strong style="font-size: 0.94rem">{{ money(a.price) }}</strong>
          <div v-if="a.status === 'booked'" class="row">
            <button class="btn-sm" :disabled="busy" @click="startEdit(a)">تغییر زمان</button>
            <button class="danger btn-sm" :disabled="busy" @click="cancel(a)">لغو نوبت</button>
          </div>
        </div>
      </article>
    </template>

    <!-- History -->
    <template v-if="history.length">
      <h3>تاریخچه نوبت‌ها</h3>
      <article v-for="a in history" :key="a.id" class="ticket muted-ticket">
        <div class="ticket-top">
          <div>
            <div class="ticket-title">{{ a.serviceTitle }}</div>
            <div class="muted">{{ dateLong(a.start) }}</div>
          </div>
          <div class="row" style="gap: 6px">
            <span v-if="a.paymentStatus" class="badge" :class="a.paymentStatus">{{ PAYMENT_TEXT[a.paymentStatus] ?? a.paymentStatus }}</span>
            <span class="badge" :class="a.status">{{ STATUS_TEXT[a.status] ?? a.status }}</span>
          </div>
        </div>

        <div class="muted">
          {{ a.shopName }} — {{ a.barberName }} — {{ money(a.price) }}
          <span v-if="a.paymentRef"> — کد پیگیری: <span class="ltr">{{ a.paymentRef }}</span></span>
        </div>
      </article>
    </template>
  </template>
</template>
