<script setup>
defineProps({ error: { type: String, default: '' }, notice: { type: String, default: '' } });
</script>

<template>
  <div v-if="error" class="alert error" role="alert">
    <svg class="alert-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
    <span>{{ error }}</span>
  </div>
  <div v-if="notice" class="alert notice" role="status">
    <svg class="alert-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
    <span>{{ notice }}</span>
  </div>
</template>
