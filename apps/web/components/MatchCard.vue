<script setup lang="ts">
import type { MatchItem } from '~/types/renter';

const props = defineProps<{ item: MatchItem }>();
const { mediaUrl } = useApi();

const cover = computed(() => {
  const media = props.item.property.media ?? [];
  const pick = media.find((m) => m.isCover && m.kind === 'IMAGE') ?? media.find((m) => m.kind === 'IMAGE');
  return pick ? mediaUrl(pick.url) : null;
});
const rent = computed(() => formatEtb(props.item.property.monthlyRent));
const place = computed(() => {
  const l = props.item.property.location;
  return l ? `${l.neighborhood}, ${l.city}` : '';
});
</script>

<template>
  <NuxtLink
    :to="`/properties/${item.property.reference}`"
    class="card group flex flex-col overflow-hidden"
  >
    <div class="relative aspect-[4/3] bg-sand-200">
      <img
        v-if="cover"
        :src="cover"
        :alt="item.property.title"
        loading="lazy"
        class="h-full w-full object-cover"
      />
      <span
        class="absolute top-3 left-3 rounded-full bg-brand-700 px-3 py-1 text-xs font-semibold text-white"
      >
        {{ item.match.percent }}% match
      </span>
    </div>
    <div class="flex flex-1 flex-col p-5">
      <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">{{ place }}</p>
      <h3 class="mt-1 line-clamp-1 font-semibold text-stone-900">{{ item.property.title }}</h3>
      <ul class="mt-3 flex-1 space-y-1.5 text-sm text-stone-600">
        <li v-for="r in item.match.reasons.slice(0, 3)" :key="r" class="flex gap-2">
          <span class="text-brand-600" aria-hidden="true">✓</span>
          <span>{{ r }}</span>
        </li>
      </ul>
      <p class="mt-4 border-t border-stone-100 pt-4 font-display text-lg font-semibold text-stone-900">
        {{ rent }} <span class="text-sm font-normal text-stone-500">/ month</span>
      </p>
    </div>
  </NuxtLink>
</template>
