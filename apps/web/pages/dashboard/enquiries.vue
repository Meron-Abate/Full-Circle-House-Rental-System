<script setup lang="ts">
import type { InquiryRow } from '~/types/renter';
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'Your enquiries' });

const { ready } = useRequireSignIn();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<InquiryRow>>('/renters/me/inquiries?pageSize=50'),
);
watch(ready, (r) => r && start(), { immediate: true });

const LABEL: Record<string, string> = {
  NEW: 'Sent',
  CONTACTED: 'Team has contacted you',
  CLOSED: 'Closed',
};
</script>

<template>
  <div v-if="!ready || loading" class="space-y-4" aria-busy="true">
    <div class="skeleton h-10 w-1/3 rounded" />
    <div v-for="n in 3" :key="n" class="skeleton h-24 rounded-2xl" />
  </div>

  <div v-else-if="error" class="alert-error" role="alert">
    {{ error }}
    <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
  </div>

  <div v-else-if="data" class="space-y-8">
    <header>
      <p class="eyebrow">Enquiries</p>
      <h1 class="mt-2 text-4xl">Questions you have sent</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Our team handles every enquiry. We will get back to you here and by the contact you gave us.
      </p>
    </header>

    <div v-if="data.items.length === 0" class="card grid place-items-center px-6 py-16 text-center">
      <h2 class="text-2xl">No enquiries yet</h2>
      <p class="mt-2 max-w-md text-stone-600">Ask about any home from its page and it will show up here.</p>
      <NuxtLink to="/properties" class="btn-primary mt-6">Browse homes</NuxtLink>
    </div>

    <ul v-else class="card divide-y divide-stone-100">
      <li v-for="i in data.items" :key="i.id" class="space-y-2 p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <NuxtLink
            :to="`/properties/${i.property.reference}`"
            class="font-semibold text-stone-900 hover:text-brand-700"
          >
            {{ i.property.title }}
          </NuxtLink>
          <span class="chip">{{ LABEL[i.status] ?? i.status }}</span>
        </div>
        <p class="text-xs text-stone-500">{{ i.property.reference }} · {{ formatDate(i.createdAt) }}</p>
        <p class="rounded-xl bg-sand-100 p-3 text-sm text-stone-700">{{ i.message }}</p>
      </li>
    </ul>
  </div>
</template>
