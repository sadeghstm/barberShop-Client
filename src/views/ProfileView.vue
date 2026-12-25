<script setup>
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api.js';
import {
  auth,
  switchRole,
  activeRole,
  canSwitchRole,
  orderedUserRoles,
  homePathForRole,
} from '../store/auth.js';
import { useAction } from '../composables/useAction.js';
import { ROLE_LABELS, money, faNum } from '../utils/format.js';
import { faDigits } from '../utils/jalali.js';
import Msg from '../components/Msg.vue';
import StarRating from '../components/StarRating.vue';

const router = useRouter();
const name = ref(auth.user.name);
const { error, notice, busy, run } = useAction();

const activeTab = ref('info'); // 'info' | 'favorites'
const favorites = ref([]);
const favLoading = ref(false);
const favLoaded = ref(false);
const favBusyId = ref(null);
const favError = ref('');

const initial = computed(() => (name.value || auth.user.mobile || 'ک').trim().slice(0, 1));
const roles = computed(() => orderedUserRoles());
const currentRole = computed(() => activeRole());

async function loadFavorites() {
  favLoading.value = true;
  favError.value = '';
  try {
    const data = await api.get('/api/favorites');
    favorites.value = Array.isArray(data?.items) ? data.items : [];
    favLoaded.value = true;
  } catch (err) {
    favError.value = err.message || 'خطا در دریافت آرایشگاه‌های محبوب';
  } finally {
    favLoading.value = false;
  }
}

function openFavoritesTab() {
  activeTab.value = 'favorites';
  if (!favLoaded.value) loadFavorites();
}

async function removeFavorite(shop) {
  if (favBusyId.value === shop.id) return;
  favBusyId.value = shop.id;
  favError.value = '';
  try {
    await api.delete(`/api/favorites/${shop.id}`);
    favorites.value = favorites.value.filter((item) => item.id !== shop.id);
  } catch (err) {
    favError.value = err.message || 'خطا در حذف از علاقه‌مندی‌ها';
  } finally {
    favBusyId.value = null;
  }
}

async function save() {
  const result = await run(() => api.patch('/api/users/me', { name: name.value }), 'اطلاعات پروفایل ذخیره شد');
  if (result?.user) auth.user.name = result.user.name;
}

async function onSwitch(role) {
  const updated = await run(() => switchRole(role), `نقش فعال به «${ROLE_LABELS[role] ?? role}» تغییر کرد`);
  if (updated) router.push(homePathForRole(updated.activeRole, updated));
}
</script>

<template>
  <div class="narrow-md" style="margin-inline: auto">
    <div class="page-head">
      <div>
        <span class="page-kicker">حساب کاربری</span>
        <h1>پروفایل من</h1>
      </div>
    </div>

    <div class="mode-switch" style="margin-bottom: 20px">
      <button type="button" :class="{ active: activeTab === 'info' }" @click="activeTab = 'info'">
        مشخصات حساب
      </button>
      <button type="button" :class="{ active: activeTab === 'favorites' }" @click="openFavoritesTab">
        آرایشگاه‌های محبوب من
        <template v-if="favLoaded"> ({{ faNum(favorites.length) }})</template>
      </button>
    </div>

    <template v-if="activeTab === 'info'">
      <Msg :error="error" :notice="notice" />

      <div class="card">
        <div class="profile-banner">
          <span class="avatar-circle">{{ initial }}</span>
          <div>
            <div style="font-weight: 600">{{ auth.user.name || 'کاربر بدون نام' }}</div>
            <div class="muted ltr">{{ auth.user.mobile }}</div>
          </div>
        </div>

        <form @submit.prevent="save">
          <div class="field">
            <label>نام و نام خانوادگی</label>
            <input v-model="name" placeholder="نام خود را وارد کنید" />
          </div>
          <button class="primary" :disabled="busy">ذخیره تغییرات</button>
        </form>
      </div>

      <div class="card">
        <h2 class="card-title">کیف پول و اعلان‌ها</h2>
        <div class="row between" style="gap: 14px; flex-wrap: wrap">
          <div>
            <div class="muted" style="font-size: 0.84rem">موجودی فعلی کیف پول</div>
            <div style="font-size: 1.35rem; font-weight: 800; color: var(--accent)">
              {{ money(auth.user.walletBalance ?? 0) }}
            </div>
          </div>
          <div class="row">
            <RouterLink to="/wallet" class="btn primary btn-sm">مدیریت و شارژ کیف پول</RouterLink>
            <RouterLink to="/notifications" class="btn btn-sm">مرکز اعلان‌ها</RouterLink>
            <RouterLink to="/favorites" class="btn btn-sm">علاقه‌مندی‌ها</RouterLink>
          </div>
        </div>
      </div>

      <div class="card">
        <h2 class="card-title">نقش‌های حساب شما</h2>
        <p class="muted" style="margin: 0 0 10px">
          نقش فعال کنونی: <strong style="color: var(--ink)">{{ ROLE_LABELS[currentRole] ?? currentRole }}</strong>
        </p>

        <div v-if="canSwitchRole()" class="role-cards">
          <button
            v-for="r in roles"
            :key="r"
            :class="r === currentRole ? 'accent' : ''"
            :disabled="busy || r === currentRole"
            @click="onSwitch(r)"
          >
            {{ ROLE_LABELS[r] ?? r }}
            <span v-if="r === currentRole" style="font-size: 0.75rem">(فعال)</span>
          </button>
        </div>
        <p v-else class="muted" style="margin: 0">
          این حساب فقط دارای نقش «مشتری» است.
        </p>
      </div>
    </template>

    <template v-else>
      <div class="row between" style="margin-bottom: 14px">
        <span class="muted">آرایشگاه‌های نشان‌شده توسط شما</span>
        <RouterLink to="/favorites" class="btn btn-sm">نمایش تمام‌صفحه ←</RouterLink>
      </div>

      <Msg :error="favError" />

      <div v-if="favLoading" class="loading-state">
        <span class="spinner" aria-hidden="true"></span>
        <span>در حال دریافت آرایشگاه‌های محبوب...</span>
      </div>

      <div v-else-if="!favorites.length" class="empty-state">
        <p style="margin-bottom: 12px">هنوز آرایشگاهی را به علاقه‌مندی‌های خود اضافه نکرده‌اید.</p>
        <RouterLink to="/" class="btn primary btn-sm">جستجوی آرایشگاه‌ها</RouterLink>
      </div>

      <div v-else class="grid-2">
        <article v-for="shop in favorites" :key="shop.id" class="shop-card">
          <div>
            <div class="shop-card-top">
              <span class="badge">{{ [shop.province, shop.city].filter(Boolean).join('، ') || 'بدون شهر' }}</span>
              <button
                type="button"
                class="fav-btn active"
                :disabled="favBusyId === shop.id"
                title="حذف از علاقه‌مندی‌ها"
                aria-label="حذف از علاقه‌مندی‌ها"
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
            <span>مشاهده و ثبت نوبت</span>
            <span aria-hidden="true">←</span>
          </RouterLink>
        </article>
      </div>
    </template>
  </div>
</template>
