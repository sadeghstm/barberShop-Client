<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { auth, isAdmin, isOwner } from '../../store/auth.js';
import { faNum } from '../../utils/format.js';
import {
  tehranTodayKey,
  addDaysToDayKey,
  formatJalaliFull,
  faDigits,
} from '../../utils/jalali.js';
import {
  buildTimeOptions5Min,
  validateLeavePayload,
  formatLeaveForceSummary,
} from '../../utils/phase6.js';
import Msg from '../../components/Msg.vue';
import JalaliDatePicker from '../../components/JalaliDatePicker.vue';
import BlockerModal from '../../components/BlockerModal.vue';

const route = useRoute();
const shopId = computed(() => route.params.shopId);
const canManageAllBarbers = computed(() => isAdmin() || isOwner());

const timeOptions = buildTimeOptions5Min();

const barbers = ref([]);
const selectedBarberId = ref('');
const barbersLoading = ref(true);

const fromDate = ref(tehranTodayKey());
const toDate = ref(addDaysToDayKey(tehranTodayKey(), 60));
const leaves = ref([]);
const leavesLoading = ref(false);

// Add leave form
const leaveDate = ref(tehranTodayKey());
const isFullDay = ref(true);
const startTime = ref('10:00');
const endTime = ref('13:00');
const reason = ref('');
const submitting = ref(false);
const deletingId = ref(null);

const error = ref('');
const notice = ref('');

// 409 HAS_UPCOMING_APPOINTMENTS Blocker modal
const blockerOpen = ref(false);
const blockerMessage = ref('');
const blockerDetails = ref({ count: 0, dates: [], appointments: [] });
const pendingForcePayload = ref(null);

const selectedBarber = computed(() =>
  barbers.value.find((b) => String(b.id) === String(selectedBarberId.value)) || null,
);

function resolveDefaultBarber(list) {
  if (!list.length) return '';
  if (canManageAllBarbers.value) return String(list[0].id);

  // Barber role: match self by barberId, userId, or mobile
  const myBarberId = auth.user?.barberId;
  if (myBarberId) {
    const byId = list.find((b) => String(b.id) === String(myBarberId));
    if (byId) return String(byId.id);
  }
  const byUserId = list.find((b) => b.userId && String(b.userId) === String(auth.user?.id));
  if (byUserId) return String(byUserId.id);
  const byMobile = list.find((b) => b.mobile && b.mobile === auth.user?.mobile);
  if (byMobile) return String(byMobile.id);
  return String(list[0].id);
}

async function loadBarbers() {
  barbersLoading.value = true;
  error.value = '';
  try {
    const res = await api.get(`/api/shops/${shopId.value}/barbers`);
    const list = Array.isArray(res?.items) ? res.items : [];
    barbers.value = list;
    selectedBarberId.value = resolveDefaultBarber(list);
  } catch (err) {
    error.value = err.message || 'خطا در دریافت فهرست آرایشگران';
  } finally {
    barbersLoading.value = false;
  }
}

async function loadLeaves() {
  if (!selectedBarberId.value) {
    leaves.value = [];
    return;
  }
  leavesLoading.value = true;
  error.value = '';
  try {
    const qs = new URLSearchParams();
    if (fromDate.value) qs.set('from', fromDate.value);
    if (toDate.value) qs.set('to', toDate.value);
    const res = await api.get(
      `/api/shops/${shopId.value}/barbers/${selectedBarberId.value}/leaves?${qs}`,
    );
    leaves.value = Array.isArray(res?.items) ? res.items : [];
  } catch (err) {
    error.value = err.message || 'خطا در دریافت فهرست مرخصی‌ها';
  } finally {
    leavesLoading.value = false;
  }
}

function resetForm() {
  reason.value = '';
  isFullDay.value = true;
  startTime.value = '10:00';
  endTime.value = '13:00';
}

