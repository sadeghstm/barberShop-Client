<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import { WEEKDAYS, faDigits, tehranTodayKey, formatJalaliFull } from '../../utils/jalali.js';
import Msg from '../../components/Msg.vue';
import LocationPicker from '../../components/LocationPicker.vue';
import JalaliDatePicker from '../../components/JalaliDatePicker.vue';
import BlockerModal from '../../components/BlockerModal.vue';

const route = useRoute();
const base = computed(() => `/api/shops/${route.params.shopId}`);
const { error, notice, busy, run } = useAction();

const blocker = ref({
  open: false,
  title: '',
  message: '',
  details: null,
});

const form = ref({
  name: '',
  province: '',
  city: '',
  address: '',
  phone: '',
  priceVisibility: 'loggedInOnly',
});

// Generate 15-minute time options from 06:00 to 23:45 plus 23:55 (all multiples of 5 minutes)
const TIME_OPTIONS = computed(() => {
  const list = [];
  for (let h = 6; h <= 23; h += 1) {
    for (const m of [0, 15, 30, 45]) {
      const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      list.push({ value, label: faDigits(value) });
    }
  }
  list.push({ value: '23:55', label: faDigits('23:55') });
  return list;
});

function defaultWorkingHours() {
  return WEEKDAYS.map((w) => ({
    day: w.key,
    label: w.label,
    isOpen: w.key !== 'fri',
    intervals:
      w.key === 'fri'
        ? []
        : [
            { start: '09:00', end: '13:30' },
            { start: '15:30', end: '21:00' },
          ],
  }));
}

const workingHours = ref(defaultWorkingHours());
const holidays = ref([]);
const newHolidayDate = ref(tehranTodayKey());
const newHolidayReason = ref('');

function normalizeLoadedWorkingHours(rawList) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return defaultWorkingHours();
  }
  return WEEKDAYS.map((w) => {
    const found = rawList.find((r) => (r.day || r.weekday || r.key) === w.key);
    if (!found) {
      return {
        day: w.key,
        label: w.label,
        isOpen: false,
        intervals: [],
      };
    }
    const rawIntervals = Array.isArray(found.intervals)
      ? found.intervals.filter((iv) => iv?.start && iv?.end).slice(0, 2)
      : [];
    const isOpen =
      found.isOpen !== undefined
        ? Boolean(found.isOpen) && rawIntervals.length > 0
        : found.closed !== undefined
          ? !found.closed && rawIntervals.length > 0
          : rawIntervals.length > 0;
    return {
      day: w.key,
      label: w.label,
      isOpen,
      intervals: isOpen
        ? rawIntervals.map((iv) => ({ start: iv.start, end: iv.end }))
        : [{ start: '09:00', end: '21:00' }],
    };
  });
}

function normalizeLoadedHolidays(rawHolidays) {
  if (!Array.isArray(rawHolidays)) return [];
  return rawHolidays
    .map((h) => {
      if (typeof h === 'string') return { date: h.slice(0, 10), reason: '' };
      if (h && typeof h === 'object' && h.date) {
        return { date: String(h.date).slice(0, 10), reason: h.reason || '' };
      }
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));
}

onMounted(() =>
  run(async () => {
    const { shop } = await api.get(base.value);
    form.value = {
      name: shop.name || '',
      province: shop.province || '',
      city: shop.city || '',
      address: shop.address || '',
      phone: shop.phone || '',
      priceVisibility: shop.priceVisibility === 'public' ? 'public' : 'loggedInOnly',
    };
    workingHours.value = normalizeLoadedWorkingHours(shop.workingHours);
    holidays.value = normalizeLoadedHolidays(shop.holidays);
  }),
);

function toggleDayOpen(dayRow, openState) {
  dayRow.isOpen = openState;
  if (openState && (!dayRow.intervals || dayRow.intervals.length === 0)) {
    dayRow.intervals = [{ start: '09:00', end: '21:00' }];
  }
}

function addSecondShift(dayRow) {
  if (dayRow.intervals.length >= 2) return;
  dayRow.intervals[0].end = '13:30';
  dayRow.intervals.push({ start: '15:30', end: '21:00' });
}

function removeSecondShift(dayRow) {
  if (dayRow.intervals.length <= 1) return;
  dayRow.intervals.splice(1, 1);
}

function copySaturdayToWorkdays() {
  const sat = workingHours.value.find((d) => d.day === 'sat');
  if (!sat) return;
  for (const row of workingHours.value) {
    if (row.day === 'sat' || row.day === 'fri') continue;
    row.isOpen = sat.isOpen;
    row.intervals = sat.intervals.map((iv) => ({ start: iv.start, end: iv.end }));
  }
  notice.value = 'ساعت کاری شنبه برای روزهای یکشنبه تا پنج‌شنبه کپی شد؛ برای ثبت نهایی دکمه ذخیره را بزنید.';
}

