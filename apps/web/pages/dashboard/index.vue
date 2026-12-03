<script setup lang="ts">
import type { ApplicationRow, MatchResponse } from '~/types/renter';
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'Your overview' });

const { ready } = useRequireSignIn();

const { data, loading, error, reload, start } = usePortalData(async (authed) => {
  const [applications, saved, matches] = await Promise.all([
    authed<Paginated<ApplicationRow>>('/renters/me/applications?pageSize=5'),
    authed<Paginated<unknown>>('/renters/me/saved?pageSize=1'),
    authed<MatchResponse>('/renters/me/matches?limit=3'),
  ]);
  return { applications, savedCount: saved.total, matches };
});

watch(ready, (r) => r && start(), { immediate: true });

const OPEN = ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'];
const openCount = computed(
  () => data.value?.applications.items.filter((a) => OPEN.includes(a.status)).length ?? 0,
);
</script>

<template>
  <div v-if="!ready || loading" class="space-y-6" aria-busy="true">
    <div class="skeleton h-10 w-1/3 rounded" />
    <div class="grid gap-4 md:grid-cols-3">
      <div v-for="n in 3" :key="n" class="skeleton h-28 rounded-2xl" />
    </div>
  </div>

  <div v-else-if="error" class="alert-error" role="alert">
    {{ error }}
    <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
  </div>

  <div v-else-if="data" class="space-y-8">
    <header>
      <p class="eyebrow">Your home search</p>
      <h1 class="mt-2 text-4xl">Welcome back</h1>
    </header>

    <section class="grid gap-4 md:grid-cols-2" aria-label="Summary">
      <div class="card p-5">
        <p class="text-sm text-stone-500">Open applications</p>
        <p class="mt-2 font-display text-3xl">{{ openCount }}</p>
        <NuxtLink
          to="/dashboard/applications"
          class="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline"
        >
          View all
        </NuxtLink>
      </div>
      <div class="card p-5">
        <p class="text-sm text-stone-500">Saved homes</p>
        <p class="mt-2 font-display text-3xl">{{ data.savedCount }}</p>
        <NuxtLink
          to="/dashboard/saved"
          class="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline"
        >
          Open saved
        </NuxtLink>
      </div>
    </section>

    <section class="space-y-4">
      <div class="flex items-end justify-between">
        <h2 class="text-2xl">Recent applications</h2>
        <NuxtLink to="/dashboard/applications" class="text-sm font-medium text-brand-700 hover:underline">
          All applications
        </NuxtLink>
      </div>
      <div v-if="data.applications.items.length === 0" class="card p-6 text-sm text-stone-600">
        You have not applied for a home yet. When you find one you like, you can apply from its page.
      </div>
      <ul v-else class="card divide-y divide-stone-100">
        <li v-for="a in data.applications.items" :key="a.id">
          <NuxtLink
            :to="`/dashboard/applications/${a.id}`"
            class="flex items-center justify-between gap-4 p-5 hover:bg-stone-50"
          >
            <div class="min-w-0">
              <p class="truncate font-medium text-stone-900">{{ a.property.title }}</p>
              <p class="text-xs text-stone-500">{{ a.property.reference }} · {{ formatDate(a.createdAt) }}</p>
            </div>
            <StatusBadge :status="a.status" />
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section v-if="data.matches.items.length" class="space-y-4">
      <div class="flex items-end justify-between">
        <h2 class="text-2xl">Matched for you</h2>
        <NuxtLink to="/dashboard/matches" class="text-sm font-medium text-brand-700 hover:underline">
          See all matches
        </NuxtLink>
      </div>
      <div class="grid gap-6 md:grid-cols-3">
        <MatchCard v-for="m in data.matches.items" :key="m.property.id" :item="m" />
      </div>
    </section>
  </div>
</template>
