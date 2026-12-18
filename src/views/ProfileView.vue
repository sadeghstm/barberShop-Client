<script setup>
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api.js';
import {
  auth,
  switchRole,
  activeRole,
  canSwitchRole,
  orderedUserRoles,
  homePathForRole,
} from '../store/auth.js';
import { useAction } from '../composables/useAction.js';
import { ROLE_LABELS, money } from '../utils/format.js';
import Msg from '../components/Msg.vue';

const router = useRouter();
const name = ref(auth.user.name);
const { error, notice, busy, run } = useAction();

const initial = computed(() => (name.value || auth.user.mobile || 'ک').trim().slice(0, 1));
const roles = computed(() => orderedUserRoles());
const currentRole = computed(() => activeRole());

async function save() {
  const result = await run(() => api.patch('/api/users/me', { name: name.value }), 'اطلاعات پروفایل ذخیره شد');
  if (result?.user) auth.user.name = result.user.name;
}

async function onSwitch(role) {
  const updated = await run(() => switchRole(role), `نقش فعال به «${ROLE_LABELS[role] ?? role}» تغییر کرد`);
  if (updated) router.push(homePathForRole(updated.activeRole, updated));
}
</script>

<template>
  <div class="narrow-md" style="margin-inline: auto">
    <div class="page-head">
      <div>
        <span class="page-kicker">حساب کاربری</span>
        <h1>پروفایل من</h1>
      </div>
    </div>

    <Msg :error="error" :notice="notice" />

    <div class="card">
      <div class="profile-banner">
        <span class="avatar-circle">{{ initial }}</span>
        <div>
          <div style="font-weight: 600">{{ auth.user.name || 'کاربر بدون نام' }}</div>
          <div class="muted ltr">{{ auth.user.mobile }}</div>
        </div>
      </div>

      <form @submit.prevent="save">
        <div class="field">
          <label>نام و نام خانوادگی</label>
          <input v-model="name" placeholder="نام خود را وارد کنید" />
        </div>
        <button class="primary" :disabled="busy">ذخیره تغییرات</button>
      </form>
    </div>

    <div class="card">
      <h2 class="card-title">کیف پول و اعلان‌ها</h2>
      <div class="row between" style="gap: 14px; flex-wrap: wrap">
        <div>
          <div class="muted" style="font-size: 0.84rem">موجودی فعلی کیف پول</div>
          <div style="font-size: 1.35rem; font-weight: 800; color: var(--accent)">
            {{ money(auth.user.walletBalance ?? 0) }}
          </div>
        </div>
        <div class="row">
          <RouterLink to="/wallet" class="btn primary btn-sm">مدیریت و شارژ کیف پول</RouterLink>
          <RouterLink to="/notifications" class="btn btn-sm">مرکز اعلان‌ها</RouterLink>
        </div>
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">نقش‌های حساب شما</h2>
      <p class="muted" style="margin: 0 0 10px">
        نقش فعال کنونی: <strong style="color: var(--ink)">{{ ROLE_LABELS[currentRole] ?? currentRole }}</strong>
      </p>

      <div v-if="canSwitchRole()" class="role-cards">
        <button
          v-for="r in roles"
          :key="r"
          :class="r === currentRole ? 'accent' : ''"
          :disabled="busy || r === currentRole"
          @click="onSwitch(r)"
        >
          {{ ROLE_LABELS[r] ?? r }}
          <span v-if="r === currentRole" style="font-size: 0.75rem">(فعال)</span>
        </button>
      </div>
      <p v-else class="muted" style="margin: 0">
        این حساب فقط دارای نقش «مشتری» است.
      </p>
    </div>
  </div>
</template>
