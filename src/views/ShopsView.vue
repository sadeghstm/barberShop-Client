<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api.js';
import { auth } from '../store/auth.js';
import { faNum } from '../utils/format.js';
import { faDigits } from '../utils/jalali.js';
import {
  SHOP_SORT_OPTIONS,
  MIN_RATING_OPTIONS,
  buildShopListQuery,
} from '../utils/phase6.js';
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

const route = useRoute();
const router = useRouter();

const LIMIT = 10;
const shops = ref([]);
const total = ref(0);
const page = ref(1);
const loading = ref(true);
const error = ref('');

// Active shop filters
const searchText = ref('');
const appliedSearch = ref('');
const selectedProvince = ref('');
const selectedCity = ref('');
const selectedServiceId = ref('');
const minRating = ref(0);
const sortBy = ref('newest');
const servicesList = ref([]);
const favBusyId = ref(null);
const favError = ref('');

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

const hasActiveFilters = computed(() =>
  Boolean(
    appliedSearch.value ||
      selectedProvince.value ||
      selectedCity.value ||
      selectedServiceId.value ||
      Number(minRating.value) > 0 ||
      sortBy.value !== 'newest',
  ),
);

const selectedServiceTitle = computed(() => {
  if (!selectedServiceId.value) return '';
  const hit = servicesList.value.find((s) => String(s.id) === String(selectedServiceId.value));
  return hit?.title || hit?.name || '';
});

const selectedSortLabel = computed(() => {
  const hit = SHOP_SORT_OPTIONS.find((o) => o.value === sortBy.value);
  return hit?.label || '';
});

async function loadServicesCatalog() {
  try {
    const data = await api.get('/api/services');
    servicesList.value = Array.isArray(data?.items) ? data.items : [];
  } catch {
    servicesList.value = [];
  }
}

async function loadShops() {
  loading.value = true;
  error.value = '';
  try {
    const query = buildShopListQuery({
      page: page.value,
      limit: LIMIT,
      search: appliedSearch.value,
      province: selectedProvince.value,
      city: selectedCity.value,
      serviceId: selectedServiceId.value,
      minRating: minRating.value,
      sort: sortBy.value,
    });
    const data = await api.get(`/api/shops?${query}`);
    shops.value = data.items || [];
    total.value = Number(data.total ?? shops.value.length);
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}

function reloadFromFirstPage() {
  if (page.value === 1) loadShops();
  else page.value = 1;
}

function submitAdvancedSearch() {
  appliedSearch.value = searchText.value.trim();
  reloadFromFirstPage();
}

function applyShopFilter(province, city) {
  selectedProvince.value = province || '';
  selectedCity.value = city || '';
  reloadFromFirstPage();
}

function clearAllFilters() {
  searchText.value = '';
  appliedSearch.value = '';
  selectedProvince.value = '';
  selectedCity.value = '';
  selectedServiceId.value = '';
  minRating.value = 0;
  sortBy.value = 'newest';
  cityQuery.value = '';
  cityMatches.value = [];
  citySearchDone.value = false;
  pickedState.value = null;
  stateCities.value = [];
  reloadFromFirstPage();
}

async function toggleFavorite(shop) {
  if (!auth.user) {
    router.push({ name: 'login', query: { redirect: route.fullPath } });
    return;
  }
  if (!shop || favBusyId.value === shop.id) return;
  favBusyId.value = shop.id;
  favError.value = '';
  const prev = Boolean(shop.isFavorite);
  shop.isFavorite = !prev;
  try {
    if (prev) {
      await api.delete(`/api/favorites/${shop.id}`);
    } else {
      await api.post(`/api/favorites/${shop.id}`);
    }
  } catch (err) {
    shop.isFavorite = prev;
    favError.value = err.message || 'خطا در به‌روزرسانی علاقه‌مندی‌ها';
  } finally {
    favBusyId.value = null;
  }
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
  loadServicesCatalog();
  loadShops();
  nextTick(() => {
    setupScrollOnboardingObserver();
  });
});

onBeforeUnmount(() => {
  if (stepObserver) stepObserver.disconnect();
});

