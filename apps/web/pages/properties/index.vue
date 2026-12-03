<script setup lang="ts">
import type { FilterState } from '~/components/PropertyFilters.vue';
import type { Paginated, PropertyApi } from '~/types/property';

useSeoMeta({
  title: 'Browse homes',
  description: 'Verified rental homes in Addis Ababa. Filter by area, budget, size and amenities.',
});

const route = useRoute();
const router = useRouter();
const { apiBase, errorMessage } = useApi();

const SORTS = [
  { value: 'relevance', label: 'Recently verified' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

function q(name: string): string {
  const v = route.query[name];
  return typeof v === 'string' ? v : '';
}

/** URL → filter state. Unknown or malformed values are ignored rather than sent to the API. */
const filters = computed<FilterState>(() => ({
  city: q('city'),
  neighborhood: q('neighborhood'),
  type: q('type'),
  minRent: /^\d{1,9}(\.\d{1,2})?$/.test(q('minRent')) ? q('minRent') : '',
  maxRent: /^\d{1,9}(\.\d{1,2})?$/.test(q('maxRent')) ? q('maxRent') : '',
  bedrooms: ['1', '2', '3', '4', '5'].includes(q('bedrooms')) ? q('bedrooms') : '',
  bathrooms: ['1', '2', '3'].includes(q('bathrooms')) ? q('bathrooms') : '',
  furnishing: q('furnishing'),
  water: q('water') === 'true',
  electricity: q('electricity') === 'true',
  internet: q('internet') === 'true',
  parking: q('parking') === 'true',
  amenities: q('amenities') ? q('amenities').split(',').filter(Boolean) : [],
  availableOnly: q('availableOnly') === 'true',
}));

const sort = computed(() => (SORTS.some((s) => s.value === q('sort')) ? q('sort') : 'relevance'));
const page = computed(() => Math.max(1, Number(q('page')) || 1));

/** Filter state → URL query. Defaults are left out so URLs stay short. */
function toQuery(f: FilterState, s: string, p: number): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (k: string, v: string | boolean | string[]) => {
    if (Array.isArray(v)) {
      if (v.length) out[k] = v.join(',');
    } else if (typeof v === 'boolean') {
      if (v) out[k] = 'true';
    } else if (v !== '') {
      out[k] = v;
    }
  };
  put('city', f.city.trim());
  put('neighborhood', f.neighborhood.trim());
  put('type', f.type);
  put('minRent', f.minRent);
  put('maxRent', f.maxRent);
  put('bedrooms', f.bedrooms);
  put('bathrooms', f.bathrooms);
  put('furnishing', f.furnishing);
  put('water', f.water);
  put('electricity', f.electricity);
  put('internet', f.internet);
  put('parking', f.parking);
  put('amenities', f.amenities);
  put('availableOnly', f.availableOnly);
  if (s !== 'relevance') out.sort = s;
  if (p > 1) out.page = String(p);
  return out;
}

/** Filter state → API query parameters. */
const apiQuery = computed(() => {
  const f = filters.value;
  const params: Record<string, string | number> = { page: page.value, pageSize: 12, sort: sort.value };
  if (f.city.trim()) params.city = f.city.trim();
  if (f.neighborhood.trim()) params.neighborhood = f.neighborhood.trim();
  if (f.type) params.type = f.type;
  if (f.minRent) params.minRent = f.minRent;
  if (f.maxRent) params.maxRent = f.maxRent;
  if (f.bedrooms) params.bedrooms = Number(f.bedrooms);
  if (f.bathrooms) params.bathrooms = Number(f.bathrooms);
  if (f.furnishing) params.furnishing = f.furnishing;
  if (f.water) params.waterAvailable = 'true';
  if (f.electricity) params.electricityAvailable = 'true';
  if (f.internet) params.internetAvailable = 'true';
  if (f.parking) params.parkingAvailable = 'true';
  if (f.amenities.length) params.amenities = f.amenities.join(',');
  if (f.availableOnly) params.availableOnly = 'true';
  return params;
});

const { data, status, error, refresh } = await useAsyncData<Paginated<PropertyApi> | null>(
  'browse-properties',
  () => $fetch<Paginated<PropertyApi>>(`${apiBase}/properties`, { query: apiQuery.value }),
  { watch: [apiQuery], default: () => null },
);

const items = computed(() => (data.value?.items ?? []).map(decorateProperty));
const loading = computed(() => status.value === 'pending');
const hasFilters = computed(() => Object.keys(toQuery(filters.value, 'relevance', 1)).length > 0);

function applyFilters(next: FilterState) {
  router.push({ path: '/properties', query: toQuery(next, sort.value, 1) });
}

function resetFilters() {
  router.push({ path: '/properties' });
}

function setSort(value: string) {
  router.push({ path: '/properties', query: toQuery(filters.value, value, 1) });
}

function goToPage(p: number) {
  router.push({ path: '/properties', query: toQuery(filters.value, sort.value, p) });
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' });
}

const pages = computed(() => {
  const total = data.value?.totalPages ?? 1;
  const current = page.value;
  const out: (number | '…')[] = [];
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || Math.abs(i - current) <= 1) out.push(i);
    else if (out[out.length - 1] !== '…') out.push('…');
  }
  return out;
});
</script>

