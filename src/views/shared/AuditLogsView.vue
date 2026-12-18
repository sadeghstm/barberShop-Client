<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_LABELS,
  ROLE_LABELS,
  STATUS_TEXT,
  PAYMENT_METHOD_LABELS,
  faNum,
  money,
  toFaDigits,
} from '../../utils/format.js';
import { formatJalaliShort, tehranTodayKey, tehranTimeHHMM } from '../../utils/jalali.js';
import JalaliDatePicker from '../../components/JalaliDatePicker.vue';
import Pager from '../../components/Pager.vue';
import Msg from '../../components/Msg.vue';

const props = defineProps({
  mode: {
    type: String,
    default: 'shop', // 'shop' | 'admin'
  },
});

const LIMIT = 20;
const route = useRoute();
const { error, busy, run } = useAction();

const shops = ref([]);
const items = ref([]);
const total = ref(0);
const page = ref(1);

const filters = ref({
  shopId: '',
  action: '',
  entityType: '',
  entityId: '',
  actorUserId: '',
  from: '',
  to: '',
});

const activeLog = ref(null);

const endpointBase = computed(() =>
  props.mode === 'admin'
    ? '/api/audit-logs'
    : `/api/shops/${route.params.shopId}/audit-logs`,
);

const actionOptions = computed(() => Object.entries(AUDIT_ACTION_LABELS));
const entityOptions = computed(() => Object.entries(AUDIT_ENTITY_LABELS));

const loadShops = async () => {
  if (props.mode !== 'admin') return;
  try {
    const data = await api.get('/api/shops?includeInactive=true&limit=100');
    shops.value = data.items || [];
  } catch {
    shops.value = [];
  }
};

const load = async () => {
  const qs = new URLSearchParams({ page: page.value, limit: LIMIT });
  if (props.mode === 'admin' && filters.value.shopId) qs.set('shopId', filters.value.shopId);
  if (filters.value.action) qs.set('action', filters.value.action);
  if (filters.value.entityType) qs.set('entityType', filters.value.entityType);
  if (filters.value.entityId.trim()) qs.set('entityId', filters.value.entityId.trim());
  if (filters.value.actorUserId.trim()) qs.set('actorUserId', filters.value.actorUserId.trim());
  if (filters.value.from) qs.set('from', filters.value.from);
  if (filters.value.to) qs.set('to', filters.value.to);

  const data = await api.get(`${endpointBase.value}?${qs}`);
  items.value = data.items || [];
  total.value = Number(data.total ?? 0);
};

onMounted(async () => {
  await loadShops();
  await run(load);
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeydown);
});

onUnmounted(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown);
});

function onKeydown(e) {
  if (e.key === 'Escape' && activeLog.value) activeLog.value = null;
}

watch(page, () => run(load));
watch(() => [props.mode, route.params.shopId], () => {
  page.value = 1;
  run(load);
});

function applyFilters() {
  if (page.value === 1) run(load);
  else page.value = 1;
}

function resetFilters() {
  filters.value = {
    shopId: '',
    action: '',
    entityType: '',
    entityId: '',
    actorUserId: '',
    from: '',
    to: '',
  };
  applyFilters();
}

function formatAtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const day = formatJalaliShort(tehranTodayKey(d));
  const hm = tehranTimeHHMM(iso, true);
  return `${day} — ${hm}`;
}

function actionLabel(code) {
  return AUDIT_ACTION_LABELS[code] || 'رویداد ثبت‌شده';
}

function entityLabel(type) {
  return AUDIT_ENTITY_LABELS[type] || 'رکورد';
}

function actorRolesText(actor) {
  const roles = Array.isArray(actor?.roles) ? actor.roles : [];
  if (!roles.length) return '';
  return roles.map((r) => ROLE_LABELS[r] || r).join('، ');
}

const KEY_LABELS = {
  status: 'وضعیت',
  paymentStatus: 'وضعیت پرداخت',
  paymentMethod: 'روش پرداخت',
  depositAmount: 'مبلغ بیعانه',
  finalAmount: 'مبلغ نهایی',
  paidInPerson: 'پرداخت حضوری',
  refundAmount: 'مبلغ بازگشتی',
  balance: 'موجودی کیف پول',
  walletBalance: 'موجودی کیف پول',
  amount: 'مبلغ',
  reason: 'دلیل',
  cancelReason: 'دلیل لغو',
  delayMinutes: 'تاخیر (دقیقه)',
  rating: 'امتیاز',
  comment: 'متن نظر',
  text: 'متن پاسخ',
  isActive: 'وضعیت فعال بودن',
  displayName: 'نام نمایشی',
  name: 'نام',
  priceMode: 'سیاست نمایش قیمت',
  price: 'قیمت',
  durationMinutes: 'مدت خدمت (دقیقه)',
};

