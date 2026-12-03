<script setup lang="ts">
import type { PropertyListing } from '~/types/property';

const props = defineProps<{ property?: PropertyListing; loading?: boolean }>();

const { mediaUrl } = useApi();

const cover = computed(() => {
  const media = props.property?.media ?? [];
  const pick = media.find((m) => m.isCover && m.kind === 'IMAGE') ?? media.find((m) => m.kind === 'IMAGE');
  return pick ? mediaUrl(pick.url) : null;
});

const place = computed(() => {
  const l = props.property?.location;
  return l ? `${l.neighborhood}, ${l.city}` : '';
});
</script>

<template>
  <!-- Loading placeholder with the same shape as the real card -->
  <div v-if="loading || !property" class="card overflow-hidden" aria-hidden="true">
    <div class="skeleton aspect-[4/3] w-full" />
    <div class="space-y-3 p-5">
      <div class="skeleton h-4 w-2/3 rounded" />
      <div class="skeleton h-3 w-1/2 rounded" />
      <div class="skeleton mt-4 h-5 w-1/3 rounded" />
    </div>
  </div>

  <NuxtLink
    v-else
    :to="`/properties/${property.reference}`"
    class="group card block overflow-hidden"
  >
    <div class="relative aspect-[4/3] overflow-hidden bg-sand-200">
      <img
        v-if="cover"
        :src="cover"
        :alt="property.title"
        loading="lazy"
        class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
      />
      <div v-else class="grid h-full place-items-center text-stone-400">
        <svg
          viewBox="0 0 24 24"
          class="h-10 w-10"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <path d="M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10" stroke-linejoin="round" />
        </svg>
      </div>
      <span
        v-if="property.isAvailable === false"
        class="absolute top-3 left-3 rounded-full bg-stone-900/80 px-2.5 py-1 text-xs font-medium text-white"
      >
        Not available
      </span>
      <span
        class="absolute top-3 right-3 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-stone-700"
      >
        {{ property.typeLabel }}
      </span>
    </div>

    <div class="p-5">
      <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">{{ place }}</p>
      <h3 class="mt-1 line-clamp-1 text-lg font-semibold text-stone-900">{{ property.title }}</h3>

      <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone-600">
        <li>{{ property.bedrooms }} bed</li>
        <li>{{ property.bathrooms }} bath</li>
        <li v-if="property.sizeSqm">{{ property.sizeSqm }} m²</li>
        <li>{{ property.furnishingLabel }}</li>
      </ul>

      <div class="mt-4 flex items-end justify-between border-t border-stone-100 pt-4">
        <p>
          <span class="font-display whitespace-nowrap text-xl font-semibold text-ink-900">{{ property.rentFormatted }}</span>
          <span class="text-sm whitespace-nowrap text-stone-500"> / month</span>
        </p>
        <span class="text-sm font-medium text-brand-700 opacity-0 transition group-hover:opacity-100"
          >View →</span
        >
      </div>
    </div>
  </NuxtLink>
</template>
