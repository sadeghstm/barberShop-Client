<script setup>
import { ref, watch, onMounted } from 'vue';
import { api } from '../api.js';
import { faNum } from '../utils/format.js';
import Pager from '../components/Pager.vue';

const LIMIT = 10;
const shops = ref([]);
const total = ref(0);
const page = ref(1);
const loading = ref(true);
const error = ref('');

// Active shop filters
const selectedProvince = ref('');
const selectedCity = ref('');

// Location browser state
const searchMode = ref('city'); // 'city' | 'province'
const cityQuery = ref('');
const cityMatches = ref([]);
const citySearching = ref(false);
const citySearchDone = ref(false);

const states = ref([]);
const stateQuery = ref('');
const statesLoading = ref(false);
const pickedState = ref(null);
const stateCities = ref([]);
const stateCitiesLoading = ref(false);
const locError = ref('');

const faIndex = (i) => String((page.value - 1) * LIMIT + i + 1).padStart(2, '0');

async function loadShops() {
  loading.value = true;
  error.value = '';
  try {
    const query = new URLSearchParams({ page: page.value, limit: LIMIT });
    if (selectedProvince.value) query.set('province', selectedProvince.value);
    if (selectedCity.value) query.set('city', selectedCity.value);
    const data = await api.get(`/api/shops?${query}`);
    shops.value = data.items;
    total.value = data.total;
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}

function applyShopFilter(province, city) {
  selectedProvince.value = province || '';
  selectedCity.value = city || '';
  if (page.value === 1) loadShops();
  else page.value = 1;
}

function clearAllFilters() {
  selectedProvince.value = '';
  selectedCity.value = '';
  cityQuery.value = '';
  cityMatches.value = [];
  citySearchDone.value = false;
  pickedState.value = null;
  stateCities.value = [];
  if (page.value === 1) loadShops();
  else page.value = 1;
}

// Mode 1: Search city directly via Iran Locations API
async function searchCities() {
  const q = cityQuery.value.trim();
  if (!q) {
    cityMatches.value = [];
    citySearchDone.value = false;
    return;
  }
  citySearching.value = true;
  citySearchDone.value = false;
  locError.value = '';
  try {
    cityMatches.value = (await api.get(`/api/locations/cities?city=${encodeURIComponent(q)}`)).items.slice(0, 40);
    citySearchDone.value = true;
  } catch (err) {
    locError.value = err.message;
  } finally {
    citySearching.value = false;
  }
}

function chooseCityFromSearch(c) {
  applyShopFilter('', c.name);
}

// Mode 2: Browse provinces -> pick province -> list cities -> pick city
async function loadStates(filterText = '') {
  statesLoading.value = true;
  locError.value = '';
  try {
    const qs = filterText.trim() ? `?state=${encodeURIComponent(filterText.trim())}` : '';
    states.value = (await api.get(`/api/locations/states${qs}`)).items;
  } catch (err) {
    locError.value = err.message;
  } finally {
    statesLoading.value = false;
  }
}

async function selectProvince(st) {
  pickedState.value = st;
  stateCities.value = [];
  stateCitiesLoading.value = true;
  locError.value = '';
  try {
    const qs = st.id ? `state_id=${encodeURIComponent(st.id)}` : `state=${encodeURIComponent(st.name)}`;
    stateCities.value = (await api.get(`/api/locations/cities?${qs}`)).items;
  } catch (err) {
    locError.value = err.message;
  } finally {
    stateCitiesLoading.value = false;
  }
}

function chooseCityFromProvince(c) {
  applyShopFilter(pickedState.value?.name || '', c.name);
}

function switchToProvinceMode() {
  searchMode.value = 'province';
  if (!states.value.length) loadStates();
}

onMounted(loadShops);
watch(page, loadShops);
</script>

<template>
  <div class="page-head">
    <div>
      <span class="page-kicker">فهرست آرایشگاه‌ها</span>
      <h1>انتخاب آرایشگاه و ثبت نوبت</h1>
      <p class="lead">شهر یا استان خود را انتخاب کنید تا آرایشگاه‌های فعال همان شهر را ببینید و نوبت بگیرید.</p>
    </div>
    <span v-if="!loading && total > 0" class="muted">{{ faNum(total) }} آرایشگاه فعال</span>
  </div>

  <!-- Iran Locations Province & City Finder -->
  <section class="location-box">
    <div class="location-head">
      <strong style="font-size: 0.94rem">جستجوی آرایشگاه بر اساس شهر یا استان</strong>
      <div class="mode-switch">
        <button type="button" :class="{ active: searchMode === 'city' }" @click="searchMode = 'city'">جستجوی مستقیم شهر</button>
        <button type="button" :class="{ active: searchMode === 'province' }" @click="switchToProvinceMode">انتخاب از روی استان</button>
      </div>
    </div>

    <div v-if="locError" class="alert error" style="margin-bottom: 12px">{{ locError }}</div>

    <!-- Mode A: Direct City Search -->
    <div v-if="searchMode === 'city'">
      <form class="row" @submit.prevent="searchCities">
        <input
          v-model="cityQuery"
          placeholder="نام شهر خود را وارد کنید (مثلاً تهران، اصفهان، مشهد...)"
          style="flex: 1"
          aria-label="جستجوی شهر"
        />
        <button class="primary btn-sm" :disabled="citySearching">
          {{ citySearching ? 'در حال جستجو...' : 'جستجوی شهر' }}
        </button>
      </form>

      <div v-if="cityMatches.length" class="city-results">
        <button
          v-for="c in cityMatches"
          :key="`${c.stateId}-${c.id}-${c.name}`"
          type="button"
          class="city-chip"
          :class="{ selected: selectedCity === c.name }"
          @click="chooseCityFromSearch(c)"
        >
          <span>{{ c.name }}</span>
          <span v-if="c.stateName" class="chip-sub">({{ c.stateName }})</span>
        </button>
      </div>
      <p v-else-if="citySearchDone" class="muted" style="margin: 10px 0 0">
        شهری با عنوان «{{ cityQuery }}» پیدا نشد.
      </p>
    </div>

    <!-- Mode B: Province -> Cities -->
    <div v-else>
      <form class="row" style="margin-bottom: 10px" @submit.prevent="loadStates(stateQuery)">
        <input
          v-model="stateQuery"
          placeholder="فیلتر نام استان (مثلاً تهران، فارس...)"
          style="flex: 1"
          aria-label="جستجوی استان"
        />
        <button class="btn-sm" :disabled="statesLoading">جستجوی استان</button>
        <button v-if="stateQuery" type="button" class="ghost btn-sm" @click="stateQuery = ''; loadStates('')">همه استان‌ها</button>
      </form>

      <div v-if="statesLoading" class="muted">در حال دریافت فهرست استان‌ها...</div>
      <div v-else class="city-results">
        <button
          v-for="st in states"
          :key="st.id || st.name"
          type="button"
          class="city-chip"
          :class="{ selected: pickedState?.name === st.name }"
          @click="selectProvince(st)"
        >
          {{ st.name }}
        </button>
      </div>

      <div v-if="pickedState" style="margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--rule)">
        <div class="row between" style="margin-bottom: 8px">
          <span style="font-size: 0.85rem; font-weight: 600">شهرهای استان {{ pickedState.name }}:</span>
          <button
            type="button"
            class="ghost btn-sm"
            @click="applyShopFilter(pickedState.name, '')"
          >
            همه آرایشگاه‌های استان {{ pickedState.name }}
          </button>
        </div>

        <div v-if="stateCitiesLoading" class="muted">در حال دریافت شهرهای استان {{ pickedState.name }}...</div>
        <div v-else-if="stateCities.length" class="city-results">
          <button
            v-for="c in stateCities"
            :key="c.id || c.name"
            type="button"
            class="city-chip"
            :class="{ selected: selectedCity === c.name }"
            @click="chooseCityFromProvince(c)"
          >
            {{ c.name }}
          </button>
        </div>
        <p v-else class="muted" style="margin: 6px 0 0">شهری برای این استان یافت نشد.</p>
      </div>
    </div>
  </section>

  <!-- Active Filter Indicator -->
  <div v-if="selectedProvince || selectedCity" class="active-filter-bar">
    <span>
      نمایش آرایشگاه‌های
      <strong v-if="selectedCity">شهر {{ selectedCity }}</strong>
      <template v-if="selectedProvince && selectedCity"> (استان {{ selectedProvince }})</template>
      <strong v-else-if="selectedProvince">استان {{ selectedProvince }}</strong>
    </span>
    <button class="btn-sm" @click="clearAllFilters">نمایش همه آرایشگاه‌ها</button>
  </div>

  <!-- Results -->
  <div v-if="loading" class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>در حال دریافت فهرست آرایشگاه‌ها...</span>
  </div>

  <div v-else-if="error" class="alert error">{{ error }}</div>

  <div v-else-if="shops.length === 0" class="empty-state">
    <p v-if="selectedCity">
      در شهر <strong>«{{ selectedCity }}»</strong> هنوز آرایشگاهی در سامانه ثبت نشده است.
    </p>
    <p v-else-if="selectedProvince">
      در استان <strong>«{{ selectedProvince }}»</strong> هنوز آرایشگاهی ثبت نشده است.
    </p>
    <p v-else>هنوز آرایشگاهی در سامانه ثبت نشده است.</p>
    <button v-if="selectedProvince || selectedCity" class="btn-sm primary" @click="clearAllFilters">مشاهده همه آرایشگاه‌ها</button>
  </div>

  <div v-else class="grid-2">
    <RouterLink v-for="(shop, idx) in shops" :key="shop.id" :to="`/shops/${shop.id}`" class="shop-card">
      <div>
        <div class="shop-card-top">
          <span class="badge">{{ [shop.province, shop.city].filter(Boolean).join('، ') || 'بدون شهر' }}</span>
          <span class="shop-index ltr">{{ faIndex(idx) }}</span>
        </div>
        <h2 class="shop-name">{{ shop.name }}</h2>
        <div class="shop-meta">
          <div>{{ shop.address }}</div>
          <div v-if="shop.phone" class="muted" style="margin-top: 4px">
            تلفن: <span class="ltr">{{ shop.phone }}</span>
          </div>
        </div>
      </div>

      <div class="shop-card-foot">
        <span>مشاهده آرایشگران و ثبت نوبت</span>
        <span aria-hidden="true">←</span>
      </div>
    </RouterLink>
  </div>

  <Pager :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
</template>