function formatDetailEntries(obj) {
  if (!obj || typeof obj !== 'object') return [];
  return Object.entries(obj).map(([k, v]) => {
    const label = KEY_LABELS[k] || k;
    let display = '';
    if (v === null || v === undefined) {
      display = '—';
    } else if (typeof v === 'boolean') {
      display = v ? 'بله' : 'خیر';
    } else if (k === 'status') {
      display = STATUS_TEXT[v] || String(v);
    } else if (k === 'paymentMethod') {
      display = PAYMENT_METHOD_LABELS[v] || String(v);
    } else if (['depositAmount', 'finalAmount', 'paidInPerson', 'refundAmount', 'balance', 'walletBalance', 'amount', 'price'].includes(k) && typeof v === 'number') {
      display = money(v);
    } else if (typeof v === 'number') {
      display = faNum(v);
    } else if (typeof v === 'object') {
      display = JSON.stringify(v);
    } else {
      display = String(v);
    }
    return { key: k, label, value: display };
  });
}
</script>

<template>
  <Msg :error="error" />

  <div class="card">
    <div class="card-title">
      <div>
        <span>لاگ‌های ممیزی و تاریخچه عملیات</span>
        <p class="muted" style="margin: 4px 0 0; font-weight: 400">
          ثبت دقیق تغییرات وضعیت نوبت‌ها، تراکنش‌های کیف پول، تنظیمات و نظرات
        </p>
      </div>
      <span class="muted" style="font-weight: 400">{{ faNum(total) }} رویداد</span>
    </div>

    <form class="audit-filter-grid" @submit.prevent="applyFilters">
      <div v-if="mode === 'admin'" class="field">
        <label>آرایشگاه</label>
        <select v-model="filters.shopId">
          <option value="">همه آرایشگاه‌ها</option>
          <option v-for="s in shops" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </div>

      <div class="field">
        <label>نوع عملیات</label>
        <select v-model="filters.action">
          <option value="">همه عملیات‌ها</option>
          <option v-for="[code, label] in actionOptions" :key="code" :value="code">{{ label }}</option>
        </select>
      </div>

      <div class="field">
        <label>موجودیت</label>
        <select v-model="filters.entityType">
          <option value="">همه موارد</option>
          <option v-for="[code, label] in entityOptions" :key="code" :value="code">{{ label }}</option>
        </select>
      </div>

      <div class="field">
        <label>شناسه رکورد</label>
        <input v-model="filters.entityId" class="ltr" placeholder="شناسه مورد نظر..." />
      </div>

      <div class="field">
        <label>شناسه کاربر عامل</label>
        <input v-model="filters.actorUserId" class="ltr" placeholder="شناسه کاربر..." />
      </div>

      <div class="field">
        <label>از تاریخ</label>
        <JalaliDatePicker v-model="filters.from" :max-date="filters.to || ''" />
      </div>

      <div class="field">
        <label>تا تاریخ</label>
        <JalaliDatePicker v-model="filters.to" :min-date="filters.from || ''" />
      </div>

      <div class="row" style="align-self: end">
        <button type="submit" class="primary btn-sm" :disabled="busy">اعمال فیلتر</button>
        <button type="button" class="ghost btn-sm" @click="resetFilters">پاک کردن</button>
      </div>
    </form>

    <div v-if="busy && !items.length" class="loading-state">
      <span class="spinner"></span>
      <span>در حال دریافت گزارش ممیزی...</span>
    </div>

    <div v-else-if="!items.length" class="empty-state" style="margin-top: 16px">
      <p style="margin: 0">رویدادی با فیلترهای انتخاب‌شده یافت نشد.</p>
    </div>

    <div v-else class="table-wrap" style="margin-top: 16px">
      <table>
        <thead>
          <tr>
            <th>زمان ثبت</th>
            <th>عملیات</th>
            <th>موجودیت</th>
            <th>انجام‌دهنده</th>
            <th>نشانی شبکه</th>
            <th>جزئیات</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.id">
            <td><strong>{{ formatAtDate(item.at) }}</strong></td>
            <td>
              <span class="badge">{{ actionLabel(item.action) }}</span>
            </td>
            <td>
              <span>{{ entityLabel(item.entityType) }}</span>
              <div v-if="item.entityId" class="muted ltr" style="font-size: 0.76rem">
                {{ String(item.entityId).slice(0, 12) }}
              </div>
            </td>
            <td>
              <div>{{ item.actor?.name || 'کاربر سامانه' }}</div>
              <div class="muted" style="font-size: 0.78rem">
                <span v-if="item.actor?.mobile" class="ltr">{{ toFaDigits(item.actor.mobile) }}</span>
                <template v-if="actorRolesText(item.actor)"> · {{ actorRolesText(item.actor) }}</template>
              </div>
            </td>
            <td>
              <span class="ltr muted" style="font-size: 0.8rem">{{ item.ip || '—' }}</span>
            </td>
            <td class="td-actions">
              <button type="button" class="btn-sm" @click="activeLog = item">مشاهده جزئیات</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <Pager :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
  </div>

  <!-- Audit Log Detail Modal -->
  <Teleport to="body">
    <div
      v-if="activeLog"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="جزئیات رویداد ممیزی"
      @click.self="activeLog = null"
    >
      <div class="modal-card modal-card-neutral">
        <div class="modal-head">
          <div>
            <span class="step-tag" style="margin-bottom: 6px">{{ entityLabel(activeLog.entityType) }}</span>
            <h2 class="modal-title">{{ actionLabel(activeLog.action) }}</h2>
          </div>
          <button type="button" class="ghost btn-sm" aria-label="بستن" @click="activeLog = null">✕</button>
        </div>

        <div class="modal-summary-bar">
          <div>زمان ثبت: <strong>{{ formatAtDate(activeLog.at) }}</strong></div>
          <div>
            انجام‌دهنده:
            <strong>{{ activeLog.actor?.name || 'کاربر سامانه' }}</strong>
            <span v-if="activeLog.actor?.mobile" class="ltr muted" style="margin-inline-start: 6px">
              ({{ toFaDigits(activeLog.actor.mobile) }})
            </span>
          </div>
          <div v-if="activeLog.entityId">
            شناسه موجودیت: <span class="ltr">{{ activeLog.entityId }}</span>
          </div>
          <div v-if="activeLog.ip">
            نشانی شبکه: <span class="ltr">{{ activeLog.ip }}</span>
          </div>
          <div v-if="activeLog.requestId">
            شناسه پیگیری درخواست: <span class="ltr">{{ activeLog.requestId }}</span>
          </div>
        </div>

        <div class="audit-json-grid">
          <div class="audit-json-box">
            <h4>وضعیت پیش از تغییر</h4>
            <div v-if="!formatDetailEntries(activeLog.before).length" class="muted" style="font-size: 0.84rem">
              داده‌ای ثبت نشده است
            </div>
            <dl v-else class="audit-kv-list">
              <div v-for="entry in formatDetailEntries(activeLog.before)" :key="entry.key" class="audit-kv-row">
                <dt>{{ entry.label }}</dt>
                <dd>{{ entry.value }}</dd>
              </div>
            </dl>
          </div>

          <div class="audit-json-box">
            <h4>وضعیت پس از تغییر</h4>
            <div v-if="!formatDetailEntries(activeLog.after).length" class="muted" style="font-size: 0.84rem">
              داده‌ای ثبت نشده است
            </div>
            <dl v-else class="audit-kv-list">
              <div v-for="entry in formatDetailEntries(activeLog.after)" :key="entry.key" class="audit-kv-row">
                <dt>{{ entry.label }}</dt>
                <dd>{{ entry.value }}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div v-if="formatDetailEntries(activeLog.meta).length" class="audit-json-box" style="margin-top: 14px">
          <h4>اطلاعات تکمیلی عملیات</h4>
          <dl class="audit-kv-list">
            <div v-for="entry in formatDetailEntries(activeLog.meta)" :key="entry.key" class="audit-kv-row">
              <dt>{{ entry.label }}</dt>
              <dd>{{ entry.value }}</dd>
            </div>
          </dl>
        </div>

        <div class="row top" style="justify-content: flex-end">
          <button type="button" class="primary btn-sm" @click="activeLog = null">بستن پنجره</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
