<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import Msg from '../../components/Msg.vue';
import BlockerModal from '../../components/BlockerModal.vue';

const route = useRoute();
const base = computed(() => `/api/shops/${route.params.shopId}/barbers`);
const { error, notice, busy, run } = useAction();

const barbers = ref([]);
const barberId = ref('');
const catalog = ref([]);
const rows = ref([]);

const blocker = ref({
  open: false,
  title: '',
  message: '',
  details: null,
  row: null,
});

async function loadRows() {
  rows.value = [];
  if (!barberId.value) return;
  const mine = (await api.get(`${base.value}/${barberId.value}/services`)).items;
  const byService = new Map(mine.map((m) => [m.serviceId, m]));
  rows.value = catalog.value.map((service) => {
    const own = byService.get(service.id);
    return {
      serviceId: service.id,
      title: service.title,
      configured: Boolean(own),
      priceInput: own ? own.price : '',
      durationInput: own ? own.durationMinutes : 30,
    };
  });
}

onMounted(() =>
  run(async () => {
    [barbers.value, catalog.value] = await Promise.all([
      api.get(base.value).then((d) => d.items),
      api.get('/api/services').then((d) => d.items),
    ]);
    barberId.value = barbers.value[0]?.id ?? '';
    await loadRows();
  }),
);
watch(barberId, () => run(loadRows));

async function act(fn, success) {
  if (await run(fn, success)) {
    const message = notice.value;
    await run(loadRows);
    notice.value = message;
  }
}

const url = (r) => `${base.value}/${barberId.value}/services/${r.serviceId}`;
const save = (r) => act(() => api.put(url(r), { price: Number(r.priceInput), durationMinutes: Number(r.durationInput) }), `«${r.title}» ذخیره شد`);

async function remove(r) {
  if (!window.confirm(`«${r.title}» از فهرست این آرایشگر حذف شود؟`)) return;
  let blocked = false;
  const ok = await run(async () => {
    try {
      const res = await api.delete(url(r));
      return res || true;
    } catch (err) {
      if (err.code === 'HAS_UPCOMING_APPOINTMENTS') {
        blocked = true;
        blocker.value = {
          open: true,
          title: `تداخل حذف خدمت «${r.title}» با نوبت‌های آینده`,
          message: err.message,
          details: err.details || {},
          row: r,
        };
        return undefined;
      }
      throw err;
    }
  }, `خدمت «${r.title}» از فهرست این آرایشگر حذف شد`);

  if (ok && !blocked) {
    const message = notice.value;
    await run(loadRows);
    notice.value = message;
  }
}

async function confirmForceRemove({ cancelReason }) {
  const r = blocker.value.row;
  if (!r) return;
  const ok = await run(async () => {
    const res = await api.delete(
      `${url(r)}?forceCancel=true&cancelReason=${encodeURIComponent(cancelReason)}`,
      { forceCancel: true, cancelReason },
    );
    blocker.value.open = false;
    blocker.value.row = null;
    return res || true;
  }, `نوبت‌های آینده لغو شد و خدمت «${r.title}» حذف گردید`);

  if (ok) {
    const message = notice.value;
    await run(loadRows);
    notice.value = message;
  }
}
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <div class="card-subtle row between">
    <div class="row">
      <label style="margin: 0; white-space: nowrap">انتخاب آرایشگر:</label>
      <select v-model="barberId" style="width: auto; min-width: 220px">
        <option v-for="b in barbers" :key="b.id" :value="b.id">{{ b.displayName }}</option>
      </select>
    </div>
    <span class="muted">تغییر قیمت تنها بر نوبت‌های جدید اثر می‌گذارد</span>
  </div>

  <div class="card">
    <h2 class="card-title">تعرفه و مدت زمان خدمات</h2>

    <div v-if="catalog.length === 0" class="empty-state">
      <p>هنوز خدمتی در فهرست سراسری تعریف نشده است؛ ادمین باید خدمت تعریف کند.</p>
    </div>

    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>خدمت</th>
            <th>وضعیت</th>
            <th>قیمت (تومان)</th>
            <th>مدت (دقیقه)</th>
            <th>عملیات</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.serviceId">
            <td style="font-weight: 600">{{ r.title }}</td>
            <td>
              <span class="badge" :class="r.configured ? 'completed' : ''">
                {{ r.configured ? 'فعال' : 'تنظیم‌نشده' }}
              </span>
            </td>
            <td><input v-model="r.priceInput" class="short ltr" inputmode="numeric" placeholder="۲۵۰۰۰۰" /></td>
            <td><input v-model="r.durationInput" class="short ltr" inputmode="numeric" /></td>
            <td class="td-actions">
              <div class="row">
                <button class="primary btn-sm" :disabled="busy || r.priceInput === ''" @click="save(r)">
                  {{ r.configured ? 'ذخیره' : 'فعال‌سازی' }}
                </button>
                <button v-if="r.configured" class="danger btn-sm" :disabled="busy" @click="remove(r)">حذف</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <BlockerModal
    :open="blocker.open"
    :title="blocker.title"
    :message="blocker.message"
    :details="blocker.details"
    :busy="busy"
    @close="blocker.open = false"
    @confirm-force="confirmForceRemove"
  />
</template>
