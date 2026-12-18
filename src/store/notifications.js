import { reactive } from 'vue';
import { api } from '../api.js';
import { auth } from './auth.js';

export const notificationStore = reactive({
  items: [],
  unreadCount: 0,
  total: 0,
  loading: false,
  error: '',
});

let pollTimer = null;

export async function fetchNotifications({ page = 1, limit = 10, unreadOnly = false } = {}) {
  if (!auth.user) {
    resetNotifications();
    return null;
  }
  notificationStore.loading = true;
  notificationStore.error = '';
  try {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      unreadOnly: String(Boolean(unreadOnly)),
    });
    const data = await api.get(`/api/notifications?${qs}`);
    notificationStore.items = data.items || [];
    notificationStore.unreadCount = Number(data.unreadCount ?? 0);
    notificationStore.total = Number(data.total ?? notificationStore.items.length);
    return data;
  } catch (err) {
    notificationStore.error = err.message;
    return null;
  } finally {
    notificationStore.loading = false;
  }
}

export async function refreshUnreadCount() {
  if (!auth.user) {
    resetNotifications();
    return;
  }
  try {
    const data = await api.get('/api/notifications?page=1&limit=5&unreadOnly=false');
    notificationStore.unreadCount = Number(data.unreadCount ?? 0);
    if (!notificationStore.items.length && Array.isArray(data.items)) {
      notificationStore.items = data.items;
      notificationStore.total = Number(data.total ?? data.items.length);
    }
  } catch {
    // Silent background poll
  }
}

export async function markNotificationRead(id) {
  const res = await api.patch(`/api/notifications/${id}/read`);
  const target = notificationStore.items.find((n) => String(n.id) === String(id));
  if (target && !target.isRead) {
    target.isRead = true;
    target.readAt = res?.notification?.readAt || new Date().toISOString();
    notificationStore.unreadCount = Math.max(0, notificationStore.unreadCount - 1);
  } else {
    await refreshUnreadCount();
  }
  return res?.notification;
}

export async function markAllNotificationsRead() {
  const res = await api.post('/api/notifications/read-all');
  const now = new Date().toISOString();
  notificationStore.items.forEach((n) => {
    if (!n.isRead) {
      n.isRead = true;
      n.readAt = now;
    }
  });
  notificationStore.unreadCount = 0;
  return res;
}

export function resetNotifications() {
  notificationStore.items = [];
  notificationStore.unreadCount = 0;
  notificationStore.total = 0;
  notificationStore.error = '';
}

export function startNotificationPolling() {
  stopNotificationPolling();
  if (typeof window === 'undefined') return;
  if (auth.user) refreshUnreadCount();
  pollTimer = setInterval(() => {
    if (auth.user) {
      refreshUnreadCount();
    }
  }, 30000);
}

export function stopNotificationPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}
