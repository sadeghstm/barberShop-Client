<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue';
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
import { themeState, initTheme, toggleTheme } from './store/theme.js';
import {
  startNotificationPolling,
  stopNotificationPolling,
  refreshUnreadCount,
  resetNotifications,
} from './store/notifications.js';
import { ROLE_LABELS, money } from './utils/format.js';
import NotificationBell from './components/NotificationBell.vue';

const router = useRouter();
const switching = ref(false);
const switchError = ref('');

onMounted(() => {
  initTheme();
  if (auth.user) {
    startNotificationPolling();
  }
});

onUnmounted(() => {
  stopNotificationPolling();
});

watch(
  () => auth.user?.id,
  (userId) => {
    if (userId) {
      startNotificationPolling();
    } else {
      stopNotificationPolling();
      resetNotifications();
    }
  },
);

router.afterEach(() => {
  if (auth.user) {
    refreshUnreadCount();
  }
});

const isDark = computed(() => themeState.mode === 'dark');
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
  resetNotifications();
  router.push('/');
}
</script>

<template>
  <div class="shell">
    <header class="masthead">
      <div class="container masthead-inner">
        <RouterLink to="/" class="brand">
          <span class="brand-mark" aria-hidden="true">/</span>
          <span class="brand-text">
            <span class="brand-title">نوبت‌دهی آرایشگاه</span>
            <span class="brand-sub">
              <template v-if="auth.user">حالت فعلی: {{ ROLE_LABELS[currentRole] ?? currentRole }}</template>
              <template v-else>سامانه هوشمند رزرو و مدیریت صف</template>
            </span>
          </span>
        </RouterLink>

        <nav class="nav" aria-label="منوی اصلی">
          <template v-if="auth.user">
            <!-- Customer links -->
            <template v-if="currentRole === 'customer'">
              <RouterLink to="/" exact-active-class="active" class="nav-link">صفحه اصلی</RouterLink>
              <RouterLink to="/appointments" active-class="active" class="nav-link">نوبت‌های من</RouterLink>
              <RouterLink to="/favorites" active-class="active" class="nav-link">علاقه‌مندی‌ها</RouterLink>
              <RouterLink to="/wallet" active-class="active" class="nav-link">کیف پول</RouterLink>
            </template>

            <!-- Barber / Shop Owner links -->
            <template v-else-if="isShopMode && panelLink">
              <RouterLink :to="panelLink" active-class="active" class="nav-link">پنل آرایشگاه</RouterLink>
              <RouterLink to="/" exact-active-class="active" class="nav-link">صفحه عمومی</RouterLink>
            </template>

            <!-- Admin / SuperAdmin links -->
            <template v-else-if="isAdminMode">
              <RouterLink to="/admin" active-class="active" class="nav-link">پنل مدیریت</RouterLink>
              <RouterLink v-if="panelLink" :to="panelLink" active-class="active" class="nav-link">پنل آرایشگاه من</RouterLink>
              <RouterLink to="/" exact-active-class="active" class="nav-link">فهرست آرایشگاه‌ها</RouterLink>
            </template>
          </template>

          <template v-else>
            <RouterLink to="/" exact-active-class="active" class="nav-link">صفحه اصلی</RouterLink>
            <a href="/#search-section" class="nav-link">جستجوی آرایشگاه</a>
            <a href="/#onboarding-section" class="nav-link">نحوه کار سامانه</a>
          </template>
        </nav>

        <div class="masthead-actions">
          <!-- Theme Switcher Button -->
          <button
            type="button"
            class="theme-toggle"
            :title="isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'"
            :aria-label="isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'"
            @click="toggleTheme"
          >
            <span class="theme-toggle-icon" aria-hidden="true">
              <svg v-if="isDark" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
              <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            </span>
            <span>{{ isDark ? 'حالت روشن' : 'حالت تاریک' }}</span>
          </button>

          <template v-if="auth.user">
            <!-- Notification Bell -->
            <NotificationBell />

            <!-- Wallet Balance Chip -->
            <RouterLink to="/wallet" class="nav-wallet" title="موجودی کیف پول و شارژ">
              <span class="nav-wallet-label">کیف پول:</span>
              <strong>{{ money(auth.user.walletBalance ?? 0) }}</strong>
            </RouterLink>

            <!-- Role Switcher (only shown if user holds > 1 role) -->
            <div v-if="canSwitchRole()" class="role-switcher">
              <span class="role-switcher-label">نقش:</span>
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

            <RouterLink to="/profile" class="nav-user">
              <span class="nav-avatar">{{ userInitial }}</span>
              <span>{{ auth.user.name || auth.user.mobile }}</span>
            </RouterLink>
            <button class="ghost btn-sm" @click="onLogout">خروج</button>
          </template>

          <RouterLink
            v-else
            to="/login"
            class="btn primary btn-sm"
          >
            ورود / ثبت‌نام
          </RouterLink>
        </div>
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
        <span>© ۱۴۰۵ سامانه هوشمند نوبت‌دهی آرایشگاه</span>
        <span>نوبت‌دهی دقیق ۵ دقیقه‌ای • تقویم شمسی • بدون معطلی در سالن</span>
      </div>
    </footer>
  </div>
</template>
