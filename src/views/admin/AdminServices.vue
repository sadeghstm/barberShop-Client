<script setup>
import { ref, onMounted } from 'vue';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import { faNum } from '../../utils/format.js';
import Msg from '../../components/Msg.vue';

const { error, notice, busy, run } = useAction();

const items = ref([]);
const form = ref({ title: '', description: '' });
const editingId = ref(null);
const editForm = ref({ title: '', description: '' });

const load = async () => {
  items.value = (await api.get('/api/services?includeInactive=true')).items;
};
onMounted(() => run(load));

async function act(fn, success) {
  if (await run(fn, success)) {
    const message = notice.value;
    await run(load);
    notice.value = message;
  }
}

const create = () =>
  act(async () => {
    await api.post('/api/services', form.value);
    form.value = { title: '', description: '' };
  }, 'خدمت جدید ساخته شد');

function startEdit(s) {
  editingId.value = s.id;
  editForm.value = { title: s.title, description: s.description ?? '' };
}

const saveEdit = (s) =>
  act(async () => {
    await api.patch(`/api/services/${s.id}`, {
      title: editForm.value.title.trim(),
      description: editForm.value.description.trim(),
    });
    editingId.value = null;
  }, 'خدمت ویرایش شد');

const deactivate = (s) => window.confirm(`«${s.title}» غیرفعال شود؟`) && act(() => api.delete(`/api/services/${s.id}`), 'خدمت غیرفعال شد');
const activate = (s) => act(() => api.patch(`/api/services/${s.id}`, { isActive: true }), 'خدمت دوباره فعال شد');
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <div class="card">
    <h2 class="card-title">
      <span>کاتالوگ خدمات سراسری</span>
      <span class="muted" style="font-family: var(--font-sans); font-weight: 400">{{ faNum(items.length) }} خدمت</span>
    </h2>

    <div v-if="items.length === 0" class="empty-state">
      <p>هنوز خدمتی ثبت نشده است.</p>
    </div>

    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>عنوان و توضیحات</th>
            <th>وضعیت</th>
            <th>عملیات</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in items" :key="s.id">
            <td>
              <form v-if="editingId === s.id" class="row" @submit.prevent="saveEdit(s)">
                <input v-model="editForm.title" style="max-width: 200px" required />
                <input v-model="editForm.description" placeholder="توضیح" style="max-width: 240px" />
                <button class="primary btn-sm" :disabled="busy">ذخیره</button>
                <button type="button" class="ghost btn-sm" @click="editingId = null">لغو</button>
              </form>
              <template v-else>
                <div style="font-weight: 600">{{ s.title }}</div>
                <div v-if="s.description" class="muted">{{ s.description }}</div>
              </template>
            </td>
            <td>
              <span class="badge" :class="s.isActive ? 'completed' : 'cancelled'">
                {{ s.isActive ? 'فعال' : 'غیرفعال' }}
              </span>
            </td>
            <td class="td-actions">
              <div class="row">
                <button class="btn-sm" :disabled="busy" @click="startEdit(s)">ویرایش</button>
                <button v-if="s.isActive" class="danger btn-sm" :disabled="busy" @click="deactivate(s)">غیرفعال</button>
                <button v-else class="ok-btn btn-sm" :disabled="busy" @click="activate(s)">فعال‌سازی</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h2 class="card-title">افزودن خدمت جدید</h2>
    <form class="form-grid" @submit.prevent="create">
      <div class="field">
        <label>عنوان خدمت</label>
        <input v-model="form.title" placeholder="مثلاً اصلاح موی کلاسیک" required />
      </div>
      <div class="field">
        <label>توضیح کوتاه (اختیاری)</label>
        <input v-model="form.description" placeholder="توضیح تکمیلی درباره این خدمت" />
      </div>
      <div class="span-2">
        <button class="primary" :disabled="busy">ثبت خدمت</button>
      </div>
    </form>
  </div>
</template>
