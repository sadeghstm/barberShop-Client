<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { sendOtp, verifyOtp } from '../store/auth.js';
import { useAction } from '../composables/useAction.js';
import Msg from '../components/Msg.vue';

const route = useRoute();
const router = useRouter();
const { error, busy, run } = useAction();

const mobile = ref('');
const code = ref('');
const step = ref('mobile');

async function submitMobile() {
  if (await run(() => sendOtp(mobile.value))) step.value = 'code';
}

async function submitCode() {
  if (await run(() => verifyOtp(mobile.value, code.value))) {
    router.push(route.query.redirect || '/');
  }
}
</script>

<template>
  <div class="auth-wrap">
    <div class="auth-card narrow">
      <span class="step-tag">{{ step === 'mobile' ? 'گام ۱ از ۲' : 'گام ۲ از ۲' }}</span>
      <h1 style="font-size: 1.6rem; margin-bottom: 6px">ورود یا ثبت‌نام</h1>
      <p class="muted" style="margin: 0 0 22px">
        <template v-if="step === 'mobile'">شماره موبایل خود را وارد کنید تا کد تایید ارسال شود.</template>
        <template v-else>کد ۵ رقمی ارسال‌شده به <strong class="ltr">{{ mobile }}</strong> را وارد کنید. (در حالت آزمایشی: <span class="ltr">۱۲۳۴۵</span>)</template>
      </p>

      <Msg :error="error" />

      <form v-if="step === 'mobile'" @submit.prevent="submitMobile">
        <div class="field">
          <label>شماره موبایل</label>
          <input v-model="mobile" class="ltr" inputmode="numeric" placeholder="۰۹۱۲۳۴۵۶۷۸۹" autofocus />
        </div>
        <button class="primary btn-block" :disabled="busy">ارسال کد تایید</button>
      </form>

      <form v-else @submit.prevent="submitCode">
        <div class="field">
          <label>کد تایید ۵ رقمی</label>
          <input v-model="code" class="code-input" inputmode="numeric" maxlength="5" placeholder="•••••" autofocus />
        </div>
        <div class="row" style="margin-top: 16px">
          <button class="primary" style="flex: 1" :disabled="busy">تایید و ورود</button>
          <button type="button" class="ghost" :disabled="busy" @click="step = 'mobile'; code = ''">تغییر شماره</button>
        </div>
      </form>
    </div>
  </div>
</template>
