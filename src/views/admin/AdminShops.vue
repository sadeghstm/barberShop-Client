<script setup>
import { ref, watch, onMounted } from 'vue';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import { faNum } from '../../utils/format.js';
import Msg from '../../components/Msg.vue';
import Pager from '../../components/Pager.vue';
import LocationPicker from '../../components/LocationPicker.vue';
import BlockerModal from '../../components/BlockerModal.vue';

const LIMIT = 20;
const { error, notice, busy, run } = useAction();

const items = ref([]);
const total = ref(0);
const page = ref(1);

const blocker = ref({
  open: false,
  title: '',
  message: '',
  details: null,
  shop: null,
});

const emptyForm = () => ({ name: '', slug: '', province: '', city: '', address: '', phone: '', ownerName: '', ownerMobile: '' });
const form = ref(emptyForm());

// Inline Edit Shop
const editingShop = ref(null);
const editShopForm = ref({ name: '', province: '', city: '', address: '', phone: '' });

// Inline Transfer / Edit Owner
const ownerShop = ref(null);
const ownerForm = ref({ ownerName: '', ownerMobile: '' });

const load = async () => {
  const data = await api.get(`/api/shops?includeInactive=true&page=${page.value}&limit=${LIMIT}`);
  items.value = data.items;
  total.value = data.total;
};
onMounted(() => run(load));
watch(page, () => run(load));

async function act(fn, success) {
  if (await run(fn, success)) {
    const message = notice.value;
    await run(load);
    notice.value = message;
  }
}

const create = () =>
  act(async () => {
    await api.post('/api/shops', form.value);
    form.value = emptyForm();
  }, 'آرایشگاه جدید ساخته شد');

function startEditShop(s) {
  ownerShop.value = null;
  editingShop.value = s;
  editShopForm.value = {
    name: s.name,
    province: s.province || '',
    city: s.city || '',
    address: s.address || '',
    phone: s.phone || '',
  };
}

const saveEditShop = () =>
  act(async () => {
    await api.patch(`/api/shops/${editingShop.value.id}`, editShopForm.value);
    editingShop.value = null;
  }, 'مشخصات آرایشگاه ویرایش شد');

function startOwnerTransfer(s) {
  editingShop.value = null;
  ownerShop.value = s;
  ownerForm.value = {
    ownerName: s.owner?.displayName || '',
    ownerMobile: s.owner?.mobile || '',
  };
}

const saveOwner = () =>
  act(async () => {
    await api.patch(`/api/shops/${ownerShop.value.id}/owner`, ownerForm.value);
    ownerShop.value = null;
  }, 'اطلاعات مالک آرایشگاه به‌روزرسانی شد');

async function deactivate(s) {
  if (!window.confirm(`آرایشگاه «${s.name}» غیرفعال شود؟`)) return;
  let blocked = false;
  const ok = await run(async () => {
    try {
      const res = await api.delete(`/api/shops/${s.id}`);
      return res || true;
    } catch (err) {
      if (err.code === 'HAS_UPCOMING_APPOINTMENTS') {
        blocked = true;
        blocker.value = {
          open: true,
          title: `تداخل غیرفعال‌سازی آرایشگاه «${s.name}» با نوبت‌های آینده`,
          message: err.message,
          details: err.details || {},
          shop: s,
        };
        return undefined;
      }
      throw err;
    }
  }, 'آرایشگاه غیرفعال شد');

  if (ok && !blocked) {
    const message = notice.value;
    await run(load);
    notice.value = message;
  }
}

async function confirmForceDeactivate({ cancelReason }) {
  const s = blocker.value.shop;
  if (!s) return;
  const ok = await run(async () => {
    const res = await api.delete(
      `/api/shops/${s.id}?forceCancel=true&cancelReason=${encodeURIComponent(cancelReason)}`,
      { forceCancel: true, cancelReason },
    );
    blocker.value.open = false;
    blocker.value.shop = null;
    return res || true;
  }, `نوبت‌های آینده لغو شد و آرایشگاه «${s.name}» غیرفعال گردید`);

  if (ok) {
    const message = notice.value;
    await run(load);
    notice.value = message;
  }
}