async function submitLeave() {
  if (!selectedBarberId.value) return;
  error.value = '';
  notice.value = '';

  const check = validateLeavePayload({
    date: leaveDate.value,
    isFullDay: isFullDay.value,
    startTime: startTime.value,
    endTime: endTime.value,
    reason: reason.value,
  });
  if (!check.valid) {
    error.value = check.error;
    return;
  }

  submitting.value = true;
  try {
    await api.post(
      `/api/shops/${shopId.value}/barbers/${selectedBarberId.value}/leaves`,
      check.payload,
    );
    notice.value = 'مرخصی آرایشگر با موفقیت ثبت شد.';
    resetForm();
    await loadLeaves();
  } catch (err) {
    if (err.code === 'HAS_UPCOMING_APPOINTMENTS') {
      pendingForcePayload.value = check.payload;
      blockerMessage.value =
        err.message ||
        'در این بازه زمانی نوبت‌های فعالی ثبت شده است. برای ثبت مرخصی می‌توانید این نوبت‌ها را لغو کنید.';
      blockerDetails.value = err.details || { count: 0, dates: [], appointments: [] };
      blockerOpen.value = true;
    } else {
      error.value = err.message || 'خطا در ثبت مرخصی';
    }
  } finally {
    submitting.value = false;
  }
}

async function confirmForceLeave({ cancelReason }) {
  if (!pendingForcePayload.value || !selectedBarberId.value) return;
  submitting.value = true;
  error.value = '';
  notice.value = '';
  try {
    const res = await api.post(
      `/api/shops/${shopId.value}/barbers/${selectedBarberId.value}/leaves`,
      {
        ...pendingForcePayload.value,
        forceCancel: true,
        cancelReason,
      },
    );
    blockerOpen.value = false;
    pendingForcePayload.value = null;
    notice.value = formatLeaveForceSummary(res);
    resetForm();
    await loadLeaves();
  } catch (err) {
    error.value = err.message || 'خطا در ثبت اجباری مرخصی';
  } finally {
    submitting.value = false;
  }
}

async function deleteLeave(item) {
  if (!item?.id || !selectedBarberId.value) return;
  if (!window.confirm('آیا از حذف این مرخصی مطمئن هستید؟')) return;
  deletingId.value = item.id;
  error.value = '';
  notice.value = '';
  try {
    await api.delete(
      `/api/shops/${shopId.value}/barbers/${selectedBarberId.value}/leaves/${item.id}`,
    );
    notice.value = 'مرخصی با موفقیت حذف شد و بازه زمانی مجدداً آزاد گردید.';
    leaves.value = leaves.value.filter((l) => l.id !== item.id);
  } catch (err) {
    error.value = err.message || 'خطا در حذف مرخصی';
  } finally {
    deletingId.value = null;
  }
}

onMounted(async () => {
  await loadBarbers();
  if (selectedBarberId.value) await loadLeaves();
});

watch(shopId, async () => {
  await loadBarbers();
  if (selectedBarberId.value) await loadLeaves();
});