function addHoliday() {
  const d = (newHolidayDate.value || '').slice(0, 10);
  if (!d) return;
  const reason = newHolidayReason.value.trim();
  const existingIdx = holidays.value.findIndex((h) => h.date === d);
  if (existingIdx >= 0) {
    holidays.value[existingIdx].reason = reason;
  } else {
    holidays.value.push({ date: d, reason });
    holidays.value.sort((a, b) => a.date.localeCompare(b.date));
  }
  newHolidayReason.value = '';
}

function removeHoliday(dateKey) {
  holidays.value = holidays.value.filter((h) => h.date !== dateKey);
}

function buildPayload() {
  return {
    name: form.value.name,
    province: form.value.province,
    city: form.value.city,
    address: form.value.address,
    phone: form.value.phone,
    priceVisibility: form.value.priceVisibility,
    workingHours: workingHours.value.map((d) => ({
      day: d.day,
      isOpen: Boolean(d.isOpen),
      intervals: d.isOpen ? d.intervals.map((iv) => ({ start: iv.start, end: iv.end })) : [],
    })),
    holidays: holidays.value.map((h) => ({
      date: h.date,
      reason: h.reason || undefined,
    })),
  };
}

const saveAll = (extra = {}) =>
  run(
    async () => {
      const payload = { ...buildPayload(), ...extra };
      try {
        const res = await api.patch(base.value, payload);
        blocker.value.open = false;
        if (res?.shop) {
          workingHours.value = normalizeLoadedWorkingHours(res.shop.workingHours ?? payload.workingHours);
          holidays.value = normalizeLoadedHolidays(res.shop.holidays ?? payload.holidays);
        }
        return res || true;
      } catch (err) {
        if (err.code === 'HAS_UPCOMING_APPOINTMENTS') {
          blocker.value = {
            open: true,
            title: 'تداخل تغییر ساعات کاری یا تعطیلات با نوبت‌های آینده',
            message: err.message,
            details: err.details || {},
          };
          return undefined;
        }
        throw err;
      }
    },
    extra.forceCancel
      ? 'نوبت‌های متداخل لغو شد و تنظیمات آرایشگاه با موفقیت ذخیره گردید'
      : 'تنظیمات و مشخصات آرایشگاه با موفقیت ذخیره شد',
  );

