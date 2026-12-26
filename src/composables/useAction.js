import { ref } from 'vue';

export function useAction() {
  const error = ref('');
  const notice = ref('');
  const busy = ref(false);

  async function run(fn, success = '') {
    if (busy.value) return undefined;
    error.value = '';
    notice.value = '';
    busy.value = true;
    try {
      const result = await fn();
      if (result !== undefined && success) notice.value = success;
      return result ?? true;
    } catch (err) {
      error.value = err.message;
      return undefined;
    } finally {
      busy.value = false;
    }
  }

  return { error, notice, busy, run };
}
