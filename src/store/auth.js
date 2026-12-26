import { reactive } from 'vue';
import { api } from '../api.js';
import { ROLE_ORDER } from '../utils/format.js';

export const auth = reactive({
  user: null,
  ready: false,
  justLoggedIn: false,
});

let authVersion = 0;

export async function loadUser() {
  const version = authVersion;
  try {
    const { user } = await api.get('/api/auth/me');
    if (version === authVersion) auth.user = user;
  } catch {
    if (version === authVersion) auth.user = null;
  } finally {
    if (version === authVersion) auth.ready = true;
  }
}

export const sendOtp = (mobile) => api.post('/api/auth/send-otp', { mobile });

export async function verifyOtp(mobile, code) {
  const version = ++authVersion;
  const result = await api.post('/api/auth/verify', { mobile, code });
  if (version !== authVersion) throw new Error('نشست کاربر تغییر کرده است');
  auth.user = result.user;
  auth.ready = true;
  auth.justLoggedIn = Boolean(result.user?.canSwitchRole);
  return result;
}

export async function switchRole(role) {
  const version = authVersion;
  let result;
  try {
    result = await api.patch('/api/auth/active-role', { role });
  } catch (err) {
    if (err.status === 404) {
      result = await api.post('/api/auth/switch-role', { role });
    } else {
      throw err;
    }
  }
  if (version !== authVersion) throw new Error('نشست کاربر تغییر کرده است');
  auth.user = result.user;
  auth.justLoggedIn = false;
  return result.user;
}

export function updateWalletBalance(balance) {
  if (auth.user && balance !== undefined && balance !== null) {
    auth.user.walletBalance = Number(balance);
  }
}

export async function refreshUser() {
  if (!auth.user) return;
  const version = authVersion;
  const userId = auth.user.id;
  try {
    const res = await api.get('/api/auth/me');
    if (version === authVersion && auth.user?.id === userId && res?.user?.id === userId) auth.user = res.user;
  } catch (err) {
    if (version === authVersion && err.status === 401) {
      authVersion += 1;
      auth.user = null;
      auth.justLoggedIn = false;
    }
  }
}

export async function logout() {
  authVersion += 1;
  auth.user = null;
  auth.ready = true;
  auth.justLoggedIn = false;
  await api.post('/api/auth/logout').catch(() => {});
}

export const activeRole = () => auth.user?.activeRole ?? 'customer';
export const hasRole = (role) => Boolean(auth.user?.roles?.includes(role));
export const isSuperAdmin = () => hasRole('superAdmin');
export const isAdmin = () => Boolean(auth.user?.roles?.some((r) => r === 'admin' || r === 'superAdmin'));
export const isOwner = () => hasRole('shopOwner');
export const isBarber = () => hasRole('barber');
export const canSwitchRole = () => Boolean(auth.user?.roles && auth.user.roles.length > 1);

export function orderedUserRoles() {
  const roles = auth.user?.roles ?? [];
  return ROLE_ORDER.filter((r) => roles.includes(r));
}

export function homePathForRole(role, user = auth.user) {
  if (role === 'admin' || role === 'superAdmin') return '/admin';
  if ((role === 'shopOwner' || role === 'barber') && user?.shopId) return `/shop/${user.shopId}/panel`;
  return '/';
}
