<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { api } from '../api.js';
import { auth, updateWalletBalance } from '../store/auth.js';
import { useAction } from '../composables/useAction.js';
import {
  money,
  faNum,
  formatSignedMoney,
  WALLET_TX_LABELS,
} from '../utils/format.js';
import { tehranTodayKey, formatJalaliShort, tehranTimeHHMM } from '../utils/jalali.js';
import Msg from '../components/Msg.vue';
import Pager from '../components/Pager.vue';

const PRESET_AMOUNTS = [50000, 100000, 200000, 500000];
const LIMIT = 20;

const { error, notice, busy, run } = useAction();

const balance = ref(Number(auth.user?.walletBalance ?? 0));
const recentTransactions = ref([]);
const items = ref([]);
const total = ref(0);
const page = ref(1);
const typeFilter = ref('');
const loading = ref(true);

const customAmount = ref(100000);

const amountValid = computed(() => {
  const num = Number(customAmount.value);
  return Number.isFinite(num) && num >= 1000 && num <= 50000000;
});

function formatTxTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${formatJalaliShort(tehranTodayKey(d))} — ${tehranTimeHHMM(iso, true)}`;
}

async function loadWalletSummary() {
  const data = await api.get('/api/wallet');
  balance.value = Number(data?.balance ?? 0);
  recentTransactions.value = data?.recentTransactions || [];
  updateWalletBalance(balance.value);
}

async function loadTransactions() {
  const qs = new URLSearchParams({
    page: String(page.value),
    limit: String(LIMIT),
  });
  if (typeFilter.value) qs.set('type', typeFilter.value);
  const data = await api.get(`/api/wallet/transactions?${qs}`);
  items.value = data?.items || [];
  total.value = Number(data?.total ?? items.value.length);
}

async function loadAll() {
  loading.value = true;
  try {
    await Promise.all([loadWalletSummary(), loadTransactions()]);
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}

onMounted(loadAll);
watch([page, typeFilter], () => {
  if (!loading.value) run(loadTransactions);
});

function setTypeFilter(t) {
  typeFilter.value = t;
  page.value = 1;
}

async function topup(amount) {
  const val = Math.round(Number(amount));
  if (!Number.isFinite(val) || val < 1000 || val > 50000000) {
    error.value = 'مبلغ شارژ باید بین ۱,۰۰۰ تا ۵۰,۰۰۰,۰۰۰ تومان باشد.';
    return;
  }
  const ok = await run(async () => {
    const res = await api.post('/api/wallet/topup', { amount: val });
    balance.value = Number(res?.balance ?? balance.value + val);
    updateWalletBalance(balance.value);
    return res;
  }, `کیف پول به مبلغ ${money(val)} با موفقیت شارژ شد`);

  if (ok) {
    const savedNotice = notice.value;
    await Promise.all([loadWalletSummary(), loadTransactions()]).catch(() => {});
    notice.value = savedNotice;
  }
}
</script>

<template>
  <div class="page-head with-actions">
    <div>
      <span class="page-kicker">مدیریت اعتبار، شارژ سریع و دفترکل تراکنش‌ها</span>
      <h1>کیف پول من</h1>
    </div>
    <RouterLink to="/appointments" class="btn btn-sm">مشاهده نوبت‌های من ←</RouterLink>
  </div>

  <Msg :error="error" :notice="notice" />

  <div v-if="loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال دریافت اطلاعات کیف پول...</span>
  </div>

  <template v-else>
    <!-- Wallet Balance & Quick Topup Split -->
    <div class="wallet-hero-grid">
      <section class="card wallet-balance-card">
        <span class="page-kicker">موجودی فعلی قابل استفاده</span>
        <div class="wallet-balance-amount">{{ money(balance) }}</div>
        <p class="muted" style="margin: 8px 0 0; line-height: 1.7">
          از موجودی کیف پول می‌توانید برای پرداخت فوری بیعانه هنگام رزرو نوبت استفاده کنید. مبالغ بازگشتی لغو نوبت نیز مستقیم به کیف پول واریز می‌شوند.
        </p>

        <div v-if="recentTransactions.length" class="wallet-recent-strip">
          <div style="font-size: 0.82rem; font-weight: 700; margin-bottom: 6px">آخرین تراکنش:</div>
          <div class="row between" style="font-size: 0.85rem">
            <span>{{ WALLET_TX_LABELS[recentTransactions[0].type] ?? recentTransactions[0].type }}</span>
            <strong :style="{ color: recentTransactions[0].signedAmount >= 0 ? 'var(--ok)' : 'var(--bad)' }">
              {{ formatSignedMoney(recentTransactions[0].signedAmount) }}
            </strong>
          </div>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">
          <span>شارژ سریع کیف پول</span>
          <span class="muted" style="font-size: 0.8rem; font-weight: 400">از ۱,۰۰۰ تا ۵۰,۰۰۰,۰۰۰ تومان</span>
        </h2>

        <div class="wallet-presets-row">
          <button
            v-for="preset in PRESET_AMOUNTS"
            :key="preset"
            type="button"
            class="city-chip"
            :class="{ selected: Number(customAmount) === preset }"
            @click="customAmount = preset"
          >
            {{ money(preset) }}
          </button>
        </div>

        <form class="form-grid" style="margin-top: 16px" @submit.prevent="topup(customAmount)">
          <div class="field span-2" style="margin-bottom: 8px">
            <label>مبلغ شارژ دلخواه (تومان)</label>
            <input
              v-model.number="customAmount"
              type="number"
              min="1000"
              max="50000000"
              step="1000"
              class="ltr"
              required
            />
            <span v-if="!amountValid" style="color: var(--bad); font-size: 0.78rem">
              مبلغ باید بین ۱,۰۰۰ تا ۵۰,۰۰۰,۰۰۰ تومان باشد.
            </span>
          </div>

          <div class="span-2 row">
            <button type="submit" class="primary" :disabled="busy || !amountValid">
              {{ busy ? 'در حال پردازش...' : `افزایش موجودی (${amountValid ? money(customAmount) : '—'})` }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <!-- Full Filterable & Paginated Ledger -->
    <section class="card">
      <div class="card-title">
        <span>دفترکل تراکنش‌های کیف پول</span>
        <span class="muted" style="font-size: 0.82rem; font-weight: 400">{{ faNum(total) }} تراکنش</span>
      </div>

      <div class="row" style="margin-bottom: 16px">
        <div class="mode-switch">
          <button type="button" :class="{ active: typeFilter === '' }" @click="setTypeFilter('')">همه</button>
          <button type="button" :class="{ active: typeFilter === 'topup' }" @click="setTypeFilter('topup')">شارژ</button>
          <button type="button" :class="{ active: typeFilter === 'depositPay' }" @click="setTypeFilter('depositPay')">پرداخت بیعانه</button>
          <button type="button" :class="{ active: typeFilter === 'depositRefund' }" @click="setTypeFilter('depositRefund')">بازگشت بیعانه</button>
          <button type="button" :class="{ active: typeFilter === 'adjustment' }" @click="setTypeFilter('adjustment')">تعدیل دستی</button>
        </div>
      </div>

      <div v-if="items.length === 0" class="empty-state">
        <p>تراکنشی با این فیلتر یافت نشد.</p>
      </div>

      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>نوع تراکنش</th>
              <th>مبلغ</th>
              <th>مانده پس از تراکنش</th>
              <th>شرح</th>
              <th>کد پیگیری</th>
              <th>تاریخ و ساعت</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tx in items" :key="tx.id">
              <td>
                <span
                  class="badge"
                  :class="tx.signedAmount >= 0 ? 'completed' : 'cancelled'"
                >
                  {{ WALLET_TX_LABELS[tx.type] ?? tx.type }}
                </span>
              </td>
              <td>
                <strong :style="{ color: tx.signedAmount >= 0 ? 'var(--ok)' : 'var(--bad)' }">
                  {{ formatSignedMoney(tx.signedAmount ?? tx.amount) }}
                </strong>
              </td>
              <td>{{ money(tx.balanceAfter) }}</td>
              <td>{{ tx.description || '—' }}</td>
              <td><span class="ltr muted">{{ tx.ref || '—' }}</span></td>
              <td class="muted">{{ formatTxTime(tx.createdAt) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <Pager :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
    </section>
  </template>
</template>