const activate = (s) => act(() => api.patch(`/api/shops/${s.id}/activate`), 'آرایشگاه دوباره فعال شد');
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <div class="card">
    <h2 class="card-title">
      <span>آرایشگاه‌ها و مالکان</span>
      <span class="muted" style="font-family: var(--font-sans); font-weight: 400">{{ faNum(total) }} مورد</span>
    </h2>

    <div v-if="items.length === 0" class="empty-state">
      <p>هنوز آرایشگاهی ثبت نشده است.</p>
    </div>

    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>آرایشگاه</th>
            <th>موقعیت</th>
            <th>مالک</th>
            <th>وضعیت</th>
            <th>عملیات</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in items" :key="s.id">
            <td>
              <div style="font-weight: 600">{{ s.name }}</div>
              <div class="muted ltr" style="font-size: 0.78rem">{{ s.slug }}</div>
            </td>
            <td>
              <span class="badge">{{ [s.province, s.city].filter(Boolean).join('، ') || '—' }}</span>
            </td>
            <td>
              <div v-if="s.owner">
                <div style="font-weight: 500">{{ s.owner.displayName }}</div>
                <div class="muted ltr" style="font-size: 0.78rem">{{ s.owner.mobile }}</div>
              </div>
              <span v-else class="muted">—</span>
            </td>
            <td>
              <span class="badge" :class="s.isActive ? 'completed' : 'cancelled'">
                {{ s.isActive ? 'فعال' : 'غیرفعال' }}
              </span>
            </td>
            <td class="td-actions">
              <div class="row">
                <RouterLink :to="`/shop/${s.id}/panel`" class="btn btn-sm">پنل</RouterLink>
                <button v-if="s.isActive" class="btn-sm" :disabled="busy" @click="startEditShop(s)">ویرایش</button>
                <button v-if="s.isActive" class="btn-sm" :disabled="busy" @click="startOwnerTransfer(s)">تغییر مالک</button>
                <button v-if="s.isActive" class="danger btn-sm" :disabled="busy" @click="deactivate(s)">غیرفعال</button>
                <button v-else class="ok-btn btn-sm" :disabled="busy" @click="activate(s)">فعال‌سازی</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Inline Edit Shop Drawer -->
    <form v-if="editingShop" class="inline-editor" @submit.prevent="saveEditShop">
      <div class="row between" style="margin-bottom: 12px">
        <strong>ویرایش آرایشگاه «{{ editingShop.name }}»</strong>
        <button type="button" class="ghost btn-sm" @click="editingShop = null">بستن</button>
      </div>
      <div class="form-grid">
        <div class="field">
          <label>نام آرایشگاه</label>
          <input v-model="editShopForm.name" required />
        </div>
        <div class="field">
          <label>تلفن</label>
          <input v-model="editShopForm.phone" class="ltr" />
        </div>
        <div class="span-2">
          <LocationPicker v-model:province="editShopForm.province" v-model:city="editShopForm.city" />
        </div>
        <div class="field span-2">
          <label>آدرس</label>
          <input v-model="editShopForm.address" />
        </div>
        <div class="span-2 row">
          <button class="primary btn-sm" :disabled="busy">ذخیره تغییرات</button>
          <button type="button" class="ghost btn-sm" @click="editingShop = null">انصراف</button>
        </div>
      </div>
    </form>

    <!-- Inline Transfer / Edit Owner Drawer -->
    <form v-if="ownerShop" class="inline-editor" @submit.prevent="saveOwner">
      <div class="row between" style="margin-bottom: 12px">
        <strong>ویرایش یا انتقال مالکیت «{{ ownerShop.name }}»</strong>
        <button type="button" class="ghost btn-sm" @click="ownerShop = null">بستن</button>
      </div>
      <div class="form-grid">
        <div class="field">
          <label>نام مالک جدید</label>
          <input v-model="ownerForm.ownerName" required />
        </div>
        <div class="field">
          <label>موبایل مالک جدید</label>
          <input v-model="ownerForm.ownerMobile" class="ltr" inputmode="numeric" placeholder="۰۹۱۲..." required />
        </div>
        <div class="span-2 row">
          <button class="primary btn-sm" :disabled="busy">ثبت مالک</button>
          <button type="button" class="ghost btn-sm" @click="ownerShop = null">انصراف</button>
        </div>
      </div>
    </form>

    <Pager :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
  </div>

  <!-- Create New Shop Form -->
  <div class="card">
    <h2 class="card-title">ثبت آرایشگاه جدید</h2>
    <form class="form-grid" @submit.prevent="create">
      <div class="field">
        <label>نام آرایشگاه</label>
        <input v-model="form.name" placeholder="مثلاً آرایشگاه آزادی" required />
      </div>
      <div class="field">
        <label>شناسه یکتای آدرس</label>
        <input v-model="form.slug" class="ltr" placeholder="شناسه کوتاه آدرس" required />
      </div>
      <div class="span-2">
        <LocationPicker v-model:province="form.province" v-model:city="form.city" />
      </div>
      <div class="field span-2">
        <label>آدرس</label>
        <input v-model="form.address" placeholder="خیابان، پلاک..." />
      </div>
      <div class="field">
        <label>تلفن آرایشگاه</label>
        <input v-model="form.phone" class="ltr" placeholder="۰۲۱..." />
      </div>
      <div class="field">
        <label>نام مالک</label>
        <input v-model="form.ownerName" placeholder="نام و نام خانوادگی مالک" required />
      </div>
      <div class="field">
        <label>موبایل مالک</label>
        <input v-model="form.ownerMobile" class="ltr" inputmode="numeric" placeholder="۰۹۱۲۳۴۵۶۷۸۹" required />
      </div>
      <div class="span-2" style="padding-top: 4px">
        <button class="primary" :disabled="busy">ساخت آرایشگاه و تعریف مالک</button>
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
