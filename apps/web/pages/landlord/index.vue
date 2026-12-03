<script setup lang="ts">
import type { Paginated, PropertyApi } from '~/types/property';

definePageMeta({ layout: 'landlord' });
useSeoMeta({ title: 'Landlord overview' });

const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();

const { data, loading, error, reload, start } = usePortalData(async (req) => {
  const [listings, viewings, applications, profile] = await Promise.all([
    req<Paginated<PropertyApi>>('/properties/mine?pageSize=100'),
    req<Paginated<{ id: string; status: string }>>('/landlords/me/viewings?pageSize=100'),
    req<Paginated<{ id: string; status: string }>>('/landlords/me/applications?pageSize=100'),
    req<{ displayName: string }>('/landlords/me'),
  ]);
  return { listings, viewings, applications, profile };
});
watch(ready, (r) => r && start(), { immediate: true });

const count = (items: { status: string }[] | undefined, status: string) =>
  (items ?? []).filter((i) => i.status === status).length;

const nameDraft = ref('');
watch(
  () => data.value?.profile.displayName,
  (n) => n && (nameDraft.value = n),
  { immediate: true },
);
const savingName = ref(false);
const nameMessage = ref<string | null>(null);

async function saveName() {
  nameMessage.value = null;
  if (nameDraft.value.trim().length < 2) {
    nameMessage.value = 'Enter at least 2 characters.';
    return;
  }
  savingName.value = true;
  try {
    await authed('/landlords/me', { method: 'PATCH', body: { displayName: nameDraft.value.trim() } });
    nameMessage.value = 'Saved.';
    await reload();
  } catch (err) {
    nameMessage.value = errorMessage(err, 'We could not save your name.');
  } finally {
    savingName.value = false;
  }
}
</script>

<template>
  <div v-if="!ready || loading" class="space-y-4" aria-busy="true">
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
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="eyebrow">Landlord portal</p>
        <h1 class="mt-2 text-4xl">Your homes</h1>
      </div>
      <NuxtLink to="/landlord/listings/new" class="btn-primary">Add a home</NuxtLink>
    </header>

    <section class="grid gap-4 md:grid-cols-4" aria-label="Summary">
      <div class="card p-5">
        <p class="text-sm text-stone-500">Live</p>
        <p class="mt-2 font-display text-3xl">{{ count(data.listings.items, 'APPROVED') }}</p>
      </div>
      <div class="card p-5">
        <p class="text-sm text-stone-500">In review</p>
        <p class="mt-2 font-display text-3xl">
          {{ count(data.listings.items, 'SUBMITTED') + count(data.listings.items, 'IN_VERIFICATION') }}
        </p>
      </div>
      <NuxtLink to="/landlord/viewings" class="card p-5 hover:bg-ink-50">
        <p class="text-sm text-stone-500">Viewing times to answer</p>
        <p class="mt-2 font-display text-3xl">{{ count(data.viewings.items, 'PROPOSED') }}</p>
      </NuxtLink>
      <NuxtLink to="/landlord/applications" class="card p-5 hover:bg-ink-50">
        <p class="text-sm text-stone-500">Applications</p>
        <p class="mt-2 font-display text-3xl">{{ data.applications.total }}</p>
      </NuxtLink>
    </section>

    <section
      v-if="count(data.listings.items, 'CHANGES_REQUESTED')"
      class="card border-terra-500/40 bg-terra-500/5 p-6"
    >
      <p class="font-semibold text-stone-900">
        {{ count(data.listings.items, 'CHANGES_REQUESTED') }} listing(s) need changes before they can go live.
      </p>
      <NuxtLink
        to="/landlord/listings"
        class="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline"
        >Open my listings →</NuxtLink
      >
    </section>

    <section class="card max-w-xl space-y-4 p-6">
      <h2 class="text-xl">Your name on listings</h2>
      <p class="text-sm text-stone-600">Shown to renters as the landlord for your homes.</p>
      <div class="flex gap-3">
        <input v-model="nameDraft" class="input" aria-label="Display name" />
        <button type="button" class="btn-secondary shrink-0" :disabled="savingName" @click="saveName">
          Save
        </button>
      </div>
      <p v-if="nameMessage" class="text-sm text-stone-600" role="status">{{ nameMessage }}</p>
    </section>
  </div>
</template>
