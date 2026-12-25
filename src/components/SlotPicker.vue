<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { api } from '../api.js';
import {
  faDigits,
  tehranTodayKey,
  addDaysToDayKey,
  weekdayOfDayKey,
  formatJalaliFull,
  tehranTimeHHMM,
  roundUpToFiveMinutes,
} from '../utils/jalali.js';
import JalaliDatePicker from './JalaliDatePicker.vue';

const props = defineProps({
  shopId: {
    type: [String, Number],
    required: true,
  },
  barberId: {
    type: [String, Number],
    required: true,
  },
  serviceId: {
    type: [String, Number],
    required: true,
  },
  excludeAppointmentId: {
    type: [String, Number],
    default: '',
  },
  holidays: {
    type: Array,
    default: () => [],
  },
  leaveDates: {
    type: Array,
    default: () => [],
  },
  workingHours: {
    type: Array,
    default: () => [],
  },
  durationMinutes: {
    type: Number,
    default: 30,
  },
  modelValue: {
    type: String,
    default: '',
  },
});

const emit = defineEmits(['update:modelValue']);

const minDate = tehranTodayKey();
const maxDate = addDaysToDayKey(minDate, 60);

const selectedDate = ref(minDate);
const viewStepMode = ref('15min'); // '15min' | '5min'
const loading = ref(false);
const loadError = ref('');
const slots = ref([]);
const isClosed = ref(false);
const closedReason = ref('');

// Extract closed weekday keys from workingHours prop
const closedWeekdays = computed(() => {
  if (!Array.isArray(props.workingHours) || !props.workingHours.length) return [];
  return props.workingHours
    .filter((row) => {
      if (!row) return false;
      if (row.isOpen === false || row.closed === true) return true;
      if (Array.isArray(row.intervals) && row.intervals.length === 0) return true;
      return false;
    })
    .map((row) => row.day || row.weekday || row.key)
    .filter(Boolean);
});

// Merge shop holidays and barber full-day leaves for JalaliDatePicker disabled dates
const allDisabledDates = computed(() => {
  const combined = [];
  if (Array.isArray(props.holidays)) combined.push(...props.holidays);
  if (Array.isArray(props.leaveDates)) combined.push(...props.leaveDates);
  return combined;
});

const isBarberLeaveClosed = computed(() =>
  String(closedReason.value || '').includes('مرخصی'),
);

function dayKeyFromIso(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return tehranTodayKey(d);
}

// Generate fallback 5-minute slots on the client if the backend /slots endpoint is unavailable
function buildClientFallbackSlots(dateKey) {
  const holidayList = allDisabledDates.value || [];
  const hitHoliday = holidayList.find((h) => {
    const dKey = typeof h === 'string' ? h.slice(0, 10) : String(h?.date || '').slice(0, 10);
    return dKey === dateKey;
  });
  if (hitHoliday) {
    return {
      isClosed: true,
      closedReason: typeof hitHoliday === 'object' && hitHoliday.reason ? hitHoliday.reason : 'تعطیل رسمی / مرخصی آرایشگاه',
      slots: [],
    };
  }

  const wd = weekdayOfDayKey(dateKey);
  const whList = Array.isArray(props.workingHours) ? props.workingHours : [];
  const dayConfig = whList.find((r) => (r.day || r.weekday || r.key) === wd.key);

  let intervals = [
    { start: '09:00', end: '13:30' },
    { start: '15:30', end: '21:00' },
  ];

  if (dayConfig) {
    const explicitlyClosed =
      dayConfig.isOpen === false ||
      dayConfig.closed === true ||
      (Array.isArray(dayConfig.intervals) && dayConfig.intervals.length === 0);
    if (explicitlyClosed) {
      return {
        isClosed: true,
        closedReason: `آرایشگاه در روزهای ${wd.label} تعطیل است`,
        slots: [],
      };
    }
    if (Array.isArray(dayConfig.intervals) && dayConfig.intervals.length > 0) {
      intervals = dayConfig.intervals;
    }
  } else if (wd.key === 'fri') {
    return {
      isClosed: true,
      closedReason: 'آرایشگاه در روزهای جمعه تعطیل است',
      slots: [],
    };
  }

  const dur = Math.max(5, Number(props.durationMinutes) || 30);
  const nowMin = roundUpToFiveMinutes(new Date());
  const generated = [];
  const [gy, gm, gd] = dateKey.split('-').map(Number);

  for (const iv of intervals) {
    if (!iv?.start || !iv?.end) continue;
    const [sh, sm] = iv.start.split(':').map(Number);
    const [eh, em] = iv.end.split(':').map(Number);
    const startTotal = sh * 60 + sm;
    const endTotal = eh * 60 + em;

    for (let m = startTotal; m + dur <= endTotal; m += 5) {
      const hour = Math.floor(m / 60);
      const minute = m % 60;
      const startDt = new Date(gy, gm - 1, gd, hour, minute, 0, 0);
      if (startDt < nowMin) continue;
      const endDt = new Date(startDt.getTime() + dur * 60000);
      const hh = String(hour).padStart(2, '0');
      const mm = String(minute).padStart(2, '0');
      const ehh = String(endDt.getHours()).padStart(2, '0');
      const emm = String(endDt.getMinutes()).padStart(2, '0');
      generated.push({
        start: startDt.toISOString(),
        end: endDt.toISOString(),
        label: `${hh}:${mm}`,
        endLabel: `${ehh}:${emm}`,
        minutesFromMidnight: m,
      });
    }
  }

  return {
    isClosed: false,
    closedReason: '',
    slots: generated,
  };
}

