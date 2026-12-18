<script setup>
import { ref, watch } from 'vue';
import { api } from '../api.js';
import { faNum } from '../utils/format.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  appointment: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['close', 'submitted']);

const rating = ref(5);
const hoverRating = ref(0);
const comment = ref('');
const busy = ref(false);
const error = ref('');

const RATING_LABELS = {
  1: 'ضعیف',
  2: 'متوسط رو به پایین',
  3: 'معمولی',
  4: 'خوب',
  5: 'عالی',
};

watch(
  () => props.open,
  (val) => {
    if (val) {
      rating.value = 5;
      hoverRating.value = 0;
      comment.value = '';
      error.value = '';
    }
  },
);

async function submit() {
  if (!props.appointment || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const payload = {
      rating: Number(rating.value),
      comment: comment.value.trim() || undefined,
    };
    const res = await api.post(`/api/appointments/${props.appointment.id}/review`, payload);
    emit('submitted', { appointment: props.appointment, review: res?.review });
  } catch (err) {
    if (err.code === 'REVIEW_ALREADY_EXISTS') {
      error.value = 'برای این نوبت قبلاً امتیاز و نظر ثبت شده است.';
    } else if (err.code === 'APPOINTMENT_NOT_COMPLETED') {
      error.value = 'ثبت امتیاز تنها پس از تکمیل خدمت امکان‌پذیر است.';
    } else {
      error.value = err.message || 'خطا در ثبت نظر';
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && appointment"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="ثبت امتیاز و نظر"
      @click.self="!busy && emit('close')"
    >
      <div class="modal-card modal-card-neutral">
        <div class="modal-head">
          <div>
            <span class="step-tag" style="margin-bottom: 6px">ارزیابی کیفیت خدمت</span>
            <h2 class="modal-title">ثبت امتیاز و نظر برای «{{ appointment.serviceTitle }}»</h2>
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

        <p class="muted" style="margin: 0 0 16px">
          آرایشگاه <strong>{{ appointment.shopName }}</strong> — آرایشگر: <strong>{{ appointment.barberName }}</strong>
        </p>

        <div v-if="error" class="alert error" style="margin-bottom: 14px">{{ error }}</div>

        <form @submit.prevent="submit">
          <div class="field">
            <label>امتیاز شما (۱ تا ۵ ستاره)</label>
            <div class="star-picker-row">
              <div class="star-picker" role="radiogroup" aria-label="انتخاب امتیاز ستاره‌ای">
                <button
                  v-for="star in 5"
                  :key="star"
                  type="button"
                  class="star-pick-btn"
                  :class="{ active: star <= (hoverRating || rating) }"
                  :aria-label="`${faNum(star)} ستاره`"
                  :aria-checked="rating === star"
                  role="radio"
                  @mouseenter="hoverRating = star"
                  @mouseleave="hoverRating = 0"
                  @click="rating = star"
                >
                  ★
                </button>
              </div>
              <span class="star-pick-caption">
                {{ faNum(hoverRating || rating) }} از ۵ — {{ RATING_LABELS[hoverRating || rating] }}
              </span>
            </div>
          </div>

          <div class="field">
            <label>متن نظر شما (اختیاری — حداکثر ۵۰۰ کاراکتر)</label>
            <textarea
              v-model="comment"
              rows="3"
              maxlength="500"
              placeholder="تجربه خود از دقت کار، زمان‌بندی و برخورد آرایشگر را بنویسید..."
            ></textarea>
            <div class="row between" style="margin-top: 4px; font-size: 0.76rem">
              <span class="muted">نظر شما در صفحه عمومی آرایشگاه نمایش داده می‌شود.</span>
              <span class="muted">{{ faNum(comment.length) }} / ۵۰۰</span>
            </div>
          </div>

          <div class="row between" style="margin-top: 16px">
            <button type="button" class="ghost btn-sm" :disabled="busy" @click="emit('close')">
              انصراف
            </button>
            <button type="submit" class="primary" :disabled="busy">
              {{ busy ? 'در حال ثبت...' : 'ثبت امتیاز و نظر' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
