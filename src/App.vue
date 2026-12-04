<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  auth,
  logout,
  switchRole,
  activeRole,
  canSwitchRole,
  orderedUserRoles,
  homePathForRole,
} from './store/auth.js';
import { ROLE_LABELS } from './utils/format.js';

const router = useRouter();
const switching = ref(false);
const switchError = ref('');

const currentRole = computed(() => activeRole());
const availableRoles = computed(() => orderedUserRoles());
const panelLink = computed(() => (auth.user?.shopId ? `/shop/${auth.user.shopId}/panel` : null));

const isAdminMode = computed(() => currentRole.value === 'admin' || currentRole.value === 'superAdmin');
const isShopMode = computed(() => currentRole.value === 'shopOwner' || currentRole.value === 'barber');

const userInitial = computed(() => {
  const label = (auth.user?.name || auth.user?.mobile || 'ک').trim();
  return label.slice(0, 1);
});

async function onRoleSelect(role) {
  if (!role || role === currentRole.value) return;
  switching.value = true;
  switchError.value = '';
  try {
    const updated = await switchRole(role);
    router.push(homePathForRole(updated.activeRole, updated));
  } catch (err) {
    switchError.value = err.message;
  } finally {
    switching.value = false;
  }
}

async function onLogout() {
  await logout();
  router.push('/');
}
</script>

<template>
  <div class="shell">
    <header class="masthead">
      <div class="container masthead-inner">
        <RouterLink to="/" class="brand">
          <span class="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="6" cy="6" r="3" />
              <circle cx="6" cy="18" r="3" />
              <line x1="20" y1="4" x2="8.12" y2="15.88" />
              <line x1="14.47" y1="14.48" x2="20" y2="20" />
              <line x1="8.12" y1="8.12" x2="12" y2="12" />
            </svg>
          </span>
          <span class="brand-text">
            <span class="brand-title">نوبت‌دهی آرایشگاه</span>
            <span class="brand-sub">
              <template v-if="auth.user">حالت فعلی: {{ ROLE_LABELS[currentRole] ?? currentRole }}</template>
              <template v-else>رزرو آنلاین و مدیریت صف روزانه</template>
            </span>
          </span>
        </RouterLink>

        <nav v-if="auth.user" class="nav" aria-label="منوی اصلی">
          <!-- Customer links -->
          <template v-if="currentRole === 'customer'">
            <RouterLink to="/" exact-active-class="router-link-active" class="nav-link">آرایشگاه‌ها</RouterLink>
            <RouterLink to="/appointments" class="nav-link">نوبت‌های من</RouterLink>
          </template>

          <!-- Barber / Shop Owner links -->
          <template v-else-if="isShopMode && panelLink">
            <RouterLink :to="panelLink" class="nav-link">پنل آرایشگاه</RouterLink>
            <RouterLink to="/" exact-active-class="router-link-active" class="nav-link">صفحه عمومی</RouterLink>
          </template>

          <!-- Admin / SuperAdmin links -->
          <template v-else-if="isAdminMode">
            <RouterLink to="/admin" class="nav-link">پنل مدیریت</RouterLink>
            <RouterLink v-if="panelLink" :to="panelLink" class="nav-link">پنل آرایشگاه من</RouterLink>
            <RouterLink to="/" exact-active-class="router-link-active" class="nav-link">فهرست آرایشگاه‌ها</RouterLink>
          </template>

          <!-- Role Switcher (only shown if user holds > 1 role) -->
          <div v-if="canSwitchRole()" class="role-switcher">
            <span class="role-switcher-label">تغییر نقش:</span>
            <select
              :value="currentRole"
              :disabled="switching"
              aria-label="تغییر نقش کاربری"
              @change="(e) => onRoleSelect(e.target.value)"
            >
              <option v-for="r in availableRoles" :key="r" :value="r">
                {{ ROLE_LABELS[r] ?? r }}
              </option>
            </select>
          </div>

          <span class="nav-sep" aria-hidden="true"></span>

          <RouterLink to="/profile" class="nav-user">
            <span class="nav-avatar">{{ userInitial }}</span>
            <span>{{ auth.user.name || auth.user.mobile }}</span>
          </RouterLink>
          <button class="ghost btn-sm" @click="onLogout">خروج</button>
        </nav>

        <nav v-else class="nav" aria-label="منوی اصلی">
          <RouterLink to="/" exact-active-class="router-link-active" class="nav-link">آرایشگاه‌ها</RouterLink>
          <RouterLink to="/login" class="btn primary btn-sm">ورود / ثبت‌نام</RouterLink>
        </nav>
      </div>
    </header>

    <!-- Post-login prompt for multi-role users -->
    <div v-if="auth.user && auth.justLoggedIn && canSwitchRole()" class="role-banner">
      <div class="container role-banner-inner">
        <span>
          شما با نقش <strong>مشتری</strong> وارد شده‌اید، اما نقش‌های دیگری هم در حساب شما فعال است. مایلید وارد کدام بخش شوید؟
        </span>
        <div class="row" style="gap: 6px">
          <button
            v-for="r in availableRoles.filter((x) => x !== 'customer')"
            :key="r"
            class="btn-sm primary"
            :disabled="switching"
            @click="onRoleSelect(r)"
          >
            ورود به نقش {{ ROLE_LABELS[r] ?? r }}
          </button>
          <button class="ghost btn-sm" @click="auth.justLoggedIn = false">ادامه به عنوان مشتری</button>
        </div>
      </div>
    </div>

    <main class="main-content">
      <div class="container">
        <div v-if="switchError" class="alert error">{{ switchError }}</div>
        <RouterView />
      </div>
    </main>

    <footer class="site-footer">
      <div class="container footer-inner">
        <span>سامانه نوبت‌دهی آرایشگاه</span>
        <span>زمان‌بندی شفاف، بدون معطلی</span>
      </div>
    </footer>
  </div>
</template>