function normalizeServerSlot(raw) {
  const startIso = raw.start || raw.startTime || raw.iso;
  const endIso = raw.end || raw.endTime || '';
  const hhmm = raw.label || raw.time || tehranTimeHHMM(startIso, false);
  const endHhmm = raw.endLabel || (endIso ? tehranTimeHHMM(endIso, false) : '');
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  return {
    start: startIso,
    end: endIso,
    label: hhmm,
    endLabel: endHhmm,
    minutesFromMidnight: (h || 0) * 60 + (m || 0),
  };
}

async function fetchSlots() {
  if (!props.shopId || !props.barberId || !props.serviceId || !selectedDate.value) {
    slots.value = [];
    return;
  }

  loading.value = true;
  loadError.value = '';
  isClosed.value = false;
  closedReason.value = '';

  const qs = new URLSearchParams({
    serviceId: String(props.serviceId),
    date: selectedDate.value,
  });
  if (props.excludeAppointmentId) {
    qs.set('excludeAppointmentId', String(props.excludeAppointmentId));
  }

  try {
    const data = await api.get(
      `/api/shops/${props.shopId}/barbers/${props.barberId}/slots?${qs.toString()}`,
    );
    isClosed.value = Boolean(data.isClosed);
    closedReason.value = data.closedReason || '';
    const rawList = Array.isArray(data.slots) ? data.slots : Array.isArray(data.items) ? data.items : [];
    slots.value = rawList.map(normalizeServerSlot);
  } catch (err) {
    // If server doesn't have /slots endpoint or is unreachable, synthesize valid 5-minute grid slots
    if (err.status === 404 || !err.status) {
      const fallback = buildClientFallbackSlots(selectedDate.value);
      isClosed.value = fallback.isClosed;
      closedReason.value = fallback.closedReason;
      slots.value = fallback.slots;
    } else {
      loadError.value = err.message || 'خطا در دریافت زمان‌های آزاد';
      slots.value = [];
    }
  } finally {
    loading.value = false;
  }
}

// Filter slots based on 15-minute recommended mode vs all 5-minute slots
const visibleSlots = computed(() => {
  const list = slots.value;
  if (viewStepMode.value === '5min') return list;
  return list.filter((slot, idx) => {
    const min = slot.minutesFromMidnight % 60;
    if (min % 15 === 0) return true;
    // Also keep any slot right after a gap (> 5 min jump from previous slot)
    if (idx === 0) return true;
    const prev = list[idx - 1];
    return slot.minutesFromMidnight - prev.minutesFromMidnight > 5;
  });
});

const groupedPeriods = computed(() => {
  const morning = [];
  const afternoon = [];
  const evening = [];

  for (const s of visibleSlots.value) {
    const hour = Math.floor(s.minutesFromMidnight / 60);
    if (hour < 12) morning.push(s);
    else if (hour < 17) afternoon.push(s);
    else evening.push(s);
  }

  return [
    { key: 'morning', title: 'صبح (قبل از ۱۲)', items: morning },
    { key: 'afternoon', title: 'ظهر و عصر (۱۲ تا ۱۷)', items: afternoon },
    { key: 'evening', title: 'عصر و شب (۱۷ به بعد)', items: evening },
  ].filter((g) => g.items.length > 0);
});

const selectedSlotObj = computed(() => {
  if (!props.modelValue) return null;
  return slots.value.find((s) => s.start === props.modelValue) || null;
});

const confirmationSummary = computed(() => {
  if (!props.modelValue) return '';
  const slot = selectedSlotObj.value;
  const dateKey = slot ? selectedDate.value : dayKeyFromIso(props.modelValue) || selectedDate.value;
  const datePart = formatJalaliFull(dateKey);
  const startFa = faDigits(slot?.label || tehranTimeHHMM(props.modelValue, false));
  const endFa = slot?.endLabel ? faDigits(slot.endLabel) : '';
  if (endFa) {
    return `${datePart} — ساعت ${startFa} تا ${endFa}`;
  }
  return `${datePart} — ساعت ${startFa}`;
});

