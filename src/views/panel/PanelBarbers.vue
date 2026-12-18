<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import { faNum } from '../../utils/format.js';
import Msg from '../../components/Msg.vue';
import BlockerModal from '../../components/BlockerModal.vue';

const route = useRoute();
const base = computed(() => `/api/shops/${route.params.shopId}/barbers`);
const { error, notice, busy, run } = useAction();

const items = ref([]);
const form = ref({ mobile: '', displayName: '' });
const editingId = ref(null);
const editName = ref('');

const blocker = ref({
  open: false,
  title: '',
  message: '',
  details: null,
  barber: null,
});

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
  let blocked = false;
  const ok = await run(async () => {
    try {
      const res = await api.delete(`${base.value}/${b.id}`);
      return res || true;
    } catch (err) {
      if (err.code === 'HAS_UPCOMING_APPOINTMENTS') {
        blocked = true;
        blocker.value = {
          open: true,
          title: `تداخل غیرفعال‌سازی «${b.displayName}» با نوبت‌های آینده`,
          message: err.message,
          details: err.details || {},
          barber: b,
        };
        return undefined;
      }
      throw err;
    }
  }, 'آرایشگر غیرفعال شد');

  if (ok && !blocked) {
    const message = notice.value;
    await run(load);
    notice.value = message;
  }
}

async function confirmForceDeactivate({ cancelReason }) {
  const b = blocker.value.barber;
  if (!b) return;
  const ok = await run(async () => {
    const res = await api.delete(
      `${base.value}/${b.id}?forceCancel=true&cancelReason=${encodeURIComponent(cancelReason)}`,
      { forceCancel: true, cancelReason },
    );
    blocker.value.open = false;
    blocker.value.barber = null;
    return res || true;
  }, `نوبت‌های آینده لغو شد و «${b.displayName}» غیرفعال گردید`);

  if (ok) {
    const message = notice.value;
    await run(load);
    notice.value = message;
  }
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
        <input v-model="form.mobile" class="ltr" inputmode="numeric" placeholder="۰۹۱۲۳۴۵۶۷۸۹" required />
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

  <BlockerModal
    :open="blocker.open"
    :title="blocker.title"
    :message="blocker.message"
    :details="blocker.details"
    :busy="busy"
    @close="blocker.open = false"
    @confirm-force="confirmForceDeactivate"
  />
</template>
