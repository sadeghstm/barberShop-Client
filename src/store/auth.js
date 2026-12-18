import { reactive } from 'vue';
import { api } from '../api.js';
import { ROLE_ORDER } from '../utils/format.js';

export const auth = reactive({
  user: null,
  ready: false,
  justLoggedIn: false,
});

export async function loadUser() {
  try {
    auth.user = (await api.get('/api/auth/me')).user;
  } catch {
    auth.user = null;
  }
  auth.ready = true;
}

export const sendOtp = (mobile) => api.post('/api/auth/send-otp', { mobile });

export async function verifyOtp(mobile, code) {
  const result = await api.post('/api/auth/verify', { mobile, code });
  auth.user = result.user;
  auth.ready = true;
  auth.justLoggedIn = Boolean(result.user?.canSwitchRole);
  return result;
}

export async function switchRole(role) {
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
  try {
    const res = await api.get('/api/auth/me');
    if (res?.user) auth.user = res.user;
  } catch {
    // ignore transient refresh failure
  }
}

export async function logout() {
  await api.post('/api/auth/logout').catch(() => {});
  auth.user = null;
  auth.justLoggedIn = false;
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
