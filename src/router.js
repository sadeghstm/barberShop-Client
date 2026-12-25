import { createRouter, createWebHistory } from 'vue-router';
import { auth, loadUser, isAdmin, isOwner } from './store/auth.js';

import ShopsView from './views/ShopsView.vue';
import ShopDetailView from './views/ShopDetailView.vue';
import LoginView from './views/LoginView.vue';
import MyAppointmentsView from './views/MyAppointmentsView.vue';
import ProfileView from './views/ProfileView.vue';
import WalletView from './views/WalletView.vue';
import NotificationsView from './views/NotificationsView.vue';
import FavoritesView from './views/FavoritesView.vue';

import PanelLayout from './views/panel/PanelLayout.vue';
import PanelAppointments from './views/panel/PanelAppointments.vue';
import PanelLeaves from './views/panel/PanelLeaves.vue';
import PanelBarbers from './views/panel/PanelBarbers.vue';
import PanelPrices from './views/panel/PanelPrices.vue';
import PanelSettings from './views/panel/PanelSettings.vue';
import PanelReports from './views/panel/PanelReports.vue';
import PanelReviews from './views/panel/PanelReviews.vue';

import AdminLayout from './views/admin/AdminLayout.vue';
import AdminOverview from './views/admin/AdminOverview.vue';
import AdminShops from './views/admin/AdminShops.vue';
import AdminServices from './views/admin/AdminServices.vue';
import AdminUsers from './views/admin/AdminUsers.vue';
import AdminReports from './views/admin/AdminReports.vue';
import AuditLogsView from './views/shared/AuditLogsView.vue';

const routes = [
  { path: '/', name: 'shops', component: ShopsView },
  { path: '/shops/:id', name: 'shop', component: ShopDetailView },
  { path: '/login', name: 'login', component: LoginView },
  { path: '/appointments', name: 'appointments', component: MyAppointmentsView, meta: { requiresAuth: true } },
  { path: '/favorites', name: 'favorites', component: FavoritesView, meta: { requiresAuth: true } },
  { path: '/wallet', name: 'wallet', component: WalletView, meta: { requiresAuth: true } },
  { path: '/notifications', name: 'notifications', component: NotificationsView, meta: { requiresAuth: true } },
  { path: '/profile', name: 'profile', component: ProfileView, meta: { requiresAuth: true } },
  {
    path: '/shop/:shopId/panel',
    component: PanelLayout,
    meta: { requiresAuth: true, shopAccess: true },
    children: [
      { path: '', component: PanelAppointments },
      { path: 'leaves', component: PanelLeaves },
      { path: 'barbers', component: PanelBarbers, meta: { ownerOnly: true } },
      { path: 'prices', component: PanelPrices, meta: { ownerOnly: true } },
      { path: 'reviews', component: PanelReviews, meta: { ownerOnly: true } },
      { path: 'reports', component: PanelReports, meta: { ownerOnly: true } },
      { path: 'audit-logs', component: AuditLogsView, meta: { ownerOnly: true }, props: { mode: 'shop' } },
      { path: 'settings', component: PanelSettings, meta: { ownerOnly: true } },
    ],
  },
  {
    path: '/admin',
    component: AdminLayout,
    meta: { requiresAuth: true, adminOnly: true },
    children: [
      { path: '', component: AdminOverview },
      { path: 'shops', component: AdminShops },
      { path: 'services', component: AdminServices },
      { path: 'users', component: AdminUsers },
      { path: 'reports', component: AdminReports },
      { path: 'audit-logs', component: AuditLogsView, props: { mode: 'admin' } },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach(async (to) => {
  if (!auth.ready) await loadUser();

  const need = (key) => to.matched.some((r) => r.meta[key]);

  if (need('requiresAuth') && !auth.user) return { name: 'login', query: { redirect: to.fullPath } };
  if (need('adminOnly') && !isAdmin()) return { name: 'shops' };

  if (need('shopAccess')) {
    const sameShop = auth.user.shopId && String(auth.user.shopId) === to.params.shopId;
    if (!isAdmin() && !sameShop) return { name: 'shops' };
    if (need('ownerOnly') && !isAdmin() && !isOwner()) return { path: `/shop/${to.params.shopId}/panel` };
  }
});

export default router;
