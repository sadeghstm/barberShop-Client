<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import { faNum } from '../../utils/format.js';
import Msg from '../../components/Msg.vue';

const route = useRoute();
const base = computed(() => `/api/shops/${route.params.shopId}/barbers`);
const { error, notice, busy, run } = useAction();

const items = ref([]);
const form = ref({ mobile: '', displayName: '' });
const editingId = ref(null);
const editName = ref('');

const load = async () => {
  items.value = (await api.get(`${base.value}?includeInactive=true`)).items;
};
onMounted(() => run(load));

async function act(fn, success) {
  if (await run(fn, success)) {
    const message = notice.value;
    await run(load);
    notice.value = message;
  }
}

const add = () =>
  act(async () => {
    await api.post(base.value, form.value);
    form.value = { mobile: '', displayName: '' };
  }, 'آرایشگر اضافه شد');

function startRename(b) {
  editingId.value = b.id;
  editName.value = b.displayName;
}

const saveRename = (b) =>
  act(async () => {
    await api.patch(`${base.value}/${b.id}`, { displayName: editName.value.trim() });
    editingId.value = null;
  }, 'نام نمایشی آرایشگر تغییر کرد');

async function deactivate(b) {
  if (!window.confirm(`«${b.displayName}» غیرفعال شود؟`)) return;
  await act(async () => {
    try {
      await api.delete(`${base.value}/${b.id}`);
    } catch (err) {
      if (err.code === 'HAS_UPCOMING_APPOINTMENTS') {
        const count = err.details?.upcomingAppointments ?? '';
        const ok = window.confirm(`این آرایشگر ${count} نوبت فعال آینده دارد. آیا همه آن‌ها لغو شوند و آرایشگر غیرفعال گردد؟`);
        if (!ok) return;
        await api.delete(`${base.value}/${b.id}?forceCancel=true`);
        return;
      }
      throw err;
    }
  }, 'آرایشگر غیرفعال شد');
}

const activate = (b) => act(() => api.patch(`${base.value}/${b.id}/activate`), 'آرایشگر دوباره فعال شد');
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <div class="card">
    <h2 class="card-title">
      <span>آرایشگران و کارکنان</span>
      <span class="muted" style="font-family: var(--font-sans); font-weight: 400">{{ faNum(items.length) }} نفر</span>
    </h2>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>نام نمایشی</th>
            <th>موبایل</th>
            <th>نقش</th>
            <th>وضعیت</th>
            <th>عملیات</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in items" :key="b.id">
            <td>
              <form v-if="editingId === b.id" class="row" @submit.prevent="saveRename(b)">
                <input v-model="editName" style="max-width: 180px" />
                <button class="primary btn-sm" :disabled="busy">ذخیره</button>
                <button type="button" class="ghost btn-sm" @click="editingId = null">لغو</button>
              </form>
              <strong v-else>{{ b.displayName }}</strong>
            </td>
            <td><span class="ltr muted">{{ b.mobile || '—' }}</span></td>
            <td>
              <span v-if="b.isOwner" class="badge owner">مالک</span>
              <span v-else class="badge">آرایشگر</span>
            </td>
            <td>
              <span class="badge" :class="b.isActive ? 'completed' : 'cancelled'">
                {{ b.isActive ? 'فعال' : 'غیرفعال' }}
              </span>
            </td>
            <td class="td-actions">
              <div class="row">
                <button v-if="b.isActive" class="btn-sm" :disabled="busy" @click="startRename(b)">ویرایش نام</button>
                <button v-if="b.isActive && !b.isOwner" class="danger btn-sm" :disabled="busy" @click="deactivate(b)">غیرفعال</button>
                <button v-if="!b.isActive" class="ok-btn btn-sm" :disabled="busy" @click="activate(b)">فعال‌سازی مجدد</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2 class="card-title">افزودن آرایشگر جدید</h2>
    <form class="form-grid" @submit.prevent="add">
      <div class="field">
        <label>شماره موبایل</label>
        <input v-model="form.mobile" class="ltr" inputmode="numeric" placeholder="09123456789" required />
      </div>
      <div class="field">
        <label>نام نمایشی</label>
        <input v-model="form.displayName" placeholder="مثلاً رضا محمدی" required />
      </div>
      <div class="span-2">
        <button class="primary" :disabled="busy">افزودن آرایشگر</button>
      </div>
    </form>
  </div>
</template>
