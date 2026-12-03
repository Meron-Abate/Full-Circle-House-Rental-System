<script setup lang="ts">
import type { SavedRow } from '~/types/renter';
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'Saved homes' });

const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<SavedRow>>('/renters/me/saved?pageSize=50'),
);
watch(ready, (r) => r && start(), { immediate: true });

const actionError = ref<string | null>(null);

async function unsave(id: string) {
  actionError.value = null;
  try {
    await authed(`/properties/${id}/save`, { method: 'DELETE' });
    await reload();
  } catch (err) {
    actionError.value = errorMessage(err, 'We could not remove that home.');
  }
}
</script>

<template>
  <div v-if="!ready || loading" class="grid gap-6 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
    <div v-for="n in 3" :key="n" class="skeleton h-80 rounded-2xl" />
  </div>

  <div v-else-if="error" class="alert-error" role="alert">
    {{ error }}
    <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
  </div>

  <div v-else-if="data" class="space-y-8">
    <header>
      <p class="eyebrow">Saved homes</p>
      <h1 class="mt-2 text-4xl">Your shortlist</h1>
    </header>

    <div v-if="actionError" class="alert-error" role="alert">{{ actionError }}</div>

    <div v-if="data.items.length === 0" class="card grid place-items-center px-6 py-16 text-center">
      <h2 class="text-2xl">No saved homes yet</h2>
      <p class="mt-2 max-w-md text-stone-600">Tap "Save" on any home you like and it will appear here.</p>
      <NuxtLink to="/properties" class="btn-primary mt-6">Browse homes</NuxtLink>
    </div>

    <div v-else class="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      <div v-for="row in data.items" :key="row.property.id" class="relative">
        <PropertyCard :property="decorateProperty(row.property)" />
        <button
          type="button"
          class="absolute right-3 bottom-3 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:text-red-700"
          @click="unsave(row.property.id)"
        >
          Remove
        </button>
      </div>
    </div>
  </div>
</template>
