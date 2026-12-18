<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import {
  JALALI_MONTHS,
  WEEKDAYS,
  faDigits,
  tehranTodayKey,
  dayKeyToJalali,
  buildJalaliMonthGrid,
  formatJalaliFull,
} from '../utils/jalali.js';

const props = defineProps({
  modelValue: {
    type: String,
    default: '',
  },
  minDate: {
    type: String,
    default: '',
  },
  maxDate: {
    type: String,
    default: '',
  },
  disabledDates: {
    type: Array,
    default: () => [],
  },
  closedWeekdays: {
    type: Array,
    default: () => [],
  },
  inline: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:modelValue']);

const todayKey = tehranTodayKey();
const viewJy = ref(1404);
const viewJm = ref(1);
const popoverOpen = ref(false);
const rootRef = ref(null);

const holidayMap = computed(() => {
  const map = new Map();
  for (const item of props.disabledDates || []) {
    if (!item) continue;
    if (typeof item === 'string') {
      map.set(item.slice(0, 10), 'تعطیل');
    } else if (typeof item === 'object' && item.date) {
      map.set(String(item.date).slice(0, 10), item.reason || 'تعطیل');
    }
  }
  return map;
});

const closedWeekdaySet = computed(() => new Set(props.closedWeekdays || []));

function syncViewToDayKey(dayKey) {
  const target = dayKey || todayKey;
  const j = dayKeyToJalali(target);
  if (j) {
    viewJy.value = j.jy;
    viewJm.value = j.jm;
  }
}

watch(
  () => props.modelValue,
  (val) => {
    if (val) syncViewToDayKey(val);
  },
  { immediate: true },
);

onMounted(() => {
  if (!props.modelValue) {
    syncViewToDayKey(todayKey);
  }
  if (!props.inline && typeof document !== 'undefined') {
    document.addEventListener('mousedown', handleOutsideClick);
  }
});

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('mousedown', handleOutsideClick);
  }
});

function handleOutsideClick(e) {
  if (!popoverOpen.value) return;
  if (rootRef.value && !rootRef.value.contains(e.target)) {
    popoverOpen.value = false;
  }
}

const monthCells = computed(() => buildJalaliMonthGrid(viewJy.value, viewJm.value));

const monthTitle = computed(() => `${JALALI_MONTHS[viewJm.value - 1]} ${faDigits(viewJy.value)}`);

const triggerLabel = computed(() => {
  if (!props.modelValue) return 'انتخاب تاریخ شمسی';
  return formatJalaliFull(props.modelValue);
});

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

function isOutOfRange(dayKey) {
  if (!dayKey) return true;
  if (props.minDate && dayKey < props.minDate) return true;
  if (props.maxDate && dayKey > props.maxDate) return true;
  return false;
}

function isHoliday(dayKey) {
  return Boolean(dayKey && holidayMap.value.has(dayKey));
}

function isClosedWeekday(weekdayKey) {
  return Boolean(weekdayKey && closedWeekdaySet.value.has(weekdayKey));
}

function isCellDisabled(cell) {
  if (!cell || cell.empty) return true;
  return isOutOfRange(cell.dayKey);
}

function cellTooltip(cell) {
  if (!cell || cell.empty) return '';
  const base = `${cell.weekdayLabel} ${cell.jdFa} ${JALALI_MONTHS[viewJm.value - 1]}`;
  if (isHoliday(cell.dayKey)) {
    return `${base} — ${holidayMap.value.get(cell.dayKey)}`;
  }
  if (isClosedWeekday(cell.weekdayKey)) {
    return `${base} — تعطیل هفتگی`;
  }
  if (cell.isToday) {
    return `${base} (امروز)`;
  }
  return base;
}

function selectDay(cell) {
  if (!cell || cell.empty || isCellDisabled(cell)) return;
  emit('update:modelValue', cell.dayKey);
  if (!props.inline) {
    popoverOpen.value = false;
  }
}

function goToday() {
  let target = todayKey;
  if (props.minDate && target < props.minDate) target = props.minDate;
  if (props.maxDate && target > props.maxDate) target = props.maxDate;
  syncViewToDayKey(target);
  emit('update:modelValue', target);
  if (!props.inline) {
    popoverOpen.value = false;
  }
}
</script>

<template>
  <div ref="rootRef" class="jdp-root" :class="{ 'jdp-popover-mode': !inline }">
    <!-- Popover Trigger Button (when inline=false) -->
    <button
      v-if="!inline"
      type="button"
      class="jdp-trigger"
      :aria-expanded="popoverOpen"
      @click="popoverOpen = !popoverOpen"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
      <span>{{ triggerLabel }}</span>
      <span class="jdp-caret" aria-hidden="true">▾</span>
    </button>

    <!-- Calendar Surface -->
    <div v-if="inline || popoverOpen" class="jdp-card" :class="{ 'jdp-floating': !inline }">
      <div class="jdp-head">
        <button type="button" class="btn-sm ghost" title="ماه قبل" @click="prevMonth">→ ماه قبل</button>
        <div class="jdp-month-title">{{ monthTitle }}</div>
        <button type="button" class="btn-sm ghost" title="ماه بعد" @click="nextMonth">ماه بعد ←</button>
      </div>

      <div class="jdp-subbar">
        <button
          type="button"
          class="jdp-today-btn"
          :class="{ active: modelValue === todayKey }"
          @click="goToday"
        >
          امروز ({{ formatJalaliFull(todayKey) }})
        </button>
      </div>

      <div class="jdp-weekdays">
        <span v-for="w in WEEKDAYS" :key="w.key" :title="w.label">{{ w.short }}</span>
      </div>

      <div class="jdp-grid">
        <template v-for="cell in monthCells" :key="cell.key">
          <span v-if="cell.empty" class="jdp-empty"></span>
          <button
            v-else
            type="button"
            class="jdp-day"
            :class="{
              selected: cell.dayKey === modelValue,
              today: cell.isToday,
              friday: cell.isFriday,
              holiday: isHoliday(cell.dayKey) || isClosedWeekday(cell.weekdayKey),
              disabled: isCellDisabled(cell),
            }"
            :disabled="isCellDisabled(cell)"
            :title="cellTooltip(cell)"
            @click="selectDay(cell)"
          >
            <span>{{ cell.jdFa }}</span>
            <span
              v-if="isHoliday(cell.dayKey) || isClosedWeekday(cell.weekdayKey)"
              class="jdp-dot"
              aria-hidden="true"
            ></span>
          </button>
        </template>
      </div>

      <div class="jdp-legend">
        <span><i class="legend-swatch today"></i> امروز</span>
        <span><i class="legend-swatch selected"></i> انتخاب‌شده</span>
        <span><i class="legend-swatch holiday"></i> تعطیل</span>
      </div>
    </div>
  </div>
</template>
