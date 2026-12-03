<script setup lang="ts">
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'staff' });
useSeoMeta({ title: 'Agreements' });

interface AcceptedApplication {
  id: string;
  status: string;
  property: { reference: string; title: string };
  renter: { fullName: string; email: string };
}

const { ready } = useRequireSignIn();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<AcceptedApplication>>('/admin/applications?status=ACCEPTED&pageSize=50'),
);
watch(ready, (r) => r && start(), { immediate: true });
</script>

<template>
  <div class="space-y-8">
    <header>
      <p class="eyebrow">Agreements</p>
      <h1 class="mt-2 text-4xl">Accepted applications</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Open an application to negotiate the terms, prepare the agreement, and record payments and the
        handover.
      </p>
    </header>

    <div v-if="!ready || loading" class="space-y-3" aria-busy="true">
      <div v-for="n in 3" :key="n" class="skeleton h-20 rounded-2xl" />
    </div>
    <div v-else-if="error" class="alert-error" role="alert">
      {{ error }}
      <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
    </div>
    <div
      v-else-if="data && data.items.length === 0"
      class="card grid place-items-center px-6 py-16 text-center"
    >
      <h2 class="text-2xl">Nothing to prepare</h2>
      <p class="mt-2 text-stone-600">Accepted applications will appear here.</p>
    </div>
    <ul v-else-if="data" class="card divide-y divide-stone-100">
      <li v-for="a in data.items" :key="a.id">
        <NuxtLink
          :to="`/staff/agreements/${a.id}`"
          class="flex flex-col gap-2 p-5 hover:bg-stone-50 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p class="font-semibold text-stone-900">{{ a.property.title }}</p>
            <p class="text-xs text-stone-500">{{ a.property.reference }} · renter {{ a.renter.fullName }}</p>
          </div>
          <span class="text-sm font-medium text-brand-700">Open →</span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
