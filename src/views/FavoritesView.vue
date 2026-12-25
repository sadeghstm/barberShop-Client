<script setup>
import { ref, onMounted } from 'vue';
import { api } from '../api.js';
import { faNum } from '../utils/format.js';
import { faDigits } from '../utils/jalali.js';
import Msg from '../components/Msg.vue';
import StarRating from '../components/StarRating.vue';

const items = ref([]);
const loading = ref(true);
const busyId = ref('');
const error = ref('');
const notice = ref('');

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await api.get('/api/favorites');
    items.value = data.items || [];
  } catch (err) {
    error.value = err.message || 'خطا در دریافت آرایشگاه‌های محبوب';
  } finally {
    loading.value = false;
  }
}

async function removeFavorite(shop) {
  if (busyId.value) return;
  busyId.value = String(shop.id);
  error.value = '';
  notice.value = '';
  try {
    await api.delete(`/api/favorites/${shop.id}`);
    items.value = items.value.filter((s) => String(s.id) !== String(shop.id));
    notice.value = `«${shop.name}» از فهرست محبوب شما حذف شد.`;
  } catch (err) {
    error.value = err.message || 'خطا در حذف از علاقه‌مندی‌ها';
  } finally {
    busyId.value = '';
  }
}

onMounted(load);
</script>

<template>
  <div class="page-head with-actions">
    <div>
      <span class="page-kicker">دسترسی سریع به سالن‌های منتخب شما</span>
      <h1>آرایشگاه‌های محبوب من</h1>
    </div>
    <RouterLink to="/#search-section" class="btn btn-sm">جستجوی آرایشگاه جدید ←</RouterLink>
  </div>

  <Msg :error="error" :notice="notice" />

  <div v-if="loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال دریافت آرایشگاه‌های محبوب...</span>
  </div>

  <div v-else-if="items.length === 0" class="empty-state">
    <p style="font-weight: 700; color: var(--ink); margin-bottom: 6px">هنوز آرایشگاهی را نشان نکرده‌اید</p>
    <p class="muted" style="margin-bottom: 16px">
      با زدن دکمه قلب روی کارت هر آرایشگاه یا صفحه جزئیات آن، سالن دلخواهتان را برای دسترسی سریع ذخیره کنید.
    </p>
    <RouterLink to="/#search-section" class="btn primary btn-sm">مشاهده فهرست آرایشگاه‌ها</RouterLink>
  </div>

  <template v-else>
    <div class="row between" style="margin-bottom: 14px">
      <span class="muted">سالن‌های ذخیره‌شده برای رزرو سریع</span>
      <span class="badge owner">{{ faNum(items.length) }} آرایشگاه محبوب</span>
    </div>

    <div class="grid-2">
      <article v-for="shop in items" :key="shop.id" class="shop-card">
        <div>
          <div class="shop-card-top">
            <span class="badge">{{ [shop.province, shop.city].filter(Boolean).join('، ') || 'بدون شهر' }}</span>
            <button
              type="button"
              class="fav-btn active"
              :disabled="busyId === String(shop.id)"
              :title="`حذف ${shop.name} از علاقه‌مندی‌ها`"
              :aria-label="`حذف ${shop.name} از علاقه‌مندی‌ها`"
              @click="removeFavorite(shop)"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>
          </div>

          <h2 class="shop-name">
            <RouterLink :to="`/shops/${shop.id}`" class="shop-name-link">{{ shop.name }}</RouterLink>
          </h2>

          <div style="margin-bottom: 10px">
            <StarRating :average="shop.ratingAverage" :count="shop.ratingCount" compact />
          </div>

          <div class="shop-meta">
            <div>{{ shop.address }}</div>
            <div v-if="shop.phone" class="muted" style="margin-top: 4px">
              تلفن: <span class="ltr">{{ faDigits(shop.phone) }}</span>
            </div>
          </div>
        </div>

        <RouterLink :to="`/shops/${shop.id}`" class="shop-card-foot shop-card-foot-link">
          <span>مشاهده آرایشگران و ثبت نوبت</span>
          <span aria-hidden="true">←</span>
        </RouterLink>
      </article>
    </div>
  </template>
</template>
