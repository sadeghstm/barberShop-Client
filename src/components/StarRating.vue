<script setup>
import { computed } from 'vue';
import { faNum, ratingFormatted } from '../utils/format.js';

const props = defineProps({
  average: {
    type: [Number, String],
    default: 0,
  },
  count: {
    type: [Number, String],
    default: 0,
  },
  compact: {
    type: Boolean,
    default: false,
  },
  showCount: {
    type: Boolean,
    default: true,
  },
});

const avgNum = computed(() => Math.max(0, Math.min(5, Number(props.average) || 0)));
const countNum = computed(() => Math.max(0, Number(props.count) || 0));
const roundedStars = computed(() => Math.round(avgNum.value));
</script>

<template>
  <span class="rating-inline" :class="{ compact, empty: showCount && countNum === 0 }">
    <span class="rating-stars" aria-hidden="true">
      <span v-for="i in 5" :key="i" class="rating-star" :class="{ filled: i <= roundedStars }">★</span>
    </span>
    <span v-if="countNum > 0 || !showCount" class="rating-score">{{ ratingFormatted(avgNum) }}</span>
    <span v-if="showCount" class="rating-count">
      <template v-if="countNum > 0">({{ faNum(countNum) }} نظر)</template>
      <template v-else>بدون نظر</template>
    </span>
  </span>
</template>
