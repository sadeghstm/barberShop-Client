<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { api } from '../api.js';
import { faNum } from '../utils/format.js';
import { faDigits } from '../utils/jalali.js';
import {
  POPULAR_CITIES,
  PLATFORM_BENEFITS,
  WORKFLOW_ONBOARDING,
  searchFallbackStates,
  searchFallbackCitiesByState,
  searchFallbackCitiesByQuery,
} from '../utils/iranLocationsFallback.js';
import Pager from '../components/Pager.vue';
import StarRating from '../components/StarRating.vue';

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

// Onboarding workflow state (scroll-guided + interactive)
const onboardingRole = ref('customer'); // 'customer' | 'salon'
const activeStepIdx = ref(0);
const stepRefs = ref([]);
let stepObserver = null;

const currentOnboardingSteps = computed(() => WORKFLOW_ONBOARDING[onboardingRole.value] || []);
const activeOnboardingStep = computed(
  () => currentOnboardingSteps.value[activeStepIdx.value] || currentOnboardingSteps.value[0],
);

const faIndex = (i) => faDigits(String((page.value - 1) * LIMIT + i + 1).padStart(2, '0'));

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

// Mode 1: Search city directly (with graceful fallback to built-in Iranian cities)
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
  } catch {
    cityMatches.value = searchFallbackCitiesByQuery(q);
  } finally {
    citySearchDone.value = true;
    citySearching.value = false;
  }
}

function chooseCityFromSearch(c) {
  applyShopFilter('', c.name);
}

function pickQuickCity(cityName) {
  if (selectedCity.value === cityName) {
    clearAllFilters();
  } else {
    applyShopFilter('', cityName);
  }
}

// Mode 2: Browse provinces -> pick province -> list cities -> pick city
async function loadStates(filterText = '') {
  statesLoading.value = true;
  locError.value = '';
  try {
    const qs = filterText.trim() ? `?state=${encodeURIComponent(filterText.trim())}` : '';
    states.value = (await api.get(`/api/locations/states${qs}`)).items;
  } catch {
    states.value = searchFallbackStates(filterText);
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
  } catch {
    stateCities.value = searchFallbackCitiesByState(st.id || st.name);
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

function scrollToId(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function setupScrollOnboardingObserver() {
  if (stepObserver) {
    stepObserver.disconnect();
    stepObserver = null;
  }
  if (typeof IntersectionObserver === 'undefined') return;

  stepObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const idx = Number(entry.target.getAttribute('data-step-idx'));
          if (!Number.isNaN(idx)) {
            activeStepIdx.value = idx;
          }
        }
      }
    },
    {
      root: null,
      rootMargin: '-25% 0px -45% 0px',
      threshold: 0.25,
    },
  );

  stepRefs.value.forEach((el) => {
    if (el) stepObserver.observe(el);
  });
}

function switchOnboardingRole(role) {
  onboardingRole.value = role;
  activeStepIdx.value = 0;
  nextTick(() => {
    setupScrollOnboardingObserver();
  });
}

onMounted(() => {
  loadShops();
  nextTick(() => {
    setupScrollOnboardingObserver();
  });
});

onBeforeUnmount(() => {
  if (stepObserver) stepObserver.disconnect();
});

watch(page, loadShops);
</script>