<template>
  <div>
    <section class="hero-surface border-b border-stone-200/70">
      <div class="container-page py-12 sm:py-16">
        <p class="eyebrow">Browse homes</p>
        <h1 class="mt-3 text-4xl sm:text-5xl">Homes you can trust</h1>
        <p class="mt-4 max-w-2xl text-stone-600">
          Every listing is checked by our team before it appears here. Refine by area, budget and what matters
          to you.
        </p>
      </div>
    </section>

    <div class="container-page grid gap-8 py-10 lg:grid-cols-[320px_1fr]">
      <aside class="lg:sticky lg:top-24 lg:self-start">
        <PropertyFilters :model-value="filters" @apply="applyFilters" @reset="resetFilters" />
      </aside>

      <section aria-live="polite">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
          <p class="text-sm text-stone-600">
            <span v-if="loading" class="inline-block h-4 w-40 skeleton rounded align-middle" />
            <span v-else-if="data">
              <strong class="text-stone-900">{{ data.total }}</strong>
              {{ data.total === 1 ? 'home' : 'homes' }} found
            </span>
          </p>
          <label class="flex items-center gap-2 text-sm text-stone-600">
            <span>Sort by</span>
            <select
              class="input !w-auto !py-2"
              :value="sort"
              @change="setSort(($event.target as HTMLSelectElement).value)"
            >
              <option v-for="s in SORTS" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
          </label>
        </div>

        <div v-if="error" class="alert-error" role="alert">
          {{ errorMessage(error, 'We could not load homes right now.') }}
          <button type="button" class="ml-2 font-semibold underline" @click="refresh()">Try again</button>
        </div>

        <div v-else-if="loading" class="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          <PropertyCard v-for="n in 6" :key="n" loading />
        </div>

        <div v-else-if="items.length === 0" class="card grid place-items-center px-6 py-16 text-center">
          <div class="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">
            <svg
              viewBox="0 0 24 24"
              class="h-7 w-7"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="m20 20-4.2-4.2" stroke-linecap="round" />
            </svg>
          </div>
          <h2 class="mt-5 text-2xl">No homes match these filters</h2>
          <p class="mt-2 max-w-md text-stone-600">
            Try a wider budget, another neighbourhood, or fewer amenities.
          </p>
          <button v-if="hasFilters" type="button" class="btn-secondary mt-6" @click="resetFilters">
            Clear filters
          </button>
        </div>

        <template v-else>
          <div class="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            <PropertyCard v-for="p in items" :key="p.id" :property="p" />
          </div>

          <nav
            v-if="(data?.totalPages ?? 1) > 1"
            class="mt-10 flex items-center justify-center gap-1.5"
            aria-label="Pagination"
          >
            <button
              type="button"
              class="btn-secondary !px-3 !py-2"
              :disabled="page <= 1"
              @click="goToPage(page - 1)"
            >
              ← Prev
            </button>
            <template v-for="(p, i) in pages" :key="`${p}-${i}`">
              <span v-if="p === '…'" class="px-2 text-stone-400">…</span>
              <button
                v-else
                type="button"
                class="grid h-10 min-w-10 place-items-center rounded-full px-3 text-sm font-medium transition"
                :class="p === page ? 'bg-brand-700 text-white' : 'text-stone-700 hover:bg-white'"
                :aria-current="p === page ? 'page' : undefined"
                @click="goToPage(p)"
              >
                {{ p }}
              </button>
            </template>
            <button
              type="button"
              class="btn-secondary !px-3 !py-2"
              :disabled="page >= (data?.totalPages ?? 1)"
              @click="goToPage(page + 1)"
            >
              Next →
            </button>
          </nav>
        </template>
      </section>
    </div>
  </div>
</template>
