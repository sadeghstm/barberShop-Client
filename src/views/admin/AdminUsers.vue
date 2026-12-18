<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { api } from '../../api.js';
import { auth, isSuperAdmin, updateWalletBalance } from '../../store/auth.js';
import { useAction } from '../../composables/useAction.js';
import { ROLE_LABELS, faNum, money, toFaDigits } from '../../utils/format.js';
import Msg from '../../components/Msg.vue';
import Pager from '../../components/Pager.vue';

const LIMIT = 20;
const { error, notice, busy, run } = useAction();

const items = ref([]);
const total = ref(0);
const page = ref(1);
const search = ref('');

const adjustUser = ref(null);
const adjustDirection = ref('credit'); // 'credit' | 'debit'
const adjustAmount = ref('');
const adjustReason = ref('');
const adjustError = ref('');

const load = async () => {
  const qs = new URLSearchParams({ page: page.value, limit: LIMIT });
  if (search.value.trim()) qs.set('search', search.value.trim());
  const data = await api.get(`/api/users?${qs}`);
  items.value = data.items;
  total.value = data.total;
};

function onKeydown(e) {
  if (e.key === 'Escape' && adjustUser.value && !busy.value) {
    adjustUser.value = null;
  }
}

onMounted(() => {
  run(load);
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeydown);
});
onUnmounted(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown);
});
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

const isSelf = (u) => String(u.id) === String(auth.user?.id);
const isTargetSuperAdmin = (u) => u.roles.includes('superAdmin');

function openAdjust(u) {
  adjustUser.value = u;
  adjustDirection.value = 'credit';
  adjustAmount.value = '';
  adjustReason.value = '';
  adjustError.value = '';
}

const parsedPositiveAmount = computed(() => {
  const normalized = String(adjustAmount.value || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\d]/g, '');
  const num = Number(normalized);
  return Number.isInteger(num) && num > 0 ? num : 0;
});

const signedAdjustAmount = computed(() => {
  if (!parsedPositiveAmount.value) return 0;
  return adjustDirection.value === 'credit'
    ? parsedPositiveAmount.value
    : -parsedPositiveAmount.value;
});

const canSubmitAdjust = computed(
  () =>
    Boolean(adjustUser.value) &&
    signedAdjustAmount.value !== 0 &&
    adjustReason.value.trim().length >= 5 &&
    !busy.value,
);

async function submitAdjust() {
  if (!adjustUser.value) return;
  adjustError.value = '';
  if (!parsedPositiveAmount.value) {
    adjustError.value = 'لطفاً یک مبلغ صحیح و بزرگ‌تر از صفر وارد کنید.';
    return;
  }
  if (adjustReason.value.trim().length < 5) {
    adjustError.value = 'علت تعدیل باید حداقل ۵ حرف باشد.';
    return;
  }

  const target = adjustUser.value;
  try {
    const res = await run(async () => {
      return await api.post(`/api/users/${target.id}/wallet-adjust`, {
        amount: signedAdjustAmount.value,
        reason: adjustReason.value.trim(),
      });
    }, `موجودی کیف پول «${target.name || target.mobile}» به ${money(0)} تغییر کرد`);

    if (res && typeof res === 'object') {
      const nextBalance = Number(res.balance ?? target.walletBalance ?? 0);
      target.walletBalance = nextBalance;
      if (isSelf(target)) {
        updateWalletBalance(nextBalance);
      }
      notice.value = `موجودی کیف پول «${target.name || target.mobile}» به ${money(nextBalance)} به‌روزرسانی شد.`;
      adjustUser.value = null;
    } else if (error.value) {
      adjustError.value = error.value;
    }
  } catch (err) {
    adjustError.value = err.message || 'خطا در تعدیل کیف پول';
  }
}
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
            <th>کیف پول</th>
            <th>وضعیت</th>
            <th>عملیات</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in items" :key="u.id">
            <td><span class="ltr" style="font-weight: 500">{{ toFaDigits(u.mobile) }}</span></td>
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
              <strong>{{ money(u.walletBalance ?? 0) }}</strong>
            </td>
            <td>
              <span class="badge" :class="u.isActive ? 'completed' : 'cancelled'">
                {{ u.isActive ? 'فعال' : 'غیرفعال' }}
              </span>
            </td>
            <td class="td-actions">
              <div class="row">
                <button
                  type="button"
                  class="btn-sm"
                  :disabled="busy"
                  @click="openAdjust(u)"
                >
                  تعدیل کیف پول
                </button>
                <template v-if="!isSelf(u)">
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
                </template>
                <span v-else class="muted" style="font-size: 0.8rem">حساب شما</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <Pager :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
  </div>

  <!-- Admin Wallet Adjust Modal -->
  <Teleport to="body">
    <div
      v-if="adjustUser"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="تعدیل دستی کیف پول کاربر"
      @click.self="!busy && (adjustUser = null)"
    >
      <div class="modal-card modal-card-neutral">
        <div class="modal-head">
          <div>
            <span class="step-tag" style="margin-bottom: 6px">مدیریت کیف پول</span>
            <h2 class="modal-title">تعدیل موجودی «{{ adjustUser.name || adjustUser.mobile }}»</h2>
          </div>
          <button
            type="button"
            class="ghost btn-sm"
            :disabled="busy"
            aria-label="بستن"
            @click="adjustUser = null"
          >
            ✕
          </button>
        </div>

        <div class="modal-summary-bar">
          <div>موجودی فعلی: <strong style="color: var(--accent)">{{ money(adjustUser.walletBalance ?? 0) }}</strong></div>
          <div>موبایل: <span class="ltr">{{ toFaDigits(adjustUser.mobile) }}</span></div>
        </div>

        <Msg :error="adjustError" />

        <form @submit.prevent="submitAdjust">
          <div class="field">
            <label>نوع تعدیل</label>
            <div class="mode-switch">
              <button
                type="button"
                :class="{ active: adjustDirection === 'credit' }"
                @click="adjustDirection = 'credit'"
              >
                + افزایش اعتبار
              </button>
              <button
                type="button"
                :class="{ active: adjustDirection === 'debit' }"
                @click="adjustDirection = 'debit'"
              >
                − کسر اعتبار
              </button>
            </div>
          </div>

          <div class="field">
            <label>مبلغ تعدیل (تومان — عدد صحیح بزرگ‌تر از صفر)</label>
            <input
              v-model="adjustAmount"
              class="ltr"
              inputmode="numeric"
              placeholder="مثلاً ۵۰۰۰۰"
              required
            />
            <span v-if="parsedPositiveAmount" class="muted" style="font-size: 0.82rem">
              مبلغ اعمالی:
              <strong :style="{ color: adjustDirection === 'credit' ? 'var(--ok)' : 'var(--bad)' }">
                {{ adjustDirection === 'credit' ? '+' : '−' }}{{ money(parsedPositiveAmount) }}
              </strong>
            </span>
          </div>

          <div class="field">
            <label>دلیل تعدیل (حداقل ۵ حرف)</label>
            <textarea
              v-model="adjustReason"
              rows="2"
              placeholder="مثلاً جبران خسارت لغو، اصلاح مغایرت بانکی یا هدیه..."
              required
            ></textarea>
          </div>

          <div class="row between" style="margin-top: 18px">
            <button type="button" class="ghost" :disabled="busy" @click="adjustUser = null">انصراف</button>
            <button type="submit" class="primary" :disabled="!canSubmitAdjust">
              {{ busy ? 'در حال ثبت...' : 'ثبت تعدیل کیف پول' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
