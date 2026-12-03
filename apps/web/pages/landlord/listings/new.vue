<script setup lang="ts">
definePageMeta({ layout: 'landlord' });
useSeoMeta({ title: 'Add a home' });

const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();
const busy = ref(false);
const error = ref<string | null>(null);

async function create(payload: Record<string, unknown>) {
  error.value = null;
  busy.value = true;
  try {
    const created = await authed<{ id: string }>('/properties', { method: 'POST', body: payload });
    await navigateTo(`/landlord/listings/${created.id}`);
  } catch (err) {
    error.value = errorMessage(err, 'We could not save this home. Check the details and try again.');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="space-y-8">
    <header>
      <NuxtLink to="/landlord/listings" class="text-sm text-stone-500 hover:text-stone-800"
        >← My listings</NuxtLink
      >
      <p class="eyebrow mt-4">New listing</p>
      <h1 class="mt-2 text-4xl">Tell renters about your home</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Saved as a draft first. Add photos, then send it to our team for checking. It goes live once it is
        approved.
      </p>
    </header>

    <div v-if="error" class="alert-error" role="alert">{{ error }}</div>

    <div v-if="ready">
      <ListingForm :busy="busy" submit-label="Save and add photos" @submit="create" />
    </div>
  </div>
</template>
