<script setup lang="ts">
import type { ApplicationRow } from '~/types/renter';
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'Your applications' });

const { ready } = useRequireSignIn();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<ApplicationRow>>('/renters/me/applications?pageSize=50'),
);
watch(ready, (r) => r && start(), { immediate: true });
</script>

<template>
  <div v-if="!ready || loading" class="space-y-4" aria-busy="true">
    <div class="skeleton h-10 w-1/3 rounded" />
    <div v-for="n in 3" :key="n" class="skeleton h-20 rounded-2xl" />
  </div>

  <div v-else-if="error" class="alert-error" role="alert">
    {{ error }}
    <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
  </div>

  <div v-else-if="data" class="space-y-8">
    <header>
      <p class="eyebrow">Applications</p>
      <h1 class="mt-2 text-4xl">Track your applications</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Every application shows where it is and what the team has asked for. Your passport is sent with each
        one, as it was when you applied.
      </p>
    </header>

    <div v-if="data.items.length === 0" class="card grid place-items-center px-6 py-16 text-center">
      <h2 class="text-2xl">No applications yet</h2>
      <p class="mt-2 max-w-md text-stone-600">When you find a home you want, use "Apply" on its page.</p>
      <NuxtLink to="/properties" class="btn-primary mt-6">Browse homes</NuxtLink>
    </div>

    <ul v-else class="card divide-y divide-stone-100">
      <li v-for="a in data.items" :key="a.id">
        <NuxtLink
          :to="`/dashboard/applications/${a.id}`"
          class="flex flex-col gap-3 p-5 hover:bg-stone-50 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0">
            <p class="truncate font-semibold text-stone-900">{{ a.property.title }}</p>
            <p class="text-xs text-stone-500">
              {{ a.property.reference }} · applied {{ formatDate(a.createdAt) }}
            </p>
          </div>
          <StatusBadge :status="a.status" />
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
