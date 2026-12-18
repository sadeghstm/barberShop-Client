import { ref, computed, unref, onMounted, onUnmounted } from 'vue';
import { formatCountdown } from '../utils/format.js';

/**
 * Reactive countdown composable that ticks every 1 second and computes
 * remaining milliseconds until a target ISO timestamp (`heldUntil`).
 * Also provides `remainingMsFor(iso)` so lists of held appointments can
 * share a single 1-second ticker cleanly.
 */
export function useCountdown(targetIsoRefOrGetter = null, intervalMs = 1000) {
  const nowMs = ref(Date.now());
  let timer = null;

  function tick() {
    nowMs.value = Date.now();
  }

  onMounted(() => {
    tick();
    timer = setInterval(tick, intervalMs);
  });

  onUnmounted(() => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  });

  function remainingMsFor(iso) {
    const raw = typeof iso === 'function' ? iso() : unref(iso);
    if (!raw) return 0;
    const target = new Date(raw).getTime();
    if (Number.isNaN(target)) return 0;
    return Math.max(0, target - nowMs.value);
  }

  function formattedFor(iso) {
    return formatCountdown(remainingMsFor(iso));
  }

  function isExpiredFor(iso) {
    const raw = typeof iso === 'function' ? iso() : unref(iso);
    if (!raw) return false;
    return remainingMsFor(raw) <= 0;
  }

  function isUrgentFor(iso, thresholdMs = 120000) {
    const rem = remainingMsFor(iso);
    return rem > 0 && rem < thresholdMs;
  }

  const remainingMs = computed(() => remainingMsFor(targetIsoRefOrGetter));
  const formatted = computed(() => formatCountdown(remainingMs.value));
  const isExpired = computed(() => isExpiredFor(targetIsoRefOrGetter));
  const isUrgent = computed(() => isUrgentFor(targetIsoRefOrGetter));

  return {
    nowMs,
    remainingMs,
    formatted,
    isExpired,
    isUrgent,
    remainingMsFor,
    formattedFor,
    isExpiredFor,
    isUrgentFor,
    tick,
  };
}
