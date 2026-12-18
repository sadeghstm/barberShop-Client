<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { faNum, money, timeOnly } from '../utils/format.js';
import { formatJalaliShort, tehranTodayKey, tehranTimeHHMM, faDigits } from '../utils/jalali.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
    default: 'تداخل با نوبت‌های آینده',
  },
  message: {
    type: String,
    default: '',
  },
  details: {
    type: Object,
    default: () => ({ count: 0, dates: [], appointments: [] }),
  },
  busy: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['close', 'confirmForce']);

const cancelReason = ref('');
const forceExpanded = ref(false);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      cancelReason.value = '';
      forceExpanded.value = false;
    }
  },
);

function onKeydown(e) {
  if (e.key === 'Escape' && props.open && !props.busy) {
    emit('close');
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeydown);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeydown);
  }
});

const affectedAppointments = computed(() =>
  Array.isArray(props.details?.appointments) ? props.details.appointments : [],
);

const affectedCount = computed(() => {
  const raw =
    props.details?.count ??
    props.details?.upcomingAppointments ??
    affectedAppointments.value.length;
  return Number(raw) || 0;
});

const affectedDates = computed(() => {
  if (Array.isArray(props.details?.dates) && props.details.dates.length > 0) {
    return props.details.dates;
  }
  const set = new Set();
  for (const a of affectedAppointments.value) {
    if (a?.date) set.add(String(a.date).slice(0, 10));
    else if (a?.start) {
      const d = new Date(a.start);
      if (!Number.isNaN(d.getTime())) set.add(tehranTodayKey(d));
    }
  }
  return Array.from(set).sort();
});

const reasonValid = computed(() => cancelReason.value.trim().length >= 5);

function appointmentDateText(a) {
  if (a.date) return formatJalaliShort(String(a.date).slice(0, 10));
  if (a.start) {
    const d = new Date(a.start);
    if (!Number.isNaN(d.getTime())) return formatJalaliShort(tehranTodayKey(d));
  }
  return '—';
}

function appointmentTimeText(a) {
  if (!a.start) return '';
  return tehranTimeHHMM(a.start, true) || timeOnly(a.start);
}

function submitForce() {
  if (!reasonValid.value || props.busy) return;
  emit('confirmForce', { cancelReason: cancelReason.value.trim() });
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      @click.self="!busy && emit('close')"
    >
      <div class="modal-card">
        <div class="modal-head">
          <div>
            <span class="step-tag" style="margin-bottom: 6px">هشدار تداخل مدیریتی</span>
            <h2 class="modal-title">{{ title }}</h2>
          </div>
          <button
            type="button"
            class="ghost btn-sm"
            :disabled="busy"
            aria-label="بستن پنجره"
            @click="emit('close')"
          >
            ✕
          </button>
        </div>

        <p v-if="message" class="modal-message">{{ message }}</p>

        <div class="modal-summary-bar">
          <span>
            تعداد نوبت‌های تحت تاثیر:
            <strong style="color: var(--bad)">{{ faNum(affectedCount) }} نوبت فعال آینده</strong>
          </span>

          <div v-if="affectedDates.length" class="modal-dates-chips">
            <span class="muted">تاریخ‌ها:</span>
            <span v-for="dayKey in affectedDates" :key="dayKey" class="badge pendingPayment">
              {{ formatJalaliShort(dayKey) }}
            </span>
          </div>
        </div>

        <!-- Affected Appointments List -->
        <div v-if="affectedAppointments.length" class="modal-conflicts-list">
          <div
            v-for="(appt, idx) in affectedAppointments"
            :key="appt.id || idx"
            class="modal-conflict-item"
          >
            <div class="modal-conflict-top">
              <strong>{{ appointmentDateText(appt) }} — ساعت {{ appointmentTimeText(appt) }}</strong>
              <span
                v-if="Number(appt.depositAmount || 0) > 0 && (appt.paymentStatus === 'paid' || appt.hasPaidDeposit)"
                class="badge paid"
              >
                بیعانه: {{ money(appt.depositAmount) }}
              </span>
            </div>

            <div class="modal-conflict-meta">
              <span v-if="appt.barberName">آرایشگر: <strong>{{ appt.barberName }}</strong></span>
              <span v-if="appt.serviceTitle">خدمت: {{ appt.serviceTitle }}</span>
              <span>
                مشتری: <strong>{{ appt.customerName || 'بدون نام' }}</strong>
                <template v-if="appt.customerMobile">
                  (<span class="ltr">{{ faDigits(appt.customerMobile) }}</span>)
                </template>
              </span>
            </div>
          </div>
        </div>

        <div class="modal-refund-note">
          در صورت تایید لغو یکجا، همه نوبت‌های زیر لغو شده و بیعانه پرداخت‌شده به‌طور کامل بازگشت داده می‌شود.
        </div>

        <!-- Safe Default Action + Expandable Force-Cancel Confirmation -->
        <div class="modal-actions-top">
          <button
            type="button"
            class="primary"
            :disabled="busy"
            @click="emit('close')"
          >
            انصراف از تغییر
          </button>

          <button
            type="button"
            class="danger ghost-danger"
            :disabled="busy"
            @click="forceExpanded = !forceExpanded"
          >
            {{ forceExpanded ? 'بستن بخش لغو یکجا' : 'ادامه با لغو یکجای نوبت‌ها...' }}
          </button>
        </div>

        <form v-if="forceExpanded" class="modal-force-box" @submit.prevent="submitForce">
          <div class="field" style="margin-bottom: 12px">
            <label>دلیل لغو اضطراری (حداقل ۵ حرف)</label>
            <textarea
              v-model="cancelReason"
              rows="2"
              placeholder="مثلاً تعطیلی اضطراری سالن، تغییر برنامه کاری یا جابه‌جایی آرایشگر..."
              required
            ></textarea>
            <span class="muted" style="font-size: 0.78rem">
              این دلیل برای مشتریان و در گزارش عملیات سامانه ثبت خواهد شد.
            </span>
          </div>

          <div class="row between">
            <span class="muted" style="font-size: 0.8rem">
              <template v-if="!reasonValid">لطفاً حداقل ۵ حرف برای دلیل لغو وارد کنید.</template>
              <template v-else>آماده ثبت لغو یکجا و اعمال تغییر.</template>
            </span>

            <button
              type="submit"
              class="danger"
              :disabled="busy || !reasonValid"
            >
              {{ busy ? 'در حال اعمال...' : 'لغو یکجای نوبت‌ها و اعمال تغییر' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
