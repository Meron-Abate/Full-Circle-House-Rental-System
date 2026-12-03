<script setup lang="ts">
import type { PropertyApi } from '~/types/property';
import { NEARBY_KIND_LABEL } from '~/types/property';

const route = useRoute();
const { apiBase, mediaUrl, errorMessage } = useApi();
const idOrRef = computed(() => String(route.params.idOrRef));

const { data, status, error, refresh } = await useAsyncData<PropertyApi | null>(
  `property-${idOrRef.value}`,
  () =>
    $fetch<PropertyApi>(`${apiBase}/properties/${idOrRef.value}`).catch((err) => {
      if ((err as { statusCode?: number }).statusCode === 404) return null;
      throw err;
    }),
  { watch: [idOrRef], default: () => null },
);

const home = computed(() => (data.value ? decorateProperty(data.value) : null));
const loading = computed(() => status.value === 'pending');
const notFound = computed(() => !loading.value && !error.value && data.value === null);

const images = computed(() => (home.value?.media ?? []).filter((m) => m.kind === 'IMAGE'));
const videos = computed(() => (home.value?.media ?? []).filter((m) => m.kind === 'VIDEO'));
const activeIndex = ref(0);
const activeImage = computed(() => images.value[activeIndex.value] ?? null);

watch(images, () => (activeIndex.value = 0));

useSeoMeta({
  title: () => (home.value ? `${home.value.title} · ${home.value.location?.neighborhood ?? ''}` : 'Home'),
  description: () =>
    home.value
      ? `${home.value.typeLabel} for rent in ${home.value.location?.neighborhood ?? ''}, ${home.value.location?.city ?? ''}. ${home.value.rentFormatted} per month.`
      : 'Rental home',
  ogImage: () => (activeImage.value ? mediaUrl(activeImage.value.url) : undefined),
});

