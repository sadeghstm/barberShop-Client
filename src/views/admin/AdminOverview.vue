<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '../../api.js';
import { money, faNum, ratingFormatted } from '../../utils/format.js';
import { tehranTodayKey, addDaysToDayKey, formatJalaliShort } from '../../utils/jalali.js';
import { diffDaysInclusive } from '../../utils/phase6.js';
import Msg from '../../components/Msg.vue';
import JalaliDatePicker from '../../components/JalaliDatePicker.vue';

const mode = ref('range'); // 'day' | 'range'
const today = tehranTodayKey();
const singleDate = ref(today);
const fromDate = ref(addDaysToDayKey(today, -29));
const toDate = ref(today);

const loading = ref(true);
const error = ref('');
const overview = ref(null);

const activePreset = ref('30d');

const rangeDays = computed(() =>
  mode.value === 'day' ? 1 : diffDaysInclusive(fromDate.value, toDate.value),
);

const invalidRange = computed(() => {
  if (mode.value !== 'range') return false;
  if (!fromDate.value || !toDate.value) return true;
  if (fromDate.value > toDate.value) return true;
  return rangeDays.value > 90;
});

async function loadOverview() {
  if (invalidRange.value) {
    error.value =
      rangeDays.value > 90
        ? 'بازه زمانی گزارش نمای کلی حداکثر ۹۰ روز می‌تواند باشد.'
        : 'بازه تاریخ انتخاب‌شده معتبر نیست.';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const qs = new URLSearchParams();
    if (mode.value === 'day') {
      qs.set('date', singleDate.value);
    } else {
      qs.set('from', fromDate.value);
      qs.set('to', toDate.value);
    }
    const data = await api.get(`/api/admin/overview?${qs}`);
    overview.value = data;
  } catch (err) {
    error.value = err.message || 'خطا در دریافت آمار نمای کلی پلتفرم';
  } finally {
    loading.value = false;
  }
}

function applyPreset(preset) {
  activePreset.value = preset;
  const now = tehranTodayKey();
  if (preset === 'today') {
    mode.value = 'day';
    singleDate.value = now;
  } else if (preset === '7d') {
    mode.value = 'range';
    fromDate.value = addDaysToDayKey(now, -6);
    toDate.value = now;
  } else if (preset === '30d') {
    mode.value = 'range';
    fromDate.value = addDaysToDayKey(now, -29);
    toDate.value = now;
  } else if (preset === '90d') {
    mode.value = 'range';
    fromDate.value = addDaysToDayKey(now, -89);
    toDate.value = now;
  }
  loadOverview();
}

const rangeLabel = computed(() => {
  const r = overview.value?.range;
  if (!r?.from) return '';
  if (!r.to || r.from === r.to) return formatJalaliShort(r.from);
  return `${formatJalaliShort(r.from)} تا ${formatJalaliShort(r.to)}`;
});

onMounted(loadOverview);
</script>

