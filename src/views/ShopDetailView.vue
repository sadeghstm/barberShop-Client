<script setup>
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api.js';
import { auth } from '../store/auth.js';
import { useAction } from '../composables/useAction.js';
import { money, faNum, dateLong, localInputValue } from '../utils/format.js';
import { roundUpToFiveMinutes, snapToFiveMinutes } from '../utils/jalali.js';
import Msg from '../components/Msg.vue';
import PersianDateTimePicker from '../components/PersianDateTimePicker.vue';

const route = useRoute();
const router = useRouter();
const shopId = route.params.id;
const { error: bookError, notice: bookNotice, busy, run } = useAction();

const shop = ref(null);
const barbers = ref([]);
const loading = ref(true);
const error = ref('');

const selected = ref(null);
const startLocal = ref('');
const pendingAppt = ref(null);
const bookDone = ref(null);

const initialOf = (name) => (name || 'آ').trim().slice(0, 1);

onMounted(async () => {
  try {
    shop.value = (await api.get(`/api/shops/${shopId}`)).shop;
    const list = (await api.get(`/api/shops/${shopId}/barbers`)).items;
    barbers.value = await Promise.all(
      list.map(async (b) => ({
        ...b,
        services: (await api.get(`/api/shops/${shopId}/barbers/${b.id}/services`)).items,
      })),
    );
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
  startLocal.value = localInputValue(roundUpToFiveMinutes(new Date()));
  bookError.value = '';
  bookNotice.value = '';
  bookDone.value = null;
}

const isSelected = (barber, service) =>
  selected.value &&
  selected.value.barber.id === barber.id &&
  selected.value.service.serviceId === service.serviceId;

async function book() {
  if (!startLocal.value) {
    bookError.value = 'تاریخ و ساعت را انتخاب کنید';
    return;
  }
  const normalizedDate = snapToFiveMinutes(startLocal.value);
  if (!normalizedDate) {
    bookError.value = 'تاریخ و ساعت انتخاب‌شده معتبر نیست';
    return;
  }
  const result = await run(() =>
    api.post('/api/appointments', {
      barberId: selected.value.barber.id,
      serviceId: selected.value.service.serviceId,
      start: normalizedDate.toISOString(),
    }),
  );
  if (result?.appointment) {
    const appt = result.appointment;
    if (appt.status === 'pendingPayment') {
      pendingAppt.value = {
        ...appt,
        barberName: selected.value.barber.displayName,
        serviceTitle: selected.value.service.title,
      };
    } else {
      bookDone.value = appt;
    }
    selected.value = null;
  }
}

async function payMock(outcome) {
  if (!pendingAppt.value) return;
  const result = await run(() => api.post(`/api/appointments/${pendingAppt.value.id}/pay`, { outcome }));
  if (!result?.appointment) return;

  if (outcome === 'success') {
    bookDone.value = result.appointment;
    pendingAppt.value = null;
  } else {
    bookError.value = 'پرداخت بیعانه ناموفق شبیه‌سازی شد؛ نوبت لغو و بازه زمانی آزاد شد.';
    pendingAppt.value = null;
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

    <div class="page-head">
      <div>
        <span class="page-kicker">{{ [shop.province, shop.city].filter(Boolean).join(' — ') || 'آرایشگاه' }}</span>
        <h1>{{ shop.name }}</h1>
        <div class="meta-strip">
          <span>{{ shop.address }}</span>
          <span v-if="shop.phone">تلفن: <span class="ltr">{{ shop.phone }}</span></span>
        </div>
      </div>
    </div>

    <Msg :error="bookError" :notice="bookNotice" />

    <!-- Mock Payment Gateway Step -->
    <section v-if="pendingAppt" class="pay-box" style="margin-bottom: 22px">
      <span class="step-tag">درگاه پرداخت آزمایشی (شبیه‌سازی‌شده)</span>
      <h2 style="font-size: 1.25rem; margin-bottom: 4px">پرداخت بیعانه برای قطعی شدن نوبت</h2>
      <p class="muted" style="margin: 0">
        نوبت «{{ pendingAppt.serviceTitle }}» نزد {{ pendingAppt.barberName }} برای <strong>{{ dateLong(pendingAppt.start) }}</strong> ثبت موقت شد.
      </p>

      <div class="pay-summary">
        <span>مبلغ کل خدمت: <strong>{{ money(pendingAppt.price) }}</strong></span>
        <span>مبلغ بیعانه قابل پرداخت: <strong style="color: var(--accent)">{{ money(pendingAppt.depositAmount) }}</strong></span>
      </div>

      <div class="row">
        <button class="ok-btn" :disabled="busy" @click="payMock('success')">پرداخت موفق و قطعی کردن نوبت</button>
        <button class="danger" :disabled="busy" @click="payMock('failure')">شبیه‌سازی پرداخت ناموفق</button>
        <RouterLink to="/appointments" class="btn ghost btn-sm">ادامه پرداخت بعداً در نوبت‌های من</RouterLink>
      </div>
    </section>

    <div v-if="bookDone" class="alert notice">
      <span>
        نوبت شما برای <strong>{{ dateLong(bookDone.start) }}</strong> با موفقیت قطعی شد
        <template v-if="bookDone.paymentRef"> (کد پیگیری: <strong class="ltr">{{ bookDone.paymentRef }}</strong>)</template>.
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
            <div class="barber-name">{{ barber.displayName }}</div>
            <div class="muted" style="font-size: 0.8rem">
              {{ barber.services.length > 0 ? `${faNum(barber.services.length)} خدمت فعال` : 'بدون خدمت فعال' }}
            </div>
          </div>
        </div>
        <span v-if="barber.isOwner" class="badge owner">مالک آرایشگاه</span>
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
              <span v-if="auth.user && service.price != null" class="service-price">{{ money(service.price) }}</span>
              <span v-else class="price-locked">نمایش قیمت پس از ورود</span>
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
            <template v-if="auth.user && selected.service.price != null">{{ money(selected.service.price) }} — </template>
            {{ faNum(selected.service.durationMinutes) }} دقیقه
          </span>
        </div>

        <PersianDateTimePicker v-model="startLocal" />

        <div class="row" style="margin-top: 18px">
          <button class="accent" :disabled="busy">ادامه و ثبت نوبت</button>
          <button type="button" class="ghost" @click="selected = null">انصراف</button>
        </div>
      </form>
    </section>
  </template>
</template>