<template>
  <!-- 1. Hero Platform Introduction -->
  <section class="hero-intro">
    <div class="hero-grid">
      <div>
        <span class="page-kicker">پلتفرم یکپارچه نوبت‌دهی و مدیریت صف آرایشگاه</span>
        <h1>نوبتِ دقیقِ آرایشگاه، بدونِ معطلی در سالن</h1>
        <p class="lead">
          سامانه نوبت‌دهی آرایشگاه به شما کمک می‌کند پیش از مراجعه، آرایشگر و خدمت دلخواهتان را در شهر خود انتخاب کنید، زمان حضور را روی تقویم شمسی با دقت ۵ دقیقه‌ای رزرو نمایید و بدون انتظار در صف‌های شلوغ خدمات بگیرید.
        </p>

        <div class="hero-cta-row">
          <button type="button" class="btn primary" @click="scrollToId('search-section')">
            جستجو و انتخاب آرایشگاه ↓
          </button>
          <button type="button" class="btn" @click="scrollToId('onboarding-section')">
            چطور کار می‌کند؟ (راهنمای گام‌به‌گام)
          </button>
        </div>
      </div>

      <div class="hero-highlights">
        <div class="hero-stat-card">
          <span class="hero-stat-num">گام‌های ۵ دقیقه‌ای</span>
          <div class="hero-stat-title">زمان‌بندی دقیق ۵ دقیقه‌ای</div>
          <p class="hero-stat-desc">انتخاب ساعت و دقیقه استاندارد بدون خطای تداخل نوبت‌ها</p>
        </div>
        <div class="hero-stat-card teal">
          <span class="hero-stat-num">تقویم شمسی</span>
          <div class="hero-stat-title">تقویم کامل شمسی</div>
          <p class="hero-stat-desc">نمایش ماه‌ها و روزهای ایرانی به همراه میانبر امروز و فردا</p>
        </div>
        <div class="hero-stat-card teal">
          <span class="hero-stat-num">صف یکپارچه</span>
          <div class="hero-stat-title">صف هماهنگ آنلاین و حضوری</div>
          <p class="hero-stat-desc">ثبت مراجعین حضوری در انتهای صف بدون برهم زدن نوبت‌های آنلاین</p>
        </div>
        <div class="hero-stat-card">
          <span class="hero-stat-num">پنل هوشمند</span>
          <div class="hero-stat-title">پنل اختصاصی آرایشگر و سالن</div>
          <p class="hero-stat-desc">تعریف تعرفه خدمات، مدیریت زنده صف روزانه و جابه‌جایی نوبت</p>
        </div>
      </div>
    </div>
  </section>

  <!-- 2. Platform Benefits Section -->
  <section class="benefits-section">
    <div class="section-header">
      <div>
        <span class="page-kicker">چرا این سامانه؟</span>
        <h2>مزایای پلتفرم برای مشتریان و آرایشگران</h2>
      </div>
      <span class="muted">طراحی‌شده برای حذف ساعت‌ها انتظار در آرایشگاه</span>
    </div>

    <div class="benefits-grid">
      <article
        v-for="b in PLATFORM_BENEFITS"
        :key="b.num"
        class="benefit-card"
        :class="{ teal: b.tone === 'teal' }"
      >
        <div>
          <span class="benefit-num">{{ b.num }}</span>
          <div class="benefit-title">{{ b.title }}</div>
          <p class="benefit-desc">{{ b.desc }}</p>
        </div>
      </article>
    </div>
  </section>

  <!-- 3. Centered Barbershop Search & Directory (Middle of Page) -->
  <section id="search-section" class="search-hub-section">
    <div class="section-header centered">
      <span class="page-kicker">جستجو در فهرست سراسری</span>
      <h2>جستجو و انتخاب آرایشگاه در شهر شما</h2>
      <p class="muted" style="font-size: 0.96rem">
        نام شهر خود را جستجو کنید یا از فهرست استان‌ها انتخاب نمایید تا آرایشگاه‌های فعال همان شهر نمایش داده شوند.
      </p>
    </div>

    <div class="location-box">
      <div class="location-head">
        <strong>جستجوی آرایشگاه بر اساس شهر یا استان</strong>
        <div class="mode-switch">
          <button type="button" :class="{ active: searchMode === 'city' }" @click="searchMode = 'city'">جستجوی مستقیم شهر</button>
          <button type="button" :class="{ active: searchMode === 'province' }" @click="switchToProvinceMode">انتخاب از روی استان</button>
        </div>
      </div>

      <!-- Mode A: Direct City Search -->
      <div v-if="searchMode === 'city'">
        <form class="search-row" @submit.prevent="searchCities">
          <input
            v-model="cityQuery"
            placeholder="نام شهر خود را وارد کنید (مثلاً تهران، اصفهان، مشهد...)"
            aria-label="جستجوی شهر"
          />
          <button class="btn primary" :disabled="citySearching">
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
        <p v-else-if="citySearchDone" class="muted" style="margin: 12px 0 0">
          شهری با عنوان «{{ cityQuery }}» پیدا نشد.
        </p>

        <!-- Quick Popular Cities -->
        <div class="quick-cities-bar">
          <span class="quick-cities-label">شهرهای پرتردد:</span>
          <button
            v-for="cityName in POPULAR_CITIES"
            :key="cityName"
            type="button"
            class="city-chip"
            :class="{ selected: selectedCity === cityName }"
            @click="pickQuickCity(cityName)"
          >
            {{ cityName }}
          </button>
        </div>
      </div>

      <!-- Mode B: Province -> Cities -->
      <div v-else>
        <form class="search-row" style="margin-bottom: 12px" @submit.prevent="loadStates(stateQuery)">
          <input
            v-model="stateQuery"
            placeholder="فیلتر نام استان (مثلاً تهران، فارس، خراسان...)"
            aria-label="جستجوی استان"
          />
          <button class="btn primary" :disabled="statesLoading">جستجوی استان</button>
          <button v-if="stateQuery" type="button" class="btn ghost" @click="stateQuery = ''; loadStates('')">همه استان‌ها</button>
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

        <div v-if="pickedState" style="margin-top: 16px; padding-top: 14px; border-top: 1px dashed var(--rule-strong)">
          <div class="row between" style="margin-bottom: 10px">
            <span style="font-size: 0.88rem; font-weight: 700">شهرهای استان {{ pickedState.name }}:</span>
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

      <div v-if="locError" class="alert error">
        {{ locError }}
      </div>
    </div>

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

    <!-- Directory Results -->
    <div v-if="loading" class="loading-state">
      <span class="spinner" aria-hidden="true"></span>
      <span>در حال دریافت فهرست آرایشگاه‌ها...</span>
    </div>

    <div v-else-if="error" class="empty-state">
      <p style="color: var(--ink); font-weight: 700; margin-bottom: 6px">ارتباط با سرور فهرست آرایشگاه‌ها برقرار نشد</p>
      <p class="muted" style="margin-bottom: 16px">{{ error }}</p>
      <button type="button" class="btn primary btn-sm" @click="loadShops">تلاش مجدد برای دریافت فهرست</button>
    </div>

    <template v-else>
      <div v-if="shops.length === 0" class="empty-state">
        <p v-if="selectedCity">
          در شهر <strong>«{{ selectedCity }}»</strong> هنوز آرایشگاهی در سامانه ثبت نشده است.
        </p>
        <p v-else-if="selectedProvince">
          در استان <strong>«{{ selectedProvince }}»</strong> هنوز آرایشگاهی ثبت نشده است.
        </p>
        <p v-else>هنوز آرایشگاهی در سامانه ثبت نشده است.</p>
        <button v-if="selectedProvince || selectedCity" class="btn-sm primary" @click="clearAllFilters">مشاهده همه آرایشگاه‌ها</button>
      </div>

      <template v-else>
        <div class="row between" style="margin-bottom: 14px">
          <span class="muted">آرایشگاه‌های آماده رزرو</span>
          <span class="badge owner">{{ faNum(total) }} آرایشگاه فعال</span>
        </div>

        <div class="grid-2">
          <RouterLink v-for="(shop, idx) in shops" :key="shop.id" :to="`/shops/${shop.id}`" class="shop-card">
            <div>
              <div class="shop-card-top">
                <span class="badge">{{ [shop.province, shop.city].filter(Boolean).join('، ') || 'بدون شهر' }}</span>
                <span class="shop-index ltr">{{ faIndex(idx) }}</span>
              </div>
              <h2 class="shop-name">{{ shop.name }}</h2>
              <div style="margin-bottom: 10px">
                <StarRating :average="shop.ratingAverage" :count="shop.ratingCount" compact />
              </div>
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
      </template>
    </template>

    <Pager :page="page" :total="total" :limit="LIMIT" @change="(p) => (page = p)" />
  </section>

  <!-- 4. Scroll-Guided Interactive Workflow Onboarding -->
  <section id="onboarding-section" class="onboarding-section">
    <div class="section-header centered">
      <span class="page-kicker">آشنایی گام‌به‌گام با سامانه</span>
      <h2>سامانه چطور کار می‌کند؟ (راهنمای جریان کاری)</h2>
      <p class="muted" style="font-size: 0.95rem">
        با اسکرول کردن روی مراحل زیر یا کلیک روی هر گام، منطق کامل کارکرد سامانه را برای مشتریان و مدیران آرایشگاه ببینید.
      </p>
    </div>

    <div class="onboarding-track-switch">
      <div class="mode-switch">
        <button
          type="button"
          :class="{ active: onboardingRole === 'customer' }"
          @click="switchOnboardingRole('customer')"
        >
          مسیر مشتری (رزرو آنلاین نوبت)
        </button>
        <button
          type="button"
          :class="{ active: onboardingRole === 'salon' }"
          @click="switchOnboardingRole('salon')"
        >
          مسیر آرایشگر و مدیر سالن
        </button>
      </div>
    </div>

    <div class="onboarding-layout">
      <!-- Scrollable Steps Column -->
      <div class="onboarding-steps-list">
        <article
          v-for="(item, idx) in currentOnboardingSteps"
          :key="`${onboardingRole}-${idx}`"
          :ref="(el) => (stepRefs[idx] = el)"
          :data-step-idx="idx"
          class="onboarding-step-card"
          :class="{ active: activeStepIdx === idx }"
          @click="activeStepIdx = idx"
        >
          <div class="onboarding-step-top">
            <span class="onboarding-step-num">{{ item.step }}</span>
            <span class="onboarding-step-badge">{{ item.badge }}</span>
          </div>
          <h4 class="onboarding-step-title">{{ item.title }}</h4>
          <p class="onboarding-step-desc">{{ item.desc }}</p>
        </article>
      </div>

      <!-- Sticky Live Preview Panel -->
      <aside v-if="activeOnboardingStep" class="onboarding-preview-panel">
        <span class="onboarding-preview-kicker">
          {{ activeOnboardingStep.step }} — {{ activeOnboardingStep.badge }}
        </span>
        <div class="onboarding-preview-title">{{ activeOnboardingStep.previewTitle }}</div>
        <p class="muted" style="line-height: 1.7">{{ activeOnboardingStep.desc }}</p>

        <ul class="onboarding-preview-list">
          <li v-for="(feat, fIdx) in activeOnboardingStep.previewItems" :key="fIdx">
            <span class="onboarding-check" aria-hidden="true">✓</span>
            <span>{{ feat }}</span>
          </li>
        </ul>

        <div class="row between">
          <button
            type="button"
            class="btn primary btn-sm"
            @click="scrollToId('search-section')"
          >
            شروع جستجوی آرایشگاه ↑
          </button>
          <RouterLink to="/login" class="btn btn-sm">ورود به حساب کاربری</RouterLink>
        </div>

        <div class="onboarding-progress-dots" aria-hidden="true">
          <span
            v-for="(_, dIdx) in currentOnboardingSteps"
            :key="dIdx"
            class="onboarding-dot"
            :class="{ active: dIdx <= activeStepIdx }"
          ></span>
        </div>
      </aside>
    </div>
  </section>
</template>