function confirmForceSave({ cancelReason }) {
  saveAll({ forceCancel: true, cancelReason });
}
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <form @submit.prevent="saveAll()">
    <!-- 1. مشخصات پایه آرایشگاه -->
    <section class="card">
      <h2 class="card-title">
        <span>۱. مشخصات پایه آرایشگاه</span>
        <span class="muted" style="font-size: 0.82rem; font-weight: 400">اطلاعات عمومی و آدرس سالن</span>
      </h2>
      <div class="form-grid">
        <div class="field">
          <label>نام آرایشگاه</label>
          <input v-model="form.name" required />
        </div>
        <div class="field">
          <label>تلفن تماس</label>
          <input v-model="form.phone" class="ltr" placeholder="۰۲۱..." />
        </div>
        <div class="span-2">
          <LocationPicker v-model:province="form.province" v-model:city="form.city" />
        </div>
        <div class="field span-2">
          <label>آدرس کامل</label>
          <input v-model="form.address" placeholder="خیابان، کوچه، پلاک..." />
        </div>
      </div>
    </section>

    <!-- 2. سیاست نمایش قیمت خدمات -->
    <section class="card">
      <h2 class="card-title">
        <span>۲. سیاست نمایش قیمت خدمات</span>
        <span class="muted" style="font-size: 0.82rem; font-weight: 400">تعیین دسترسی بازدیدکنندگان مهمان به تعرفه‌ها</span>
      </h2>

      <div class="price-policy-grid">
        <label
          class="policy-option"
          :class="{ selected: form.priceVisibility === 'loggedInOnly' }"
        >
          <input
            v-model="form.priceVisibility"
            type="radio"
            name="priceVisibility"
            value="loggedInOnly"
          />
          <div>
            <div class="policy-title">فقط برای کاربران واردشده (پیش‌فرض)</div>
            <div class="muted">
              بازدیدکنندگان مهمان به جای قیمت، نشان «برای مشاهده قیمت وارد شوید» را می‌بینند و پس از ورود، تعرفه نمایش داده می‌شود.
            </div>
          </div>
        </label>

        <label
          class="policy-option"
          :class="{ selected: form.priceVisibility === 'public' }"
        >
          <input
            v-model="form.priceVisibility"
            type="radio"
            name="priceVisibility"
            value="public"
          />
          <div>
            <div class="policy-title">نمایش قیمت برای همه بازدیدکنندگان</div>
            <div class="muted">
              قیمت تمامی خدمات آرایشگران برای همه کاربران (حتی بدون ورود به حساب کاربری) قابل مشاهده خواهد بود.
            </div>
          </div>
        </label>
      </div>
    </section>

    <!-- 3. ساعت کاری هفتگی -->
    <section class="card">
      <div class="card-title">
        <div>
          <span>۳. ساعت کاری هفتگی</span>
          <div class="muted" style="font-size: 0.82rem; font-weight: 400; margin-top: 2px">
            تنظیم بازه‌های فعالیت روزانه از شنبه تا جمعه (یک یا دو نوبت کاری در هر روز)
          </div>
        </div>
        <button type="button" class="btn-sm" @click="copySaturdayToWorkdays">
          کپی ساعت شنبه برای همه روزهای کاری
        </button>
      </div>

      <div class="wh-editor-list">
        <div
          v-for="dayRow in workingHours"
          :key="dayRow.day"
          class="wh-editor-row"
          :class="{ 'is-closed': !dayRow.isOpen }"
        >
          <div class="wh-day-col">
            <span class="wh-day-title">{{ dayRow.label }}</span>
            <div class="mode-switch">
              <button
                type="button"
                :class="{ active: dayRow.isOpen }"
                @click="toggleDayOpen(dayRow, true)"
              >
                باز
              </button>
              <button
                type="button"
                :class="{ active: !dayRow.isOpen }"
                @click="toggleDayOpen(dayRow, false)"
              >
                تعطیل
              </button>
            </div>
          </div>

          <div v-if="!dayRow.isOpen" class="wh-closed-note">
            <span>در این روز پذیرش نوبت انجام نمی‌شود (تعطیل هفتگی)</span>
          </div>

          <div v-else class="wh-shifts-col">
            <div
              v-for="(iv, idx) in dayRow.intervals"
              :key="idx"
              class="wh-shift-item"
            >
              <span class="wh-shift-tag">{{ idx === 0 ? 'نوبت اول:' : 'نوبت دوم:' }}</span>
              <select v-model="iv.start" aria-label="ساعت شروع">
                <option v-for="t in TIME_OPTIONS" :key="`s-${t.value}`" :value="t.value">
                  {{ t.label }}
                </option>
              </select>
              <span class="muted">تا</span>
              <select v-model="iv.end" aria-label="ساعت پایان">
                <option v-for="t in TIME_OPTIONS" :key="`e-${t.value}`" :value="t.value">
                  {{ t.label }}
                </option>
              </select>

              <button
                v-if="idx === 1"
                type="button"
                class="danger btn-sm"
                @click="removeSecondShift(dayRow)"
              >
                حذف نوبت دوم
              </button>
            </div>

            <button
              v-if="dayRow.intervals.length < 2"
              type="button"
              class="ghost btn-sm"
              @click="addSecondShift(dayRow)"
            >
              + افزودن نوبت دوم
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- 4. روزهای تعطیل و مرخصی -->
    <section class="card">
      <h2 class="card-title">
        <span>۴. روزهای تعطیل و مرخصی</span>
        <span class="muted" style="font-size: 0.82rem; font-weight: 400">تعطیلات رسمی یا مرخصی‌های موردی روی تقویم شمسی</span>
      </h2>

      <div class="holiday-add-bar">
        <div class="field" style="margin-bottom: 0">
          <label>انتخاب تاریخ تعطیلی</label>
          <JalaliDatePicker v-model="newHolidayDate" />
        </div>

        <div class="field" style="margin-bottom: 0; flex: 1; min-width: 220px">
          <label>علت تعطیلی (اختیاری)</label>
          <input
            v-model="newHolidayReason"
            placeholder="مثلاً تعطیل رسمی / مرخصی"
            @keydown.enter.prevent="addHoliday"
          />
        </div>

        <div style="align-self: flex-end">
          <button type="button" class="btn primary" @click="addHoliday">
            + افزودن به لیست تعطیلات
          </button>
        </div>
      </div>

      <div v-if="holidays.length === 0" class="muted" style="margin-top: 14px">
        هنوز روز تعطیل موردی برای آرایشگاه ثبت نشده است.
      </div>

      <div v-else class="holiday-list">
        <div v-for="h in holidays" :key="h.date" class="holiday-item">
          <div>
            <strong>{{ formatJalaliFull(h.date) }}</strong>
            <span v-if="h.reason" class="muted"> — {{ h.reason }}</span>
          </div>
          <button type="button" class="danger btn-sm" @click="removeHoliday(h.date)">
            حذف
          </button>
        </div>
      </div>
    </section>

    <!-- Floating / Bottom Save Bar -->
    <div class="settings-save-bar">
      <span class="muted">پس از ویرایش مشخصات، ساعات کاری یا تعطیلات، تغییرات را ذخیره کنید.</span>
      <button type="submit" class="primary" :disabled="busy">
        {{ busy ? 'در حال ذخیره...' : 'ذخیره همه تنظیمات آرایشگاه' }}
      </button>
    </div>
  </form>

  <BlockerModal
    :open="blocker.open"
    :title="blocker.title"
    :message="blocker.message"
    :details="blocker.details"
    :busy="busy"
    @close="blocker.open = false"
    @confirm-force="confirmForceSave"
  />
</template>