watch([selectedBarberId, fromDate, toDate], () => {
  if (selectedBarberId.value) loadLeaves();
});
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <div v-if="barbersLoading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال دریافت اطلاعات آرایشگران...</span>
  </div>

  <div v-else-if="!barbers.length" class="empty-state">
    <p style="margin: 0">هنوز آرایشگری در این آرایشگاه ثبت نشده است.</p>
  </div>

  <template v-else>
    <!-- Add Leave Form -->
    <section class="card">
      <div class="card-title">
        <span>ثبت مرخصی جدید (تمام‌روز یا ساعتی)</span>
        <span v-if="!canManageAllBarbers && selectedBarber" class="badge owner">
          {{ selectedBarber.displayName }}
        </span>
      </div>

      <form class="form-grid" @submit.prevent="submitLeave">
        <div v-if="canManageAllBarbers" class="field">
          <label for="leave-barber-select">انتخاب آرایشگر</label>
          <select id="leave-barber-select" v-model="selectedBarberId">
            <option v-for="b in barbers" :key="b.id" :value="String(b.id)">
              {{ b.displayName }}
            </option>
          </select>
        </div>

        <div class="field">
          <label>تاریخ مرخصی (شمسی)</label>
          <JalaliDatePicker v-model="leaveDate" :min-date="tehranTodayKey()" />
        </div>

        <div class="field span-2">
          <label>نوع مرخصی</label>
          <div class="mode-switch">
            <button type="button" :class="{ active: isFullDay }" @click="isFullDay = true">
              مرخصی تمام‌روز
            </button>
            <button type="button" :class="{ active: !isFullDay }" @click="isFullDay = false">
              مرخصی ساعتی (دقیق ۵ دقیقه‌ای)
            </button>
          </div>
        </div>

        <template v-if="!isFullDay">
          <div class="field">
            <label for="leave-start-time">ساعت شروع</label>
            <select id="leave-start-time" v-model="startTime">
              <option v-for="t in timeOptions" :key="`s-${t}`" :value="t">{{ faDigits(t) }}</option>
            </select>
          </div>

          <div class="field">
            <label for="leave-end-time">ساعت پایان</label>
            <select id="leave-end-time" v-model="endTime">
              <option v-for="t in timeOptions" :key="`e-${t}`" :value="t">{{ faDigits(t) }}</option>
            </select>
          </div>
        </template>

        <div class="field span-2">
          <label for="leave-reason">دلیل مرخصی (اختیاری — فقط برای مدیر و خود آرایشگر نمایش داده می‌شود)</label>
          <input
            id="leave-reason"
            v-model="reason"
            maxlength="200"
            placeholder="مثلاً کار اداری، ویزیت پزشک، سفر..."
          />
        </div>

        <div class="span-2 row">
          <button type="submit" class="primary" :disabled="submitting">
            {{ submitting ? 'در حال ثبت...' : 'ثبت مرخصی' }}
          </button>
          <button type="button" class="ghost" :disabled="submitting" @click="resetForm">
            پاک کردن فرم
          </button>
        </div>
      </form>
    </section>

    <!-- Existing Leaves List -->
    <section class="card">
      <div class="card-title">
        <span>فهرست مرخصی‌های ثبت‌شده</span>
        <span class="badge">{{ faNum(leaves.length) }} مورد</span>
      </div>

      <div class="audit-filter-grid" style="margin-bottom: 18px">
        <div class="field">
          <label>از تاریخ</label>
          <JalaliDatePicker v-model="fromDate" />
        </div>
        <div class="field">
          <label>تا تاریخ</label>
          <JalaliDatePicker v-model="toDate" :min-date="fromDate" />
        </div>
        <div class="field">
          <button type="button" class="btn" :disabled="leavesLoading" @click="loadLeaves">
            به‌روزرسانی فهرست
          </button>
        </div>
      </div>

      <div v-if="leavesLoading" class="loading-state" style="padding: 24px">
        <span class="spinner" aria-hidden="true"></span>
        <span>در حال دریافت مرخصی‌ها...</span>
      </div>

      <div v-else-if="!leaves.length" class="empty-state">
        <p style="margin: 0">در این بازه زمانی مرخصی برای این آرایشگر ثبت نشده است.</p>
      </div>

      <div v-else class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>تاریخ</th>
              <th>نوع مرخصی</th>
              <th>بازه زمانی</th>
              <th>دلیل</th>
              <th style="text-align: end">عملیات</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in leaves" :key="item.id">
              <td><strong>{{ formatJalaliFull(item.date) }}</strong></td>
              <td>
                <span class="badge" :class="item.isFullDay ? 'pendingPayment' : 'confirmed'">
                  {{ item.isFullDay ? 'تمام‌روز' : 'ساعتی' }}
                </span>
              </td>
              <td>
                <template v-if="item.isFullDay">کل روز کاری</template>
                <template v-else>{{ faDigits(item.startTime) }} تا {{ faDigits(item.endTime) }}</template>
              </td>
              <td class="muted">{{ item.reason || '—' }}</td>
              <td style="text-align: end">
                <button
                  type="button"
                  class="danger btn-sm"
                  :disabled="deletingId === item.id"
                  @click="deleteLeave(item)"
                >
                  {{ deletingId === item.id ? 'در حال حذف...' : 'حذف مرخصی' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </template>

  <BlockerModal
    :open="blockerOpen"
    title="تداخل مرخصی با نوبت‌های آینده"
    :message="blockerMessage"
    :details="blockerDetails"
    :busy="submitting"
    @close="blockerOpen = false; pendingForcePayload = null"
    @confirm-force="confirmForceLeave"
  />
</template>
