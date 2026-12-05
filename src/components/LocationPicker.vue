<script setup>
import { ref, watch, onMounted } from 'vue';
import { api } from '../api.js';
import {
  searchFallbackStates,
  searchFallbackCitiesByState,
  searchFallbackCitiesByQuery,
} from '../utils/iranLocationsFallback.js';

const props = defineProps({
  province: { type: String, default: '' },
  city: { type: String, default: '' },
});
const emit = defineEmits(['update:province', 'update:city']);

const mode = ref('province'); // 'province' | 'search'
const states = ref([]);
const provinceCities = ref([]);
const loadingStates = ref(false);
const loadingCities = ref(false);
const locError = ref('');

const selectedStateId = ref('');
const citySearchQuery = ref('');
const searchResults = ref([]);
const searching = ref(false);

async function loadStates() {
  loadingStates.value = true;
  locError.value = '';
  try {
    states.value = (await api.get('/api/locations/states')).items;
  } catch {
    states.value = searchFallbackStates();
  } finally {
    syncSelectedState();
    loadingStates.value = false;
  }
}

function syncSelectedState() {
  if (!props.province || !states.value.length) return;
  const hit = states.value.find((s) => s.name === props.province);
  if (hit && String(hit.id) !== String(selectedStateId.value)) {
    selectedStateId.value = hit.id;
    loadCitiesForState(hit.id);
  }
}

async function loadCitiesForState(stateId) {
  provinceCities.value = [];
  if (!stateId) return;
  loadingCities.value = true;
  locError.value = '';
  try {
    provinceCities.value = (await api.get(`/api/locations/cities?state_id=${encodeURIComponent(stateId)}`)).items;
  } catch {
    provinceCities.value = searchFallbackCitiesByState(stateId);
  } finally {
    loadingCities.value = false;
  }
}

function onStateChange() {
  const st = states.value.find((s) => String(s.id) === String(selectedStateId.value));
  emit('update:province', st ? st.name : '');
  emit('update:city', '');
  if (st) loadCitiesForState(st.id);
  else provinceCities.value = [];
}

function onCitySelect(e) {
  emit('update:city', e.target.value);
}

async function searchCity() {
  const q = citySearchQuery.value.trim();
  if (!q) {
    searchResults.value = [];
    return;
  }
  searching.value = true;
  locError.value = '';
  try {
    searchResults.value = (await api.get(`/api/locations/cities?city=${encodeURIComponent(q)}`)).items.slice(0, 30);
  } catch {
    searchResults.value = searchFallbackCitiesByQuery(q);
  } finally {
    searching.value = false;
  }
}

function pickSearchedCity(c) {
  emit('update:city', c.name);
  if (c.stateName) emit('update:province', c.stateName);
  searchResults.value = [];
  citySearchQuery.value = c.name;
}

onMounted(loadStates);
watch(() => props.province, syncSelectedState);
</script>

<template>
  <div class="card-subtle" style="margin-bottom: 0; padding: 14px 16px">
    <div class="row between" style="margin-bottom: 10px">
      <span style="font-size: 0.84rem; font-weight: 600">موقعیت جغرافیایی (استان و شهر)</span>
      <div class="mode-switch">
        <button type="button" :class="{ active: mode === 'province' }" @click="mode = 'province'">انتخاب از استان</button>
        <button type="button" :class="{ active: mode === 'search' }" @click="mode = 'search'">جستجوی شهر</button>
      </div>
    </div>

    <p v-if="locError" class="muted" style="color: var(--bad); margin: 0 0 8px">{{ locError }}</p>

    <div v-if="mode === 'province'" class="form-grid">
      <div class="field">
        <label>استان</label>
        <select v-model="selectedStateId" :disabled="loadingStates" @change="onStateChange">
          <option value="">{{ loadingStates ? 'در حال دریافت استان‌ها...' : 'انتخاب استان...' }}</option>
          <option v-for="s in states" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </div>

      <div class="field">
        <label>شهر</label>
        <select :value="city" :disabled="!selectedStateId || loadingCities" @change="onCitySelect">
          <option value="">{{ loadingCities ? 'در حال دریافت شهرها...' : 'انتخاب شهر...' }}</option>
          <option v-for="c in provinceCities" :key="c.id || c.name" :value="c.name">{{ c.name }}</option>
        </select>
      </div>
    </div>

    <div v-else>
      <div class="row">
        <input
          v-model="citySearchQuery"
          placeholder="نام شهر را تایپ کنید (مثلاً تهران، شیراز، تبریز...)"
          style="flex: 1"
          @keydown.enter.prevent="searchCity"
        />
        <button type="button" class="btn-sm primary" :disabled="searching" @click="searchCity">
          {{ searching ? '...' : 'جستجو' }}
        </button>
      </div>

      <div v-if="searchResults.length" class="city-results">
        <button
          v-for="c in searchResults"
          :key="`${c.stateId}-${c.id}-${c.name}`"
          type="button"
          class="city-chip"
          :class="{ selected: c.name === city }"
          @click="pickSearchedCity(c)"
        >
          <span>{{ c.name }}</span>
          <span v-if="c.stateName" class="chip-sub">({{ c.stateName }})</span>
        </button>
      </div>
    </div>

    <div v-if="province || city" class="muted" style="margin-top: 10px; font-size: 0.82rem">
      انتخاب فعلی:
      <strong style="color: var(--ink)">{{ [province, city].filter(Boolean).join(' — ') }}</strong>
    </div>
  </div>
</template>
