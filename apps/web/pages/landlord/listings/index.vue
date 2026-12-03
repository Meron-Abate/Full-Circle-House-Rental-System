<script setup lang="ts">
import type { Paginated, PropertyApi } from '~/types/property';
import { PROPERTY_TYPE_LABEL, formatEtb } from '~/composables/useFormat';

definePageMeta({ layout: 'landlord' });
useSeoMeta({ title: 'My listings' });

const { ready } = useRequireSignIn();
const filter = ref('');

const LABEL: Record<string, { label: string; tone: 'open' | 'action' | 'good' | 'closed' }> = {
  DRAFT: { label: 'Draft', tone: 'open' },
  SUBMITTED: { label: 'Waiting for review', tone: 'open' },
  IN_VERIFICATION: { label: 'Being checked', tone: 'open' },
  CHANGES_REQUESTED: { label: 'Changes needed', tone: 'action' },
  APPROVED: { label: 'Live', tone: 'good' },
  REJECTED: { label: 'Not accepted', tone: 'closed' },
  SUSPENDED: { label: 'Paused', tone: 'closed' },
};

const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<PropertyApi>>(
    `/properties/mine?pageSize=100${filter.value ? `&status=${filter.value}` : ''}`,
  ),
);
watch(ready, (r) => r && start(), { immediate: true });
watch(filter, () => reload());
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="eyebrow">Listings</p>
        <h1 class="mt-2 text-4xl">My listings</h1>
      </div>
      <NuxtLink to="/landlord/listings/new" class="btn-primary">Add a home</NuxtLink>
    </header>

    <div class="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
      <button
        v-for="f in [
          { v: '', l: 'All' },
          { v: 'CHANGES_REQUESTED', l: 'Changes needed' },
          { v: 'SUBMITTED', l: 'Waiting' },
          { v: 'APPROVED', l: 'Live' },
          { v: 'DRAFT', l: 'Drafts' },
        ]"
        :key="f.v"
        type="button"
        class="chip cursor-pointer"
        :class="filter === f.v ? '!bg-brand-700 !text-white' : 'hover:bg-stone-200'"
        :aria-pressed="filter === f.v"
        @click="filter = f.v"
      >
        {{ f.l }}
      </button>
    </div>

    <div v-if="!ready || loading" class="space-y-3" aria-busy="true">
      <div v-for="n in 3" :key="n" class="skeleton h-24 rounded-2xl" />
    </div>
    <div v-else-if="error" class="alert-error" role="alert">
      {{ error }}
      <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
    </div>
    <div
      v-else-if="data && data.items.length === 0"
      class="card grid place-items-center px-6 py-16 text-center"
    >
      <h2 class="text-2xl">No homes here yet</h2>
      <p class="mt-2 max-w-md text-stone-600">
        Add your first home. You can save a draft and come back to it.
      </p>
      <NuxtLink to="/landlord/listings/new" class="btn-primary mt-6">Add a home</NuxtLink>
    </div>
    <ul v-else-if="data" class="card divide-y divide-stone-100">
      <li v-for="p in data.items" :key="p.id">
        <NuxtLink
          :to="`/landlord/listings/${p.id}`"
          class="flex flex-col gap-3 p-5 hover:bg-stone-50 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0">
            <p class="truncate font-semibold text-stone-900">{{ p.title }}</p>
            <p class="text-xs text-stone-500">
              {{ p.reference }} · {{ PROPERTY_TYPE_LABEL[p.type] ?? p.type }} ·
              {{ p.location?.neighborhood }} · {{ formatEtb(p.monthlyRent) }}/month
            </p>
          </div>
          <span
            class="inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold"
            :class="{
              'bg-brand-100 text-brand-800': LABEL[p.status]?.tone === 'good',
              'bg-terra-500/15 text-terra-600': LABEL[p.status]?.tone === 'action',
              'bg-stone-200 text-stone-700': LABEL[p.status]?.tone === 'closed',
              'bg-sky-100 text-sky-800': !LABEL[p.status] || LABEL[p.status]?.tone === 'open',
            }"
          >
            {{ LABEL[p.status]?.label ?? p.status }}
          </span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
