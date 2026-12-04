<script setup>
import { computed } from 'vue';
import { faNum } from '../utils/format.js';

const props = defineProps({ page: Number, total: Number, limit: { type: Number, default: 20 } });
const emit = defineEmits(['change']);
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.limit)));
</script>

<template>
  <nav v-if="pages > 1" class="pager" aria-label="صفحه‌بندی">
    <button class="btn-sm" :disabled="page <= 1" @click="emit('change', page - 1)">→ قبلی</button>
    <span class="pager-info">صفحه {{ faNum(page) }} از {{ faNum(pages) }}</span>
    <button class="btn-sm" :disabled="page >= pages" @click="emit('change', page + 1)">بعدی ←</button>
  </nav>
</template>
