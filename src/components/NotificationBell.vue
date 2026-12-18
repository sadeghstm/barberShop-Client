<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { auth } from '../store/auth.js';
import {
  notificationStore,
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../store/notifications.js';
import { faNum, NOTIFICATION_META } from '../utils/format.js';
import { tehranTodayKey, formatJalaliShort, tehranTimeHHMM } from '../utils/jalali.js';

const router = useRouter();
const dropdownOpen = ref(false);
const rootRef = ref(null);

const unreadCount = computed(() => notificationStore.unreadCount);
const recentItems = computed(() => notificationStore.items.slice(0, 6));

function formatNotifTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = tehranTodayKey(d);
  return `${formatJalaliShort(day)} — ${tehranTimeHHMM(iso, true)}`;
}

function metaOf(type) {
  return NOTIFICATION_META[type] || { label: 'اعلان سامانه', tone: '', icon: '•' };
}

async function toggleDropdown() {
  dropdownOpen.value = !dropdownOpen.value;
  if (dropdownOpen.value) {
    await fetchNotifications({ page: 1, limit: 6, unreadOnly: false });
  }
}

function closeDropdown() {
  dropdownOpen.value = false;
}

async function onItemClick(n) {
  if (!n.isRead) {
    await markNotificationRead(n.id).catch(() => {});
  }
  dropdownOpen.value = false;

  if (n.type === 'cancelRequest.received' && n.appointmentId) {
    router.push({ path: '/appointments', query: { focus: n.appointmentId } });
    return;
  }
  if (n.type === 'cancelRequest.responded' && n.shopId) {
    router.push(`/shop/${n.shopId}/panel`);
    return;
  }
  if (n.type === 'review.replied' && n.shopId) {
    router.push(`/shops/${n.shopId}#reviews`);
    return;
  }
  if (n.appointmentId && auth.user?.activeRole === 'customer') {
    router.push({ path: '/appointments', query: { focus: n.appointmentId } });
    return;
  }
  if (n.shopId && (auth.user?.activeRole === 'shopOwner' || auth.user?.activeRole === 'barber')) {
    router.push(`/shop/${n.shopId}/panel`);
    return;
  }
  router.push('/notifications');
}

async function readAll() {
  await markAllNotificationsRead().catch(() => {});
}

function onDocClick(e) {
  if (dropdownOpen.value && rootRef.value && !rootRef.value.contains(e.target)) {
    dropdownOpen.value = false;
  }
}

function onKeydown(e) {
  if (e.key === 'Escape' && dropdownOpen.value) {
    dropdownOpen.value = false;
  }
}

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeydown);
  }
});

onUnmounted(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onKeydown);
  }
});
</script>

<template>
  <div ref="rootRef" class="notif-bell-wrap">
    <button
      type="button"
      class="notif-bell-btn"
      :class="{ active: dropdownOpen }"
      :aria-expanded="dropdownOpen"
      aria-label="اعلان‌های سامانه"
      title="مرکز اعلان‌ها"
      @click="toggleDropdown"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      <span v-if="unreadCount > 0" class="notif-count-badge">
        {{ unreadCount > 99 ? '+۹۹' : faNum(unreadCount) }}
      </span>
    </button>

    <div v-if="dropdownOpen" class="notif-popover" role="region" aria-label="اعلان‌های اخیر">
      <div class="notif-popover-head">
        <strong>اعلان‌ها <span v-if="unreadCount > 0" class="muted">({{ faNum(unreadCount) }} خوانده‌نشده)</span></strong>
        <button
          v-if="unreadCount > 0"
          type="button"
          class="ghost btn-sm"
          @click="readAll"
        >
          خواندن همه
        </button>
      </div>

      <div v-if="notificationStore.loading" class="loading-state" style="padding: 24px">
        <span class="spinner" aria-hidden="true"></span>
        <span>در حال دریافت...</span>
      </div>

      <div v-else-if="recentItems.length === 0" class="notif-empty">
        اعلانی برای نمایش وجود ندارد.
      </div>

      <div v-else class="notif-list">
        <button
          v-for="n in recentItems"
          :key="n.id"
          type="button"
          class="notif-item"
          :class="{ unread: !n.isRead }"
          @click="onItemClick(n)"
        >
          <span class="notif-icon-chip" :class="metaOf(n.type).tone" aria-hidden="true">
            {{ metaOf(n.type).icon }}
          </span>
          <div class="notif-item-body">
            <div class="notif-item-title">
              <span>{{ n.title || metaOf(n.type).label }}</span>
              <span v-if="!n.isRead" class="notif-unread-label">جدید</span>
            </div>
            <p class="notif-item-msg">{{ n.message }}</p>
            <div class="notif-item-foot">
              <span class="muted">{{ formatNotifTime(n.createdAt) }}</span>
              <span
                v-if="n.type === 'cancelRequest.received' && n.appointmentId"
                class="notif-action-hint"
              >
                پاسخ به درخواست لغو ←
              </span>
            </div>
          </div>
        </button>
      </div>

      <div class="notif-popover-foot">
        <RouterLink to="/notifications" class="btn-sm" @click="closeDropdown">
          مشاهده همه اعلان‌ها ←
        </RouterLink>
      </div>
    </div>
  </div>
</template>
