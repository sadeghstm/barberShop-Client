<script setup>
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import PanelReports from '../panel/PanelReports.vue';
import Msg from '../../components/Msg.vue';

const route = useRoute();
const shops = ref([]);
const selectedShopId = ref('');
const loading = ref(true);
const error = ref('');

onMounted(async () => {
  loading.value = true;
  error.value = '';
  try {
    const data = await api.get('/api/shops?includeInactive=true&limit=100');
    shops.value = data.items || [];
    const fromQuery = route.query.shopId ? String(route.query.shopId) : '';
    if (fromQuery && shops.value.some((s) => String(s.id) === fromQuery)) {
      selectedShopId.value = fromQuery;
    } else if (shops.value.length) {
      selectedShopId.value = String(shops.value[0].id);
    }
  } catch (err) {
    error.value = err.message || 'خطا در دریافت فهرست آرایشگاه‌ها';
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <Msg :error="error" />

  <div class="card">
    <div class="row between">
      <div>
        <strong>انتخاب آرایشگاه برای گزارش مالی</strong>
        <p class="muted" style="margin: 4px 0 0">گزارش تفکیکی درآمد، بیعانه و عملکرد آرایشگران</p>
      </div>

      <select v-model="selectedShopId" style="width: auto; min-width: 240px" :disabled="loading || !shops.length">
        <option v-if="!shops.length" value="">آرایشگاهی یافت نشد</option>
        <option v-for="s in shops" :key="s.id" :value="String(s.id)">
          {{ s.name }}{{ s.city ? ` (${s.city})` : '' }}
        </option>
      </select>
    </div>
  </div>

  <div v-if="loading" class="loading-state">
    <span class="spinner"></span>
    <span>در حال آماده‌سازی گزارش...</span>
  </div>

  <PanelReports v-else-if="selectedShopId" :shop-id="selectedShopId" />

  <div v-else class="empty-state">
    <p style="margin: 0">ابتدا یک آرایشگاه ثبت کنید تا گزارش مالی آن نمایش داده شود.</p>
  </div>
</template>
