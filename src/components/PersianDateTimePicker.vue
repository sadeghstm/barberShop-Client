<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { dayKeyOf, shiftDay, faNum } from '../utils/format.js';
import {
  JALALI_MONTHS,
  JALALI_WEEKDAYS_SHORT,
  FIVE_MIN_STEPS,
  faDigits,
  dateToJalali,
  getJalaliMonthGrid,
  roundUpToFiveMinutes,
  snapToFiveMinutes,
  formatJalaliSelection,
  combineDayAndTime,
} from '../utils/jalali.js';

const props = defineProps({
  modelValue: { type: String, default: '' },
  disablePast: { type: Boolean, default: true },
  label: { type: String, default: 'انتخاب تاریخ شمسی و ساعت نوبت (مضرب ۵ دقیقه)' },
});

const emit = defineEmits(['update:modelValue']);

const pad2 = (n) => String(n).padStart(2, '0');

const nowRounded = ref(roundUpToFiveMinutes(new Date()));
const todayKey = computed(() => dayKeyOf(nowRounded.value));
const tomorrowKey = computed(() => shiftDay(todayKey.value, 1));
const dayAfterKey = computed(() => shiftDay(todayKey.value, 2));

const viewJy = ref(1405);
const viewJm = ref(1);

const selectedDayKey = ref('');
const selectedHour = ref(10);
const selectedMinute = ref(0);
const showEarlyHours = ref(false);

const standardHours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const earlyHours = [0, 1, 2, 3, 4, 5, 6, 7];

const visibleHours = computed(() =>
  showEarlyHours.value ? [...earlyHours, ...standardHours] : standardHours,
);

function isHourDisabled(h) {
  if (!props.disablePast || !selectedDayKey.value) return false;
  if (selectedDayKey.value < todayKey.value) return true;
  if (selectedDayKey.value > todayKey.value) return false;
  const minH = nowRounded.value.getHours();
  const minM = nowRounded.value.getMinutes();
  if (h < minH) return true;
  if (h === minH && minM > 55) return true;
  return false;
}

function isSlotDisabled(h, m) {
  if (!props.disablePast || !selectedDayKey.value) return false;
  if (selectedDayKey.value < todayKey.value) return true;
  if (selectedDayKey.value > todayKey.value) return false;
  const minH = nowRounded.value.getHours();
  const minM = nowRounded.value.getMinutes();
  if (h < minH) return true;
  if (h === minH && m < minM) return true;
  return false;
}

function emitCombined() {
  if (!selectedDayKey.value) return;
  const val = combineDayAndTime(selectedDayKey.value, selectedHour.value, selectedMinute.value);
  if (val !== props.modelValue) {
    emit('update:modelValue', val);
  }
}

function ensureValidTimeForSelectedDay() {
  if (!isSlotDisabled(selectedHour.value, selectedMinute.value)) return;
  const allHours = [...standardHours, ...earlyHours];
  for (const h of allHours) {
    for (const m of FIVE_MIN_STEPS) {
      if (!isSlotDisabled(h, m)) {
        selectedHour.value = h;
        selectedMinute.value = m;
        if (h < 8) showEarlyHours.value = true;
        return;
      }
    }
  }
  // If no valid slot remains today (e.g. 23:56+), advance to tomorrow 09:00
  selectedDayKey.value = tomorrowKey.value;
  const [y, mo, d] = selectedDayKey.value.split('-').map(Number);
  const j = dateToJalali(new Date(y, mo - 1, d, 12, 0));
  viewJy.value = j.jy;
  viewJm.value = j.jm;
  selectedHour.value = 9;
  selectedMinute.value = 0;
}

