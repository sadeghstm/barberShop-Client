<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../../api.js';
import { useAction } from '../../composables/useAction.js';
import Msg from '../../components/Msg.vue';
import LocationPicker from '../../components/LocationPicker.vue';

const route = useRoute();
const base = computed(() => `/api/shops/${route.params.shopId}`);
const { error, notice, busy, run } = useAction();

const form = ref({ name: '', province: '', city: '', address: '', phone: '' });

onMounted(() =>
  run(async () => {
    const { shop } = await api.get(base.value);
    form.value = {
      name: shop.name,
      province: shop.province || '',
      city: shop.city || '',
      address: shop.address || '',
      phone: shop.phone || '',
    };
  }),
);

const save = () => run(() => api.patch(base.value, form.value), 'مشخصات آرایشگاه ذخیره شد');
</script>

<template>
  <Msg :error="error" :notice="notice" />

  <div class="card narrow-md">
    <h2 class="card-title">مشخصات آرایشگاه</h2>
    <form class="form-grid" @submit.prevent="save">
      <div class="field">
        <label>نام آرایشگاه</label>
        <input v-model="form.name" required />
      </div>
      <div class="field">
        <label>تلفن تماس</label>
        <input v-model="form.phone" class="ltr" />
      </div>
      <div class="span-2">
        <LocationPicker v-model:province="form.province" v-model:city="form.city" />
      </div>
      <div class="field span-2">
        <label>آدرس کامل</label>
        <input v-model="form.address" />
      </div>
      <div class="span-2" style="padding-top: 4px">
        <button class="primary" :disabled="busy">ذخیره مشخصات</button>
      </div>
    </form>
  </div>
</template>
