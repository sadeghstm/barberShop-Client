<script setup>
import { ref, watch, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { auth } from '../store/auth.js';
import {
  notificationStore,
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../store/notifications.js';
import { faNum, NOTIFICATION_META } from '../utils/format.js';
import { tehranTodayKey, formatJalaliFull, tehranTimeHHMM } from '../utils/jalali.js';
import Pager from '../components/Pager.vue';

const router = useRouter();
const LIMIT = 20;
const page = ref(1);
const unreadOnly = ref(false);
const busy = ref(false);

async function load() {
  await fetchNotifications({ page: page.value, limit: LIMIT, unreadOnly: unreadOnly.value });
}

onMounted(load);
watch([page, unreadOnly], load);

function setFilter(onlyUnread) {
  unreadOnly.value = onlyUnread;
  page.value = 1;
}

function metaOf(type) {
  return NOTIFICATION_META[type] || { label: 'اعلان سامانه', tone: '', icon: '•' };
}

function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${formatJalaliFull(tehranTodayKey(d))} — ساعت ${tehranTimeHHMM(iso, true)}`;
}

async function readOne(n) {
  if (n.isRead) return;
  busy.value = true;
  try {
    await markNotificationRead(n.id);
  } finally {
    busy.value = false;
  }
}

async function readAll() {
  busy.value = true;
  try {
    await markAllNotificationsRead();
    if (unreadOnly.value) await load();
  } finally {
    busy.value = false;
  }
}

async function openTarget(n) {
  await readOne(n);
  if (n.type === 'cancelRequest.received' && n.appointmentId) {
    router.push({ path: '/appointments', query: { focus: n.appointmentId } });
  } else if (n.type === 'cancelRequest.responded' && n.shopId) {
    router.push(`/shop/${n.shopId}/panel`);
  } else if (n.type === 'review.replied' && n.shopId) {
    router.push(`/shops/${n.shopId}#reviews`);
  } else if (n.appointmentId && auth.user?.activeRole === 'customer') {
    router.push({ path: '/appointments', query: { focus: n.appointmentId } });
  } else if (n.shopId) {
    router.push(`/shop/${n.shopId}/panel`);
  }
}
</script>

<template>
  <div class="page-head with-actions">
    <div>
      <span class="page-kicker">پیام‌ها و رویدادهای زنده نوبت</span>
      <h1>مرکز اعلان‌ها</h1>
    </div>

    <div class="row">
      <div class="mode-switch">
        <button type="button" :class="{ active: !unreadOnly }" @click="setFilter(false)">
          همه اعلان‌ها ({{ faNum(notificationStore.total) }})
        </button>
        <button type="button" :class="{ active: unreadOnly }" @click="setFilter(true)">
          خوانده‌نشده ({{ faNum(notificationStore.unreadCount) }})
        </button>
      </div>

      <button
        v-if="notificationStore.unreadCount > 0"
        type="button"
        class="primary btn-sm"
        :disabled="busy"
        @click="readAll"
      >
        علامت‌گذاری همه به‌عنوان خوانده‌شده
      </button>
    </div>
  </div>

  <div v-if="notificationStore.error" class="alert error">{{ notificationStore.error }}</div>

  <div v-if="notificationStore.loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال بارگذاری اعلان‌ها...</span>
  </div>

  <div v-else-if="notificationStore.items.length === 0" class="empty-state">
    <p>{{ unreadOnly ? 'هیچ اعلان خوانده‌نشده‌ای ندارید.' : 'هنوز اعلانی برای حساب شما ثبت نشده است.' }}</p>
  </div>

  <div v-else class="notif-page-list">
    <article
      v-for="n in notificationStore.items"
      :key="n.id"
      class="ticket"
      :class="{ 'notif-card-unread': !n.isRead }"
    >
      <div class="ticket-top">
        <div class="row" style="gap: 12px">
          <span class="notif-icon-chip lg" :class="metaOf(n.type).tone" aria-hidden="true">
            {{ metaOf(n.type).icon }}
          </span>
          <div>
            <div class="ticket-title">{{ n.title || metaOf(n.type).label }}</div>
            <div class="muted" style="font-size: 0.82rem; margin-top: 2px">
              {{ formatDateTime(n.createdAt) }}
            </div>
          </div>
        </div>

        <div class="row" style="gap: 8px">
          <span class="badge" :class="metaOf(n.type).tone">{{ metaOf(n.type).label }}</span>
          <span v-if="!n.isRead" class="badge pendingPayment">خوانده‌نشده</span>
          <span v-else class="badge completed">خوانده‌شده</span>
        </div>
      </div>

      <p style="margin: 8px 0 0; line-height: 1.7; color: var(--ink-soft)">{{ n.message }}</p>

      <div class="ticket-foot">
        <div class="row">
          <button
            v-if="n.type === 'cancelRequest.received' && n.appointmentId"
            type="button"
            class="primary btn-sm"
            @click="openTarget(n)"
          >
            پاسخ به درخواست لغو نوبت ←
          </button>
          <button
            v-else-if="n.appointmentId || n.shopId"
            type="button"
            class="btn-sm"
            @click="openTarget(n)"
          >
            مشاهده جزئیات ←
          </button>
        </div>

        <button
          v-if="!n.isRead"
          type="button"
          class="ghost btn-sm"
          :disabled="busy"
          @click="readOne(n)"
        >
          علامت خوانده‌شده
        </button>
      </div>
    </article>

    <Pager
      :page="page"
      :total="notificationStore.total"
      :limit="LIMIT"
      @change="(p) => (page = p)"
    />
  </div>
</template>
