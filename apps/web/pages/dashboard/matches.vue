<script setup lang="ts">
import type { MatchResponse } from '~/types/renter';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'Matched homes' });

const { ready } = useRequireSignIn();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<MatchResponse>('/renters/me/matches?limit=24'),
);
watch(ready, (r) => r && start(), { immediate: true });
</script>

<template>
  <div v-if="!ready || loading" class="grid gap-6 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
    <div v-for="n in 6" :key="n" class="skeleton h-80 rounded-2xl" />
  </div>

  <div v-else-if="error" class="alert-error" role="alert">
    {{ error }}
    <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
  </div>

  <div v-else-if="data" class="space-y-8">
    <header>
      <p class="eyebrow">Matched for you</p>
      <h1 class="mt-2 text-4xl">Homes that fit your search</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Each home meets your must-haves. The percentage shows how many of your other preferences it also
        meets.
      </p>
    </header>

    <div
      v-if="!data.hasPreferences"
      class="card flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <h2 class="text-2xl">Tell us what you are looking for</h2>
        <p class="mt-1 text-stone-600">
          Add a budget, an area or your must-haves, and we will show the homes that fit.
        </p>
      </div>
      <NuxtLink to="/dashboard/passport" class="btn-primary shrink-0">Set preferences</NuxtLink>
    </div>

    <div v-else-if="data.items.length === 0" class="card grid place-items-center px-6 py-16 text-center">
      <h2 class="text-2xl">Nothing matches yet</h2>
      <p class="mt-2 max-w-md text-stone-600">
        New homes are added as they are verified. Try widening your budget or areas to see more.
      </p>
      <NuxtLink to="/dashboard/passport" class="btn-secondary mt-6">Adjust preferences</NuxtLink>
    </div>

    <div v-else class="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      <MatchCard v-for="m in data.items" :key="m.property.id" :item="m" />
    </div>
  </div>
</template>