function pickSlot(slot) {
  emit('update:modelValue', slot.start);
}

function goNextDay() {
  const next = addDaysToDayKey(selectedDate.value, 1);
  if (next <= maxDate) {
    selectedDate.value = next;
  }
}

watch(
  () => [selectedDate.value, props.shopId, props.barberId, props.serviceId, props.excludeAppointmentId],
  () => {
    fetchSlots();
  },
);

onMounted(() => {
  if (props.modelValue) {
    const existingDay = dayKeyFromIso(props.modelValue);
    if (existingDay && existingDay >= minDate && existingDay <= maxDate) {
      selectedDate.value = existingDay;
    }
  }
  fetchSlots();
});

defineExpose({
  refresh: fetchSlots,
});
</script>

<template>
  <div class="slot-picker">
    <div class="slot-picker-grid">
      <!-- 1. Inline Iranian Jalali Calendar -->
      <div class="slot-cal-col">
        <div class="slot-col-title">۱. انتخاب تاریخ شمسی</div>
        <JalaliDatePicker
          v-model="selectedDate"
          :min-date="minDate"
          :max-date="maxDate"
          :disabled-dates="allDisabledDates"
          :closed-weekdays="closedWeekdays"
          inline
        />
      </div>

      <!-- 2. Visual 5-Minute / 15-Minute Time Slot Picker -->
      <div class="slot-times-col">
        <div class="slot-times-head">
          <div>
            <div class="slot-col-title">۲. انتخاب ساعت حضور</div>
            <div class="muted" style="font-size: 0.82rem">{{ formatJalaliFull(selectedDate) }}</div>
          </div>

          <div class="mode-switch">
            <button
              type="button"
              :class="{ active: viewStepMode === '15min' }"
              @click="viewStepMode = '15min'"
            >
              نمایش ۱۵ دقیقه‌ای (پیشنهادی)
            </button>
            <button
              type="button"
              :class="{ active: viewStepMode === '5min' }"
              @click="viewStepMode = '5min'"
            >
              همه زمان‌های ۵ دقیقه‌ای
            </button>
          </div>
        </div>

        <!-- Loading State -->
        <div v-if="loading" class="loading-state" style="padding: 36px 16px">
          <span class="spinner" aria-hidden="true"></span>
          <span>در حال بررسی زمان‌های آزاد آرایشگر...</span>
        </div>

        <!-- Error State -->
        <div v-else-if="loadError" class="alert error">
          <span>{{ loadError }}</span>
        </div>

        <!-- Closed / Holiday / Barber Leave State -->
        <div v-else-if="isClosed" class="slot-empty-box">
          <div class="slot-closed-badge" :class="{ 'leave-badge': isBarberLeaveClosed }">
            {{ isBarberLeaveClosed ? 'مرخصی آرایشگر' : 'تعطیل' }}
          </div>
          <p style="font-weight: 700; color: var(--ink); margin-bottom: 6px">
            {{ closedReason || 'آرایشگاه در این روز تعطیل است.' }}
          </p>
          <p class="muted" style="margin-bottom: 14px">
            لطفاً روز دیگری را از تقویم انتخاب کنید.
          </p>
          <button type="button" class="btn primary btn-sm" @click="goNextDay">
            رفتن به روز بعد ←
          </button>
        </div>

        <!-- No Available Slots State -->
        <div v-else-if="groupedPeriods.length === 0" class="slot-empty-box">
          <p style="font-weight: 700; color: var(--ink); margin-bottom: 6px">
            نوبت آزادی در این روز باقی نمانده است
          </p>
          <p class="muted" style="margin-bottom: 14px">
            تمام زمان‌های این روز پر شده یا ساعت کاری به پایان رسیده است.
          </p>
          <button type="button" class="btn primary btn-sm" @click="goNextDay">
            رفتن به روز بعد ←
          </button>
        </div>

        <!-- Grouped Period Slots -->
        <div v-else class="slot-periods-wrap">
          <div v-for="group in groupedPeriods" :key="group.key" class="slot-period-group">
            <div class="slot-period-title">
              <span>{{ group.title }}</span>
              <span class="muted">{{ faDigits(group.items.length) }} زمان آزاد</span>
            </div>

            <div class="slot-pills-grid">
              <button
                v-for="slot in group.items"
                :key="slot.start"
                type="button"
                class="slot-pill"
                :class="{ selected: modelValue === slot.start }"
                @click="pickSlot(slot)"
              >
                {{ faDigits(slot.label) }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Confirmation Summary Bar -->
    <div v-if="confirmationSummary" class="slot-confirm-bar">
      <div>
        <span class="muted">زمان انتخاب‌شده: </span>
        <strong style="color: var(--ink)">{{ confirmationSummary }}</strong>
      </div>
      <span class="badge completed">مضرب دقیق ۵ دقیقه</span>
    </div>
  </div>
</template>
