<script setup>
import { ref, watch, onMounted } from 'vue';
import { api } from '../../api.js';
import { auth, isSuperAdmin } from '../../store/auth.js';
import { useAction } from '../../composables/useAction.js';
import { ROLE_LABELS, faNum } from '../../utils/format.js';
import Msg from '../../components/Msg.vue';
import Pager from '../../components/Pager.vue';

const LIMIT = 20;
const { error, notice, busy, run } = useAction();

const items = ref([]);
const total = ref(0);
const page = ref(1);
const search = ref('');

const load = async () => {
  const qs = new URLSearchParams({ page: page.value, limit: LIMIT });
  if (search.value.trim()) qs.set('search', search.value.trim());
  const data = await api.get(`/api/users?${qs}`);
  items.value = data.items;
  total.value = data.total;
};
onMounted(() => run(load));
watch(page, () => run(load));

function doSearch() {
  if (page.value === 1) run(load);
  else page.value = 1;
}

async function act(fn, success) {
  if (await run(fn, success)) {
    const message = notice.value;
    await run(load);
    notice.value = message;
  }
}

async function toggleActive(u) {
  const next = !u.isActive;
  if (!window.confirm(next ? 'این کاربر دوباره فعال شود؟' : 'این کاربر غیرفعال شود؟')) return;
  await act(async () => {
    try {
      await api.patch(`/api/users/${u.id}/active`, { isActive: next });
    } catch (err) {
      if (err.code === 'HAS_UPCOMING_APPOINTMENTS') {
        const count = err.details?.upcomingAppointments ?? '';
        const ok = window.confirm(`این کاربر به‌عنوان آرایشگر ${count} نوبت فعال آینده دارد. آیا نوبت‌ها لغو و کاربر غیرفعال شود؟`);
        if (!ok) return;
        await api.patch(`/api/users/${u.id}/active`, { isActive: false, forceCancel: true });
        return;
      }
      throw err;
    }
  }, next ? 'کاربر فعال شد' : 'کاربر غیرفعال شد');
}

const toggleAdmin = (u) => {
  const makeAdmin = !u.roles.includes('admin');
  const q = makeAdmin ? `به «${u.name || u.mobile}» نقش ادمین داده شود؟` : `نقش ادمین از «${u.name || u.mobile}» گرفته شود؟`;
  if (!window.confirm(q)) return;
  act(() => api.patch(`/api/users/${u.id}/roles`, { isAdmin: makeAdmin }), makeAdmin ? 'نقش ادمین اعطا شد' : 'نقش ادمین برداشته شد');
};

const isSelf = (u) => String(u.id) === String(auth.user.id);
const isTargetSuperAdmin = (u) => u.roles.includes('superAdmin');
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <div class="card">
    <h2 class="card-title">
      <span>کاربران و نقش‌ها</span>
      <span class="muted" style="font-family: var(--font-sans); font-weight: 400">{{ faNum(total) }} کاربر</span>
    </h2>

    <form class="row" style="margin-bottom: 16px" @submit.prevent="doSearch">
      <input v-model="search" placeholder="جستجو بر اساس نام یا شماره موبایل..." style="flex: 1" />
      <button class="btn-sm primary">جستجو</button>
      <button v-if="search" type="button" class="ghost btn-sm" @click="search = ''; doSearch()">پاک کردن</button>
    </form>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>موبایل</th>
            <th>نام</th>
            <th>نقش‌ها و آرایشگاه</th>
            <th>وضعیت</th>
            <th>عملیات</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in items" :key="u.id">
            <td><span class="ltr" style="font-weight: 500">{{ u.mobile }}</span></td>
            <td>{{ u.name || '—' }}</td>
            <td>
              <div class="row" style="gap: 4px">
                <span v-for="r in u.roles" :key="r" class="badge">{{ ROLE_LABELS[r] ?? r }}</span>
                <span v-if="u.barber" class="badge owner">
                  {{ u.barber.isOwner ? 'مالک' : 'آرایشگر' }} {{ u.barber.shopName }}
                </span>
              </div>
            </td>
            <td>
              <span class="badge" :class="u.isActive ? 'completed' : 'cancelled'">
                {{ u.isActive ? 'فعال' : 'غیرفعال' }}
              </span>
            </td>
            <td class="td-actions">
              <div v-if="!isSelf(u)" class="row">
                <button
                  v-if="isSuperAdmin() && !isTargetSuperAdmin(u)"
                  class="btn-sm"
                  :disabled="busy"
                  @click="toggleAdmin(u)"
                >
                  {{ u.roles.includes('admin') ? 'برداشتن ادمین' : 'ادمین کردن' }}
                </button>
                <button
                  :class="u.isActive ? 'danger btn-sm' : 'ok-btn btn-sm'"
                  :disabled="busy"
                  @click="toggleActive(u)"
                >
                  {{ u.isActive ? 'غیرفعال' : 'فعال‌سازی' }}
                </button>
              </div>
              <span v-else class="muted" style="font-size: 0.8rem">حساب شما</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <Pager :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
  </div>
</template>
