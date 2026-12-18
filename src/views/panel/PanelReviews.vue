<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { isAdmin } from '../../store/auth.js';
import { useAction } from '../../composables/useAction.js';
import { faNum, dateTime } from '../../utils/format.js';
import StarRating from '../../components/StarRating.vue';
import Pager from '../../components/Pager.vue';
import Msg from '../../components/Msg.vue';

const LIMIT = 20;
const route = useRoute();
const shopId = computed(() => route.params.shopId);
const { error, notice, busy, run } = useAction();

const barbers = ref([]);
const selectedBarberId = ref('');
const ratingAverage = ref(0);
const ratingCount = ref(0);
const items = ref([]);
const total = ref(0);
const page = ref(1);

const replyOpenId = ref(null);
const replyText = ref('');

const loadBarbers = async () => {
  try {
    const data = await api.get(`/api/shops/${shopId.value}/barbers?includeInactive=true`);
    barbers.value = data.items || [];
  } catch {
    barbers.value = [];
  }
};

const load = async () => {
  const qs = new URLSearchParams({ page: page.value, limit: LIMIT });
  if (selectedBarberId.value) qs.set('barberId', selectedBarberId.value);
  const data = await api.get(`/api/shops/${shopId.value}/reviews?${qs}`);
  ratingAverage.value = Number(data.ratingAverage ?? 0);
  ratingCount.value = Number(data.ratingCount ?? 0);
  items.value = data.items || [];
  total.value = Number(data.total ?? 0);
};

onMounted(async () => {
  await loadBarbers();
  await run(load);
});

watch(page, () => run(load));
watch(selectedBarberId, () => {
  if (page.value === 1) run(load);
  else page.value = 1;
});

function openReply(r) {
  if (replyOpenId.value === r.id) {
    replyOpenId.value = null;
    return;
  }
  replyOpenId.value = r.id;
  replyText.value = r.reply?.text || '';
}

async function submitReply(r) {
  const trimmed = replyText.value.trim();
  if (trimmed.length < 2 || trimmed.length > 400) return;
  const ok = await run(async () => {
    const res = await api.post(`/api/shops/${shopId.value}/reviews/${r.id}/reply`, { text: trimmed });
    const updated = res.review;
    if (updated) {
      const idx = items.value.findIndex((x) => x.id === r.id);
      if (idx !== -1) items.value[idx] = updated;
    } else {
      await load();
    }
    replyOpenId.value = null;
    replyText.value = '';
    return true;
  }, 'پاسخ آرایشگاه ثبت شد');
  if (!ok) return;
}

async function deleteReview(r) {
  if (!window.confirm('این نظر به صورت کامل حذف شود؟')) return;
  await run(async () => {
    await api.delete(`/api/reviews/${r.id}`);
    await load();
  }, 'نظر حذف شد');
}
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <div class="card">
    <div class="card-title">
      <div>
        <span>مدیریت نظرات و امتیازات مشتریان</span>
        <div class="row" style="margin-top: 6px; gap: 12px">
          <StarRating :average="ratingAverage" :count="ratingCount" />
          <span class="muted" style="font-size: 0.84rem">{{ faNum(total) }} نظر ثبت‌شده</span>
        </div>
      </div>

      <select v-model="selectedBarberId" style="width: auto; min-width: 190px">
        <option value="">همه آرایشگران</option>
        <option v-for="b in barbers" :key="b.id" :value="b.id">
          {{ b.displayName }}{{ b.isActive ? '' : ' (غیرفعال)' }}
        </option>
      </select>
    </div>

    <div v-if="busy && !items.length" class="loading-state">
      <span class="spinner"></span>
      <span>در حال دریافت نظرات...</span>
    </div>

    <div v-else-if="!items.length" class="empty-state">
      <p style="margin: 0">هنوز نظری برای نمایش وجود ندارد.</p>
    </div>

    <div v-else class="reviews-list">
      <article v-for="r in items" :key="r.id" class="review-item">
        <div class="review-head">
          <div>
            <strong>{{ r.customerName || 'مشتری' }}</strong>
            <span class="muted" style="margin-inline-start: 8px; font-size: 0.82rem">
              <template v-if="r.barberName">آرایشگر: {{ r.barberName }}</template>
              <template v-if="r.serviceTitle"> · {{ r.serviceTitle }}</template>
            </span>
          </div>
          <div class="row" style="gap: 10px">
            <StarRating :average="r.rating" :show-count="false" />
            <span class="muted" style="font-size: 0.78rem">{{ dateTime(r.createdAt) }}</span>
          </div>
        </div>

        <p v-if="r.comment" class="review-comment">{{ r.comment }}</p>
        <p v-else class="muted" style="margin: 6px 0 0; font-size: 0.84rem">بدون متن توضیحی</p>

        <div v-if="r.reply?.text" class="review-reply-box">
          <div class="row between" style="margin-bottom: 4px">
            <strong style="font-size: 0.84rem; color: var(--accent)">
              پاسخ آرایشگاه<template v-if="r.reply.repliedByName || r.reply.repliedBy"> ({{ r.reply.repliedByName || r.reply.repliedBy }})</template>
            </strong>
            <span v-if="r.reply.repliedAt" class="muted" style="font-size: 0.76rem">
              {{ dateTime(r.reply.repliedAt) }}
            </span>
          </div>
          <p style="margin: 0; font-size: 0.88rem">{{ r.reply.text }}</p>
        </div>

        <div class="row top" style="justify-content: flex-end">
          <button type="button" class="btn-sm" :disabled="busy" @click="openReply(r)">
            {{ r.reply?.text ? 'ویرایش پاسخ' : 'ارسال پاسخ' }}
          </button>
          <button
            v-if="isAdmin()"
            type="button"
            class="danger btn-sm"
            :disabled="busy"
            @click="deleteReview(r)"
          >
            حذف نظر
          </button>
        </div>

        <form v-if="replyOpenId === r.id" class="inline-editor" @submit.prevent="submitReply(r)">
          <div class="field" style="margin-bottom: 10px">
            <label>متن پاسخ آرایشگاه (۲ تا ۴۰۰ حرف)</label>
            <textarea
              v-model="replyText"
              rows="2"
              maxlength="400"
              placeholder="پاسخ محترمانه خود را به نظر مشتری بنویسید..."
              required
            ></textarea>
            <span class="muted" style="font-size: 0.78rem">{{ faNum(replyText.trim().length) }} از ۴۰۰ حرف</span>
          </div>
          <div class="row">
            <button
              type="submit"
              class="primary btn-sm"
              :disabled="busy || replyText.trim().length < 2 || replyText.trim().length > 400"
            >
              {{ busy ? 'در حال ثبت...' : 'ثبت پاسخ' }}
            </button>
            <button type="button" class="ghost btn-sm" @click="replyOpenId = null">انصراف</button>
          </div>
        </form>
      </article>
    </div>

    <Pager :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
  </div>
</template>