<template>
  <!-- Filter Toolbar -->
  <section class="card">
    <div class="row between" style="margin-bottom: 14px; flex-wrap: wrap">
      <div>
        <strong>نمای کلی عملکرد پلتفرم</strong>
        <p class="muted" style="margin: 4px 0 0; font-size: 0.85rem">
          آمار تجمیعی آرایشگاه‌ها، کاربران، نوبت‌ها و گردش مالی کل سامانه
          <template v-if="rangeLabel"> — بازه: <strong>{{ rangeLabel }}</strong></template>
        </p>
      </div>

      <div class="row" style="gap: 6px">
        <button type="button" class="btn-sm" :class="{ primary: activePreset === 'today' }" @click="applyPreset('today')">امروز</button>
        <button type="button" class="btn-sm" :class="{ primary: activePreset === '7d' }" @click="applyPreset('7d')">۷ روز اخیر</button>
        <button type="button" class="btn-sm" :class="{ primary: activePreset === '30d' }" @click="applyPreset('30d')">۳۰ روز اخیر</button>
        <button type="button" class="btn-sm" :class="{ primary: activePreset === '90d' }" @click="applyPreset('90d')">۹۰ روز اخیر</button>
      </div>
    </div>

    <div class="overview-filter-grid" :class="{ 'single-day': mode === 'day' }">
      <div class="field">
        <label>حالت فیلتر</label>
        <div class="mode-switch">
          <button type="button" :class="{ active: mode === 'day' }" @click="mode = 'day'; activePreset = ''">تک‌روز</button>
          <button type="button" :class="{ active: mode === 'range' }" @click="mode = 'range'; activePreset = ''">بازه تاریخ</button>
        </div>
      </div>

      <div v-if="mode === 'day'" class="field">
        <label>تاریخ گزارش</label>
        <JalaliDatePicker v-model="singleDate" />
      </div>

      <template v-else>
        <div class="field">
          <label>از تاریخ</label>
          <JalaliDatePicker v-model="fromDate" />
        </div>
        <div class="field">
          <label>تا تاریخ (حداکثر ۹۰ روز)</label>
          <JalaliDatePicker v-model="toDate" :min-date="fromDate" />
        </div>
      </template>

      <div class="field">
        <button type="button" class="btn primary" style="white-space: nowrap" :disabled="loading" @click="activePreset = ''; loadOverview()">
          اعمال فیلتر
        </button>
      </div>
    </div>
  </section>

  <Msg :error="error" />

  <div v-if="loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال محاسبه آمار کلان پلتفرم...</span>
  </div>

  <template v-else-if="overview">
    <!-- 1. Macro Totals Grid -->
    <section class="overview-macro-grid">
      <div class="kpi-card primary-kpi">
        <span class="kpi-label">کل مبالغ وصول‌شده</span>
        <span class="kpi-value">{{ money(overview.revenue?.totalCollected ?? 0) }}</span>
        <span class="kpi-sub">جمع نقدی و آنلاین پس از کسر استردادها</span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">آرایشگاه‌های فعال</span>
        <span class="kpi-value">{{ faNum(overview.totals?.shops?.active ?? 0) }}</span>
        <span class="kpi-sub">
          از مجموع {{ faNum(overview.totals?.shops?.total ?? 0) }} ({{ faNum(overview.totals?.shops?.inactive ?? 0) }} غیرفعال)
        </span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">آرایشگران فعال</span>
        <span class="kpi-value">{{ faNum(overview.totals?.barbers?.active ?? 0) }}</span>
        <span class="kpi-sub">از مجموع {{ faNum(overview.totals?.barbers?.total ?? 0) }} آرایشگر ثبت‌شده</span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">کاربران فعال</span>
        <span class="kpi-value">{{ faNum(overview.totals?.users?.active ?? 0) }}</span>
        <span class="kpi-sub">از مجموع {{ faNum(overview.totals?.users?.total ?? 0) }} حساب کاربری</span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">میانگین امتیاز پلتفرم</span>
        <span class="kpi-value">{{ ratingFormatted(overview.totals?.reviews?.averageRating ?? 0) }} ★</span>
        <span class="kpi-sub">بر اساس {{ faNum(overview.totals?.reviews?.total ?? 0) }} نظر ثبت‌شده</span>
      </div>
    </section>

    <!-- 2. Revenue Breakdown -->
    <section class="card">
      <h2 class="card-title">جزئیات گردش مالی در بازه انتخابی</h2>
      <div class="overview-revenue-grid">
        <div class="kpi-card">
          <span class="kpi-label">ارزش کل خدمات تکمیل‌شده</span>
          <span class="kpi-value kpi-ok">{{ money(overview.revenue?.grossCompleted ?? 0) }}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">بیعانه‌های پرداخت‌شده</span>
          <span class="kpi-value">{{ money(overview.revenue?.depositsPaid ?? 0) }}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">پرداخت‌های حضوری</span>
          <span class="kpi-value">{{ money(overview.revenue?.paidInPerson ?? 0) }}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">بیعانه‌های ضبط‌شده</span>
          <span class="kpi-value kpi-warn">{{ money(overview.revenue?.forfeitedDeposits ?? 0) }}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">بیعانه‌های مستردشده</span>
          <span class="kpi-value">{{ money(overview.revenue?.refundedDeposits ?? 0) }}</span>
        </div>
      </div>
    </section>

    <!-- 3. Appointment Status Counts Strip -->
    <section class="card">
      <h2 class="card-title">
        <span>آمار وضعیت نوبت‌ها</span>
        <span class="badge owner">مجموع: {{ faNum(overview.counts?.total ?? 0) }} نوبت</span>
      </h2>
      <div class="counts-strip">
        <div class="count-stat-box">
          <span class="muted">تکمیل شده</span>
          <strong>{{ faNum(overview.counts?.completed ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">تایید شده</span>
          <strong>{{ faNum(overview.counts?.confirmed ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">حاضر شده</span>
          <strong>{{ faNum(overview.counts?.arrived ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">در حال انجام</span>
          <strong>{{ faNum(overview.counts?.inProgress ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">رزرو موقت</span>
          <strong>{{ faNum(overview.counts?.held ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">لغو شده</span>
          <strong>{{ faNum(overview.counts?.cancelled ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">منقضی شده</span>
          <strong>{{ faNum(overview.counts?.expired ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">عدم حضور</span>
          <strong>{{ faNum(overview.counts?.noShow ?? 0) }}</strong>
        </div>
      </div>
    </section>

    <!-- 4. Top 5 Performing Shops Table -->
    <section class="card">
      <div class="card-title">
        <span>۵ آرایشگاه برتر در بازه انتخابی</span>
        <RouterLink to="/admin/shops" class="btn btn-sm">مدیریت همه آرایشگاه‌ها ←</RouterLink>
      </div>

      <div v-if="!overview.topShops?.length" class="empty-state">
        <p style="margin: 0">در این بازه زمانی داده‌ای برای رتبه‌بندی آرایشگاه‌ها ثبت نشده است.</p>
      </div>

      <div v-else class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>رتبه</th>
              <th>نام آرایشگاه</th>
              <th>شهر</th>
              <th>تکمیل‌شده / کل نوبت‌ها</th>
              <th>ارزش خدمات تکمیل‌شده</th>
              <th>کل وصولی</th>
              <th style="text-align: end">دسترسی سریع</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(s, idx) in overview.topShops" :key="s.shopId">
              <td><span class="badge owner">{{ faNum(idx + 1) }}</span></td>
              <td><strong>{{ s.shopName }}</strong></td>
              <td class="muted">{{ s.city || '—' }}</td>
              <td>{{ faNum(s.completedCount ?? 0) }} / {{ faNum(s.totalAppointments ?? 0) }}</td>
              <td>{{ money(s.grossCompleted ?? 0) }}</td>
              <td><strong>{{ money(s.totalCollected ?? 0) }}</strong></td>
              <td style="text-align: end">
                <div class="row" style="justify-content: flex-end; gap: 6px; flex-wrap: nowrap">
                  <RouterLink :to="`/admin/reports?shopId=${s.shopId}`" class="btn btn-sm">گزارش مالی</RouterLink>
                  <RouterLink :to="`/shop/${s.shopId}/panel`" class="btn btn-sm">پنل سالن</RouterLink>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </template>
</template>