watch(page, loadShops);
watch([selectedServiceId, minRating, sortBy], reloadFromFirstPage);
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

      <!-- Advanced Search, Service, Rating & Sort Controls -->
      <div class="adv-filter-bar">
        <form class="adv-search-form" @submit.prevent="submitAdvancedSearch">
          <div class="field" style="margin-bottom: 0; flex: 1">
            <label for="shop-search-input">جستجو در نام، آدرس یا نشانی آرایشگاه</label>
            <div class="search-row" style="margin-top: 0">
              <input
                id="shop-search-input"
                v-model="searchText"
                placeholder="مثلاً پیرایش مدرن، خیابان ولیعصر..."
              />
              <button type="submit" class="btn primary btn-sm">جستجو</button>
              <button
                v-if="searchText || appliedSearch"
                type="button"
                class="ghost btn-sm"
                @click="searchText = ''; appliedSearch = ''; reloadFromFirstPage()"
              >
                پاک کردن
              </button>
            </div>
          </div>
        </form>

        <div class="adv-select-grid">
          <div class="field" style="margin-bottom: 0">
            <label for="shop-service-filter">فیلتر بر اساس خدمت</label>
            <select id="shop-service-filter" v-model="selectedServiceId">
              <option value="">همه خدمات</option>
              <option v-for="svc in servicesList" :key="svc.id" :value="String(svc.id)">
                {{ svc.title || svc.name }}
              </option>
            </select>
          </div>

          <div class="field" style="margin-bottom: 0">
            <label for="shop-rating-filter">حداقل امتیاز مشتریان</label>
            <select id="shop-rating-filter" v-model.number="minRating">
              <option v-for="opt in MIN_RATING_OPTIONS" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </div>

          <div class="field" style="margin-bottom: 0">
            <label for="shop-sort-filter">مرتب‌سازی نتایج</label>
            <select id="shop-sort-filter" v-model="sortBy">
              <option v-for="opt in SHOP_SORT_OPTIONS" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </div>
        </div>
      </div>
    </div>

    <!-- Active Filter Indicator -->
    <div v-if="hasActiveFilters" class="active-filter-bar">
      <div class="row" style="gap: 8px; flex-wrap: wrap">
        <span style="font-weight: 700">فیلترهای فعال:</span>
        <span v-if="appliedSearch" class="badge owner">جستجو: «{{ appliedSearch }}»</span>
        <span v-if="selectedCity" class="badge owner">شهر: {{ selectedCity }}</span>
        <span v-if="selectedProvince" class="badge owner">استان: {{ selectedProvince }}</span>
        <span v-if="selectedServiceTitle" class="badge owner">خدمت: {{ selectedServiceTitle }}</span>
        <span v-if="Number(minRating) > 0" class="badge owner">امتیاز: {{ faNum(minRating) }}+ ستاره</span>
        <span v-if="sortBy !== 'newest'" class="badge">مرتب‌سازی: {{ selectedSortLabel }}</span>
      </div>
      <button type="button" class="btn-sm" @click="clearAllFilters">پاک کردن همه فیلترها</button>
    </div>

    <div v-if="favError" class="alert error" style="margin-bottom: 16px">{{ favError }}</div>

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
        <p v-if="hasActiveFilters">
          آرایشگاهی مطابق با فیلترهای انتخاب‌شده پیدا نشد.
        </p>
        <p v-else>هنوز آرایشگاهی در سامانه ثبت نشده است.</p>
        <button v-if="hasActiveFilters" type="button" class="btn-sm primary" @click="clearAllFilters">مشاهده همه آرایشگاه‌ها</button>
      </div>

      <template v-else>
        <div class="row between" style="margin-bottom: 14px">
          <span class="muted">آرایشگاه‌های آماده رزرو</span>
          <span class="badge owner">{{ faNum(total) }} آرایشگاه فعال</span>
        </div>

        <div class="grid-2">
          <article v-for="(shop, idx) in shops" :key="shop.id" class="shop-card">
            <div>
              <div class="shop-card-top">
                <span class="badge">{{ [shop.province, shop.city].filter(Boolean).join('، ') || 'بدون شهر' }}</span>
                <div class="row" style="gap: 8px; flex-wrap: nowrap">
                  <button
                    type="button"
                    class="fav-btn"
                    :class="{ active: shop.isFavorite }"
                    :disabled="favBusyId === shop.id"
                    :title="shop.isFavorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'"
                    :aria-label="shop.isFavorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'"
                    :aria-pressed="Boolean(shop.isFavorite)"
                    @click="toggleFavorite(shop)"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" :fill="shop.isFavorite ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                  </button>
                  <span class="shop-index ltr">{{ faIndex(idx) }}</span>
                </div>
              </div>
              <h2 class="shop-name">
                <RouterLink :to="`/shops/${shop.id}`" class="shop-name-link">{{ shop.name }}</RouterLink>
              </h2>
              <div style="margin-bottom: 10px">
                <StarRating :average="shop.ratingAverage" :count="shop.ratingCount" compact />
              </div>
              <div class="shop-meta">
                <div>{{ shop.address }}</div>
                <div v-if="shop.phone" class="muted" style="margin-top: 4px">
                  تلفن: <span class="ltr">{{ faDigits(shop.phone) }}</span>
                </div>
              </div>
            </div>

            <RouterLink :to="`/shops/${shop.id}`" class="shop-card-foot shop-card-foot-link">
              <span>مشاهده آرایشگران و ثبت نوبت</span>
              <span aria-hidden="true">←</span>
            </RouterLink>
          </article>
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