const mapEmbed = computed(() => {
  const l = home.value?.location;
  if (!l || l.latitude == null || l.longitude == null) return null;
  const d = 0.004;
  const bbox = [l.longitude - d, l.latitude - d, l.longitude + d, l.latitude + d].join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${l.latitude},${l.longitude}`;
});

const utilities = computed(() => {
  const u = home.value?.utilities;
  if (!u) return [];
  return [
    { label: 'Water', on: u.water },
    { label: 'Electricity', on: u.electricity },
    { label: 'Internet', on: u.internet },
    { label: 'Parking', on: u.parking },
  ];
});

const verifiedOn = computed(() =>
  home.value?.lastVerifiedAt
    ? new Date(home.value.lastVerifiedAt).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null,
);

const availableFrom = computed(() =>
  home.value?.availableFrom
    ? new Date(home.value.availableFrom).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null,
);

const copied = ref(false);
async function share() {
  const url = window.location.href;
  if (navigator.share) {
    await navigator.share({ title: home.value?.title, url }).catch(() => undefined);
    return;
  }
  await navigator.clipboard?.writeText(url);
  copied.value = true;
  setTimeout(() => (copied.value = false), 2000);
}
</script>

<template>
  <div class="container-page py-8 sm:py-10">
    <!-- Loading -->
    <div v-if="loading" class="grid gap-8 lg:grid-cols-[1fr_380px]" aria-busy="true">
      <div class="space-y-6">
        <div class="skeleton aspect-[16/10] rounded-2xl" />
        <div class="skeleton h-8 w-2/3 rounded" />
        <div class="skeleton h-4 w-1/2 rounded" />
      </div>
      <div class="skeleton h-72 rounded-2xl" />
    </div>

    <!-- Error -->
    <div v-else-if="error" class="card mx-auto max-w-xl p-10 text-center" role="alert">
      <h1 class="text-3xl">We could not load this home</h1>
      <p class="mt-3 text-stone-600">
        {{ errorMessage(error, 'Please check your connection and try again.') }}
      </p>
      <button type="button" class="btn-primary mt-6" @click="refresh()">Try again</button>
    </div>

    <!-- Not found (also used for unapproved listings, so existence is not revealed) -->
    <div v-else-if="notFound" class="card mx-auto max-w-xl p-10 text-center">
      <p class="eyebrow">Not found</p>
      <h1 class="mt-3 text-3xl">This home is no longer available</h1>
      <p class="mt-3 text-stone-600">It may have been rented, or the link may be out of date.</p>
      <NuxtLink to="/properties" class="btn-primary mt-6">Browse other homes</NuxtLink>
    </div>

    <article v-else-if="home" class="space-y-10">
      <nav class="text-sm text-stone-500" aria-label="Breadcrumb">
        <ol class="flex flex-wrap items-center gap-2">
          <li><NuxtLink to="/properties" class="hover:text-stone-800">Homes</NuxtLink></li>
          <li aria-hidden="true">/</li>
          <li>{{ home.location?.city }}</li>
          <li aria-hidden="true">/</li>
          <li class="text-stone-800">{{ home.location?.neighborhood }}</li>
        </ol>
      </nav>

      <div class="grid gap-10 lg:grid-cols-[1fr_380px] lg:items-start">
        <div class="min-w-0 space-y-10">
          <!-- Gallery -->
          <section aria-label="Photos">
            <div class="relative overflow-hidden rounded-lg bg-sand-200">
              <div class="aspect-[16/10]">
                <img
                  v-if="activeImage"
                  :key="activeImage.id"
                  :src="mediaUrl(activeImage.url)"
                  :alt="`${home.title}, photo ${activeIndex + 1} of ${images.length}`"
                  class="h-full w-full object-cover"
                />
                <div v-else class="grid h-full place-items-center text-stone-400">No photos yet</div>
              </div>
              <div
                v-if="images.length > 1"
                class="absolute right-4 bottom-4 rounded-full bg-stone-900/70 px-3 py-1 text-xs font-medium text-white"
              >
                {{ activeIndex + 1 }} / {{ images.length }}
              </div>
            </div>
            <ul
              v-if="images.length > 1"
              class="mt-3 flex gap-2 overflow-x-auto pb-1"
              aria-label="Choose a photo"
            >
              <li v-for="(img, i) in images" :key="img.id">
                <button
                  type="button"
                  class="h-16 w-24 overflow-hidden rounded-md transition"
                  :class="i === activeIndex ? 'opacity-100' : 'opacity-60 hover:opacity-100'"
                  :aria-label="`Show photo ${i + 1}`"
                  :aria-pressed="i === activeIndex"
                  @click="activeIndex = i"
                >
                  <img :src="mediaUrl(img.url)" alt="" loading="lazy" class="h-full w-full object-cover" />
                </button>
              </li>
            </ul>
            <div v-if="videos.length" class="mt-6 space-y-3">
              <p class="eyebrow">Video walkthrough</p>
              <video
                v-for="v in videos"
                :key="v.id"
                :src="mediaUrl(v.url)"
                controls
                preload="metadata"
                class="w-full rounded-2xl bg-black"
              />
            </div>
          </section>

          <!-- Heading -->
          <header>
            <div class="flex flex-wrap items-center gap-2">
              <span class="chip">{{ home.typeLabel }}</span>
              <span v-if="verifiedOn" class="chip !bg-brand-50 !text-brand-800"
                >✓ Verified {{ verifiedOn }}</span
              >
              <span v-if="!home.isAvailable" class="chip !bg-stone-900 !text-white">Not available</span>
            </div>
            <h1 class="mt-4 text-4xl sm:text-5xl">{{ home.title }}</h1>
            <p class="mt-3 text-lg text-stone-600">
              {{ home.location?.neighborhood }}, {{ home.location?.city }}
              <span v-if="home.location?.landmark" class="block text-sm text-stone-500">{{
                home.location.landmark
              }}</span>
            </p>
            <p class="mt-2 text-xs text-stone-400">Reference {{ home.reference }}</p>
          </header>

          <!-- Key facts -->
          <section aria-label="Key facts" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="card p-4">
              <p class="text-xs text-stone-500">Bedrooms</p>
              <p class="mt-1 text-xl font-semibold">{{ home.bedrooms }}</p>
            </div>
            <div class="card p-4">
              <p class="text-xs text-stone-500">Bathrooms</p>
              <p class="mt-1 text-xl font-semibold">{{ home.bathrooms }}</p>
            </div>
            <div class="card p-4">
              <p class="text-xs text-stone-500">Size</p>
              <p class="mt-1 text-xl font-semibold">{{ home.sizeSqm ? `${home.sizeSqm} m²` : '—' }}</p>
            </div>
            <div class="card p-4">
              <p class="text-xs text-stone-500">Furnishing</p>
              <p class="mt-1 text-base font-semibold">{{ home.furnishingLabel }}</p>
            </div>
          </section>

          <section v-if="home.description" class="space-y-3">
            <h2 class="text-2xl">About this home</h2>
            <p class="leading-relaxed whitespace-pre-line text-stone-700">{{ home.description }}</p>
          </section>

          <section class="space-y-4">
            <h2 class="text-2xl">Utilities</h2>
            <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <li
                v-for="u in utilities"
                :key="u.label"
                class="flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm"
                :class="
                  u.on
                    ? 'border-brand-200 bg-brand-50 text-brand-900'
                    : 'border-stone-200 bg-white text-stone-400 line-through'
                "
              >
                <span aria-hidden="true">{{ u.on ? '✓' : '—' }}</span>
                {{ u.label }}
              </li>
            </ul>
          </section>

          <section v-if="home.amenities.length" class="space-y-4">
            <h2 class="text-2xl">Amenities</h2>
            <ul class="flex flex-wrap gap-2">
              <li
                v-for="a in home.amenities"
                :key="a.key"
                class="chip !bg-white !px-3.5 !py-1.5"
              >
                {{ a.name }}
              </li>
            </ul>
          </section>

          <section
            v-if="home.rentalRequirements || home.additionalChargesNote"
            class="grid gap-6 md:grid-cols-2"
          >
            <div v-if="home.rentalRequirements" class="card p-6">
              <h2 class="text-xl">Rental requirements</h2>
              <p class="mt-3 text-sm leading-relaxed whitespace-pre-line text-stone-700">
                {{ home.rentalRequirements }}
              </p>
            </div>
            <div v-if="home.additionalChargesNote" class="card p-6">
              <h2 class="text-xl">Additional charges</h2>
              <p class="mt-3 text-sm leading-relaxed whitespace-pre-line text-stone-700">
                {{ home.additionalChargesNote }}
              </p>
            </div>
          </section>

          <section
            v-if="home.neighbourhoodNotes || home.nearbyPlaces.length"
            class="card space-y-5 p-6"
            aria-labelledby="around-title"
          >
            <h2 id="around-title" class="text-2xl">Around the home</h2>
            <p v-if="home.neighbourhoodNotes" class="text-sm leading-relaxed whitespace-pre-line text-stone-700">
              {{ home.neighbourhoodNotes }}
            </p>
            <div v-if="home.nearbyPlaces.length">
              <h3 class="text-sm font-semibold text-ink-700">Nearby</h3>
              <ul class="mt-3 divide-y divide-stone-100 text-sm">
                <li
                  v-for="(n, i) in home.nearbyPlaces"
                  :key="i"
                  class="flex items-center justify-between gap-4 py-2.5"
                >
                  <span>
                    <span class="font-semibold text-stone-900">{{ n.name }}</span>
                    <span class="ml-2 text-xs text-stone-500">{{ NEARBY_KIND_LABEL[n.kind] }}</span>
                  </span>
                  <span v-if="n.distanceM != null" class="whitespace-nowrap text-stone-600">
                    {{ n.distanceM >= 1000 ? (n.distanceM / 1000).toFixed(1) + ' km' : n.distanceM + ' m' }}
                  </span>
                </li>
              </ul>
            </div>
          </section>

          <section v-if="home.location" class="space-y-4">
            <h2 class="text-2xl">Location</h2>
            <p class="text-stone-700">
              {{ home.location.neighborhood }}, {{ home.location.city }}
              <span v-if="home.location.landmark"> · {{ home.location.landmark }}</span>
            </p>
            <div v-if="mapEmbed" class="overflow-hidden rounded-2xl border border-stone-200">
              <iframe
                :src="mapEmbed"
                title="Map of the area around this home"
                class="h-72 w-full"
                loading="lazy"
                referrerpolicy="no-referrer"
              />
            </div>
            <p class="text-xs text-stone-500">
              The exact address is shared after a viewing is arranged. The map shows the general area only.
            </p>
          </section>
        </div>

        <!-- Sticky price panel -->
        <aside class="lg:sticky lg:top-24">
          <div class="card space-y-6 p-6">
            <div>
              <p class="text-sm text-stone-500">Monthly rent</p>
              <p class="mt-1 font-display text-4xl font-semibold text-stone-900">{{ home.rentFormatted }}</p>
            </div>
            <dl class="space-y-3 border-t border-stone-100 pt-5 text-sm">
              <div class="flex justify-between gap-4">
                <dt class="text-stone-500">Advance payment</dt>
                <dd class="font-medium">{{ home.advanceFormatted }}</dd>
              </div>
              <div class="flex justify-between gap-4">
                <dt class="text-stone-500">Available from</dt>
                <dd class="font-medium">
                  {{ availableFrom ?? (home.isAvailable ? 'Now' : 'Not available') }}
                </dd>
              </div>
            </dl>

            <RenterActions
              :property-id="home.id"
              :reference="home.reference"
              :title="home.title"
              :is-available="home.isAvailable"
            />

            <div class="flex gap-2">
              <button type="button" class="btn-secondary flex-1" @click="share">
                {{ copied ? 'Link copied' : 'Share' }}
              </button>
              <NuxtLink to="/properties" class="btn-secondary flex-1">Back to search</NuxtLink>
            </div>
          </div>
        </aside>
      </div>
    </article>
  </div>
</template>
