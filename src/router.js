import { createRouter, createWebHistory } from 'vue-router';
import { auth, loadUser, isAdmin, isOwner } from './store/auth.js';

import ShopsView from './views/ShopsView.vue';
import ShopDetailView from './views/ShopDetailView.vue';
import LoginView from './views/LoginView.vue';
import MyAppointmentsView from './views/MyAppointmentsView.vue';
import ProfileView from './views/ProfileView.vue';

import PanelLayout from './views/panel/PanelLayout.vue';
import PanelAppointments from './views/panel/PanelAppointments.vue';
import PanelBarbers from './views/panel/PanelBarbers.vue';
import PanelPrices from './views/panel/PanelPrices.vue';
import PanelSettings from './views/panel/PanelSettings.vue';

import AdminLayout from './views/admin/AdminLayout.vue';
import AdminShops from './views/admin/AdminShops.vue';
import AdminServices from './views/admin/AdminServices.vue';
import AdminUsers from './views/admin/AdminUsers.vue';

const routes = [
  { path: '/', name: 'shops', component: ShopsView },
  { path: '/shops/:id', name: 'shop', component: ShopDetailView },
  { path: '/login', name: 'login', component: LoginView },
  { path: '/appointments', name: 'appointments', component: MyAppointmentsView, meta: { requiresAuth: true } },
  { path: '/profile', name: 'profile', component: ProfileView, meta: { requiresAuth: true } },
  {
    path: '/shop/:shopId/panel',
    component: PanelLayout,
    meta: { requiresAuth: true, shopAccess: true },
    children: [
      { path: '', component: PanelAppointments },
      { path: 'barbers', component: PanelBarbers, meta: { ownerOnly: true } },
      { path: 'prices', component: PanelPrices, meta: { ownerOnly: true } },
      { path: 'settings', component: PanelSettings, meta: { ownerOnly: true } },
    ],
  },
  {
    path: '/admin',
    component: AdminLayout,
    meta: { requiresAuth: true, adminOnly: true },
    children: [
      { path: '', component: AdminShops },
      { path: 'services', component: AdminServices },
      { path: 'users', component: AdminUsers },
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
