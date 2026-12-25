<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { isAdmin, isOwner } from '../../store/auth.js';

const route = useRoute();
const shopId = computed(() => route.params.shopId);
const shop = ref(null);

const load = async () => {
  shop.value = await api.get(`/api/shops/${shopId.value}`).then((d) => d.shop).catch(() => null);
};
onMounted(load);
watch(shopId, load);

const full = computed(() => isAdmin() || isOwner());
</script>

<template>
  <div class="page-head" style="margin-bottom: 14px">
    <div>
      <span class="page-kicker">پنل مدیریت آرایشگاه</span>
      <h1>{{ shop ? shop.name : 'پنل آرایشگاه' }}</h1>
      <p v-if="shop" class="muted" style="margin: 4px 0 0">
        {{ [shop.province, shop.city, shop.address].filter(Boolean).join(' — ') }}
      </p>
    </div>
    <RouterLink v-if="shop" :to="`/shops/${shopId}`" class="btn btn-sm">مشاهده صفحه عمومی ←</RouterLink>
  </div>

  <nav class="tabs" aria-label="بخش‌های پنل آرایشگاه">
    <RouterLink :to="`/shop/${shopId}/panel`" exact-active-class="router-link-active">صف روزانه و تاریخچه</RouterLink>
    <RouterLink :to="`/shop/${shopId}/panel/leaves`">مرخصی‌ها</RouterLink>
    <template v-if="full">
      <RouterLink :to="`/shop/${shopId}/panel/barbers`">آرایشگران</RouterLink>
      <RouterLink :to="`/shop/${shopId}/panel/prices`">قیمت و مدت خدمات</RouterLink>
      <RouterLink :to="`/shop/${shopId}/panel/reviews`">نظرات مشتریان</RouterLink>
      <RouterLink :to="`/shop/${shopId}/panel/reports`">گزارش مالی</RouterLink>
      <RouterLink :to="`/shop/${shopId}/panel/audit-logs`">لاگ‌های ممیزی</RouterLink>
      <RouterLink :to="`/shop/${shopId}/panel/settings`">مشخصات آرایشگاه</RouterLink>
    </template>
  </nav>

  <RouterView />
</template>
