<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import { faNum, money } from '../../utils/format.js';
import { tehranTodayKey, addDaysToDayKey, formatJalaliShort, formatJalaliFull } from '../../utils/jalali.js';
import JalaliDatePicker from '../../components/JalaliDatePicker.vue';
import Msg from '../../components/Msg.vue';

const props = defineProps({
  shopId: {
    type: [String, Number],
    default: '',
  },
});

const route = useRoute();
const resolvedShopId = computed(() => String(props.shopId || route.params.shopId || ''));

const { error, busy, run } = useAction();

const todayKey = tehranTodayKey();
const rangeMode = ref('range'); // 'day' | 'range'
const singleDate = ref(todayKey);
const fromDate = ref(addDaysToDayKey(todayKey, -29));
const toDate = ref(todayKey);
const selectedBarberId = ref('');

const barbers = ref([]);
const report = ref(null);
const validationError = ref('');

function diffDaysInclusive(startKey, endKey) {
  if (!startKey || !endKey) return 0;
  const s = new Date(`${startKey}T12:00:00Z`).getTime();
  const e = new Date(`${endKey}T12:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return Math.round((e - s) / 86400000) + 1;
}

const spanDays = computed(() =>
  rangeMode.value === 'day' ? 1 : diffDaysInclusive(fromDate.value, toDate.value),
);

const loadBarbers = async () => {
  if (!resolvedShopId.value) return;
  try {
    const data = await api.get(`/api/shops/${resolvedShopId.value}/barbers?includeInactive=true`);
    barbers.value = data.items || [];
  } catch {
    barbers.value = [];
  }
};

const loadReport = async () => {
  validationError.value = '';
  if (!resolvedShopId.value) {
    report.value = null;
    return;
  }

  const qs = new URLSearchParams();
  if (rangeMode.value === 'day') {
    if (!singleDate.value) {
      validationError.value = 'لطفاً تاریخ گزارش را انتخاب کنید.';
      return;
    }
    qs.set('date', singleDate.value);
  } else {
    if (!fromDate.value || !toDate.value) {
      validationError.value = 'لطفاً تاریخ شروع و پایان بازه را مشخص کنید.';
      return;
    }
    if (fromDate.value > toDate.value) {
      validationError.value = 'تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.';
      return;
    }
    if (spanDays.value > 90) {
      validationError.value = 'بازه گزارش مالی حداکثر می‌تواند ۹۰ روز باشد.';
      return;
    }
    qs.set('from', fromDate.value);
    qs.set('to', toDate.value);
  }

  if (selectedBarberId.value) {
    qs.set('barberId', selectedBarberId.value);
  }

  report.value = await api.get(`/api/shops/${resolvedShopId.value}/reports/summary?${qs}`);
};

const reloadAll = async () => {
  await loadBarbers();
  await run(loadReport);
};

onMounted(reloadAll);
watch(resolvedShopId, () => {
  selectedBarberId.value = '';
  reloadAll();
});

function setQuickRange(daysBack) {
  rangeMode.value = daysBack === 0 ? 'day' : 'range';
  if (daysBack === 0) {
    singleDate.value = todayKey;
  } else {
    fromDate.value = addDaysToDayKey(todayKey, -daysBack);
    toDate.value = todayKey;
  }
  run(loadReport);
}

const totals = computed(() => report.value?.totals || {});
const counts = computed(() => report.value?.counts || {});
const byBarber = computed(() => report.value?.byBarber || []);
const byService = computed(() => report.value?.byService || []);

const activePeriodText = computed(() => {
  if (!report.value) return '';
  if (report.value.from && report.value.to && report.value.from !== report.value.to) {
    return `از ${formatJalaliShort(report.value.from)} تا ${formatJalaliShort(report.value.to)}`;
  }
  const single = report.value.from || report.value.date || singleDate.value;
  return formatJalaliFull(single);
});
</script>

<template>
  <Msg :error="validationError || error" />

  <div class="card">
    <div class="card-title">
      <div>
        <span>گزارش مالی و عملکرد آرایشگاه</span>
        <p v-if="activePeriodText" class="muted" style="margin: 4px 0 0; font-weight: 400">
          بازه گزارش: <strong>{{ activePeriodText }}</strong>
          <template v-if="rangeMode === 'range'"> ({{ faNum(Math.max(1, spanDays)) }} روز)</template>
        </p>
      </div>

      <div class="mode-switch" role="group" aria-label="حالت انتخاب تاریخ">
        <button
          type="button"
          :class="{ active: rangeMode === 'day' }"
          @click="rangeMode = 'day'"
        >
          تک‌روز
        </button>
        <button
          type="button"
          :class="{ active: rangeMode === 'range' }"
          @click="rangeMode = 'range'"
        >
          بازه تاریخی (تا ۹۰ روز)
        </button>
      </div>
    </div>

    <!-- Quick Presets -->
    <div class="row" style="margin-bottom: 16px">
      <button type="button" class="city-chip" @click="setQuickRange(0)">امروز</button>
      <button type="button" class="city-chip" @click="setQuickRange(6)">۷ روز اخیر</button>
      <button type="button" class="city-chip" @click="setQuickRange(29)">۳۰ روز اخیر</button>
      <button type="button" class="city-chip" @click="setQuickRange(89)">۹۰ روز اخیر</button>
    </div>

    <!-- Filter Controls -->
    <form class="report-filters-grid" @submit.prevent="run(loadReport)">
      <div v-if="rangeMode === 'day'" class="field">
        <label>تاریخ گزارش</label>
        <JalaliDatePicker v-model="singleDate" />
      </div>

      <template v-else>
        <div class="field">
          <label>از تاریخ</label>
          <JalaliDatePicker v-model="fromDate" :max-date="toDate || todayKey" />
        </div>
        <div class="field">
          <label>تا تاریخ</label>
          <JalaliDatePicker v-model="toDate" :min-date="fromDate" />
        </div>
      </template>

      <div class="field">
        <label>آرایشگر (اختیاری)</label>
        <select v-model="selectedBarberId">
          <option value="">همه آرایشگران</option>
          <option v-for="b in barbers" :key="b.id" :value="b.id">
            {{ b.displayName }}{{ b.isActive ? '' : ' (غیرفعال)' }}
          </option>
        </select>
      </div>

      <div class="field report-submit-col">
        <button type="submit" class="primary" :disabled="busy">
          {{ busy ? 'در حال دریافت...' : 'نمایش گزارش' }}
        </button>
      </div>
    </form>
  </div>

  <div v-if="busy && !report" class="loading-state">
    <span class="spinner"></span>
    <span>در حال محاسبه گزارش مالی...</span>
  </div>

  <template v-else-if="report">
    <!-- Financial KPIs -->
    <div class="kpi-grid">
      <div class="kpi-card primary-kpi">
        <span class="kpi-label">خالص دریافتی کل</span>
        <strong class="kpi-value">{{ money(totals.totalCollected ?? 0) }}</strong>
        <span class="kpi-sub">مجموع بیعانه‌های ضبط‌شده، تسویه حضوری و پرداخت‌ها</span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">فروش ناخالص نوبت‌های تکمیل‌شده</span>
        <strong class="kpi-value">{{ money(totals.grossCompleted ?? 0) }}</strong>
        <span class="kpi-sub">جمع مبلغ نهایی خدمات انجام‌شده</span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">دریافتی حضوری در محل</span>
        <strong class="kpi-value">{{ money(totals.paidInPerson ?? 0) }}</strong>
        <span class="kpi-sub">مانده تسویه‌شده هنگام اتمام نوبت</span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">بیعانه‌های پرداخت‌شده</span>
        <strong class="kpi-value">{{ money(totals.depositsPaid ?? 0) }}</strong>
        <span class="kpi-sub">کل بیعانه دریافتی از درگاه و کیف پول</span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">بیعانه ضبط‌شده (لغو دیرهنگام / عدم حضور)</span>
        <strong class="kpi-value kpi-ok">{{ money(totals.forfeitedDeposits ?? 0) }}</strong>
        <span class="kpi-sub">سهم باقی‌مانده نزد آرایشگاه</span>
      </div>

      <div class="kpi-card">
        <span class="kpi-label">بیعانه‌های مستردشده</span>
        <strong class="kpi-value kpi-warn">{{ money(totals.refundedDeposits ?? 0) }}</strong>
        <span class="kpi-sub">بازگشت‌داده‌شده به مشتری</span>
      </div>
    </div>

    <!-- Counts Summary -->
    <div class="card">
      <h2 class="card-title">
        <span>آمار وضعیت نوبت‌ها</span>
        <span class="muted" style="font-weight: 400">مجموع {{ faNum(counts.total ?? 0) }} نوبت</span>
      </h2>

      <div class="counts-strip">
        <div class="count-stat-box">
          <span class="muted">تکمیل‌شده</span>
          <strong style="color: var(--ok)">{{ faNum(counts.completed ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">تاییدشده</span>
          <strong style="color: var(--info)">{{ faNum(counts.confirmed ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">حاضر / در حال انجام</span>
          <strong>{{ faNum((counts.arrived ?? 0) + (counts.inProgress ?? 0)) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">رزرو موقت</span>
          <strong style="color: var(--warn)">{{ faNum(counts.held ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">عدم حضور</span>
          <strong style="color: var(--bad)">{{ faNum(counts.noShow ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">لغو شده</span>
          <strong style="color: var(--bad)">{{ faNum(counts.cancelled ?? 0) }}</strong>
        </div>
        <div class="count-stat-box">
          <span class="muted">منقضی شده</span>
          <strong class="muted">{{ faNum(counts.expired ?? 0) }}</strong>
        </div>
      </div>
    </div>

    <!-- Breakdown By Barber -->
    <div class="card">
      <h2 class="card-title">عملکرد به تفکیک آرایشگر</h2>
      <div v-if="!byBarber.length" class="empty-state">
        <p style="margin: 0">در این بازه آماری برای آرایشگران ثبت نشده است.</p>
      </div>
      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>آرایشگر</th>
              <th>نوبت تکمیل‌شده</th>
              <th>عدم حضور</th>
              <th>لغو شده</th>
              <th>فروش ناخالص</th>
              <th>دریافت حضوری</th>
              <th>بیعانه‌ها</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in byBarber" :key="row.barberId || row.barberName">
              <td><strong>{{ row.barberName || '—' }}</strong></td>
              <td><strong style="color: var(--ok)">{{ faNum(row.completedCount ?? 0) }}</strong></td>
              <td>{{ faNum(row.noShowCount ?? 0) }}</td>
              <td>{{ faNum(row.cancelledCount ?? 0) }}</td>
              <td><strong>{{ money(row.grossRevenue ?? 0) }}</strong></td>
              <td>{{ money(row.paidInPerson ?? 0) }}</td>
              <td>{{ money(row.depositsCollected ?? 0) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Breakdown By Service -->
    <div class="card">
      <h2 class="card-title">فروش به تفکیک خدمت</h2>
      <div v-if="!byService.length" class="empty-state">
        <p style="margin: 0">در این بازه خدمتی تکمیل نشده است.</p>
      </div>
      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>عنوان خدمت</th>
              <th>تعداد انجام‌شده</th>
              <th>فروش ناخالص</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in byService" :key="row.serviceId || row.serviceTitle">
              <td><strong>{{ row.serviceTitle || '—' }}</strong></td>
              <td>{{ faNum(row.completedCount ?? 0) }}</td>
              <td><strong>{{ money(row.grossRevenue ?? 0) }}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </template>
</template>