function initFromModelOrDefault() {
  nowRounded.value = roundUpToFiveMinutes(new Date());

  if (props.modelValue) {
    const snapped = snapToFiveMinutes(props.modelValue);
    if (snapped) {
      selectedDayKey.value = dayKeyOf(snapped);
      selectedHour.value = snapped.getHours();
      selectedMinute.value = snapped.getMinutes();
      if (selectedHour.value < 8) showEarlyHours.value = true;
      const j = dateToJalali(snapped);
      viewJy.value = j.jy;
      viewJm.value = j.jm;
      emitCombined();
      return;
    }
  }

  // Default to today's next valid 5-minute slot (or 10:00 if in morning)
  selectedDayKey.value = todayKey.value;
  const j = dateToJalali(nowRounded.value);
  viewJy.value = j.jy;
  viewJm.value = j.jm;

  const defaultH = Math.max(9, nowRounded.value.getHours());
  selectedHour.value = defaultH;
  selectedMinute.value = defaultH === nowRounded.value.getHours() ? nowRounded.value.getMinutes() : 0;
  ensureValidTimeForSelectedDay();
  emitCombined();
}

onMounted(initFromModelOrDefault);

watch(
  () => props.modelValue,
  (newVal) => {
    if (!newVal) return;
    const snapped = snapToFiveMinutes(newVal);
    if (!snapped) return;
    const dk = dayKeyOf(snapped);
    const h = snapped.getHours();
    const m = snapped.getMinutes();
    if (dk !== selectedDayKey.value || h !== selectedHour.value || m !== selectedMinute.value) {
      selectedDayKey.value = dk;
      selectedHour.value = h;
      selectedMinute.value = m;
      const j = dateToJalali(snapped);
      viewJy.value = j.jy;
      viewJm.value = j.jm;
      emitCombined();
    }
  },
);

const monthCells = computed(() => getJalaliMonthGrid(viewJy.value, viewJm.value, nowRounded.value));

const monthTitle = computed(() => `${JALALI_MONTHS[viewJm.value - 1]} ${faDigits(viewJy.value)}`);

function prevMonth() {
  if (viewJm.value === 1) {
    viewJm.value = 12;
    viewJy.value -= 1;
  } else {
    viewJm.value -= 1;
  }
}

function nextMonth() {
  if (viewJm.value === 12) {
    viewJm.value = 1;
    viewJy.value += 1;
  } else {
    viewJm.value += 1;
  }
}

function goToDayKey(dk) {
  selectedDayKey.value = dk;
  const [y, m, d] = dk.split('-').map(Number);
  const j = dateToJalali(new Date(y, m - 1, d, 12, 0));
  viewJy.value = j.jy;
  viewJm.value = j.jm;
  ensureValidTimeForSelectedDay();
  emitCombined();
}

function pickCell(cell) {
  if (cell.empty) return;
  if (props.disablePast && cell.isPast) return;
  selectedDayKey.value = cell.dayKey;
  ensureValidTimeForSelectedDay();
  emitCombined();
}

function pickHour(h) {
  if (isHourDisabled(h)) return;
  selectedHour.value = h;
  if (isSlotDisabled(h, selectedMinute.value)) {
    const firstValidMin = FIVE_MIN_STEPS.find((m) => !isSlotDisabled(h, m)) ?? 0;
    selectedMinute.value = firstValidMin;
  }
  emitCombined();
}

function pickMinute(m) {
  if (isSlotDisabled(selectedHour.value, m)) return;
  selectedMinute.value = m;
  emitCombined();
}

const formattedTime = computed(() => `${pad2(selectedHour.value)}:${pad2(selectedMinute.value)}`);
const selectionSummary = computed(() => formatJalaliSelection(selectedDayKey.value, formattedTime.value));
</script>

<template>
  <div class="jalali-picker" data-testid="persian-datetime-picker">
    <div class="jalali-picker-top">
      <span class="jalali-picker-label">{{ label }}</span>
      <span class="badge confirmed">گام‌های ۵ دقیقه‌ای استاندارد</span>
    </div>

    <div class="jalali-picker-grid">
      <!-- Right Column: Iranian Jalali Calendar -->
      <div class="jalali-cal-box">
        <div class="jalali-cal-head">
          <button type="button" class="btn-sm" aria-label="ماه قبل" @click="prevMonth">→</button>
          <strong class="jalali-month-title">{{ monthTitle }}</strong>
          <button type="button" class="btn-sm" aria-label="ماه بعد" @click="nextMonth">←</button>
        </div>

        <div class="jalali-quick-days">
          <button
            type="button"
            class="city-chip"
            :class="{ selected: selectedDayKey === todayKey }"
            @click="goToDayKey(todayKey)"
          >
            امروز
          </button>
          <button
            type="button"
            class="city-chip"
            :class="{ selected: selectedDayKey === tomorrowKey }"
            @click="goToDayKey(tomorrowKey)"
          >
            فردا
          </button>
          <button
            type="button"
            class="city-chip"
            :class="{ selected: selectedDayKey === dayAfterKey }"
            @click="goToDayKey(dayAfterKey)"
          >
            پس‌فردا
          </button>
        </div>

        <div class="jalali-weekdays">
          <span v-for="w in JALALI_WEEKDAYS_SHORT" :key="w">{{ w }}</span>
        </div>

        <div class="jalali-days-grid">
          <template v-for="cell in monthCells" :key="cell.key">
            <span v-if="cell.empty" class="jalali-day-empty" aria-hidden="true"></span>
            <button
              v-else
              type="button"
              class="jalali-day-btn"
              :class="{
                selected: selectedDayKey === cell.dayKey,
                today: cell.isToday,
                friday: cell.isFriday,
              }"
              :disabled="disablePast && cell.isPast"
              :aria-label="`${cell.weekdayName} ${cell.jdFa} ${monthTitle}`"
              @click="pickCell(cell)"
            >
              {{ cell.jdFa }}
            </button>
          </template>
        </div>
      </div>

      <!-- Left Column: Exact 5-Minute Time Slot Selector -->
      <div class="jalali-time-box">
        <div class="jalali-time-section">
          <div class="row between" style="margin-bottom: 10px">
            <span class="jalali-sub-head">۱. انتخاب ساعت</span>
            <button
              type="button"
              class="ghost btn-sm"
              style="padding: 4px 10px; font-size: 0.72rem"
              @click="showEarlyHours = !showEarlyHours"
            >
              {{ showEarlyHours ? 'مخفی کردن ساعات بامداد' : '+ ساعات بامداد (۰۰ تا ۰۷)' }}
            </button>
          </div>

          <div class="jalali-hour-grid">
            <button
              v-for="h in visibleHours"
              :key="h"
              type="button"
              class="jalali-slot-btn ltr"
              :class="{ selected: selectedHour === h }"
              :disabled="isHourDisabled(h)"
              @click="pickHour(h)"
            >
              {{ pad2(h) }}:00
            </button>
          </div>
        </div>

        <div class="jalali-time-section" style="margin-top: 18px">
          <div class="row between" style="margin-bottom: 10px">
            <span class="jalali-sub-head">۲. انتخاب دقیقه (مضرب ۵ دقیقه)</span>
            <span class="muted ltr" style="font-size: 0.76rem">STEP: 05 MIN</span>
          </div>

          <div class="jalali-minute-grid">
            <button
              v-for="m in FIVE_MIN_STEPS"
              :key="m"
              type="button"
              class="jalali-slot-btn minute-slot ltr"
              :class="{ selected: selectedMinute === m }"
              :disabled="isSlotDisabled(selectedHour, m)"
              @click="pickMinute(m)"
            >
              {{ pad2(selectedHour) }}:{{ pad2(m) }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Selected Summary Bar -->
    <div v-if="selectionSummary" class="jalali-summary-bar">
      <div>
        <span class="muted">زمان انتخابی نوبت: </span>
        <strong style="color: var(--ink)">{{ selectionSummary }}</strong>
      </div>
      <span class="ltr badge owner">{{ formattedTime }}</span>
    </div>
  </div>
</template>
