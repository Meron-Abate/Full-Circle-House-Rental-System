<script setup lang="ts">
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'landlord' });
useSeoMeta({ title: 'Applications' });

interface LandlordApplication {
  id: string;
  status: string;
  submittedAt: string;
  message: string | null;
  property: { reference: string; title: string };
  renter: {
    firstName: string;
    householdSize: number | null;
    identityVerified: boolean;
    expectedMoveInDate: string | null;
  };
}

const { ready } = useRequireSignIn();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<LandlordApplication>>('/landlords/me/applications?pageSize=50'),
);
watch(ready, (r) => r && start(), { immediate: true });

const LABEL: Record<string, string> = {
  UNDER_REVIEW: 'Being reviewed by our team',
  INFO_REQUESTED: 'More information requested',
  ACCEPTED: 'Accepted by our team',
  REJECTED: 'Not taken forward',
};
</script>

<template>
  <div class="space-y-8">
    <header>
      <p class="eyebrow">Applications</p>
      <h1 class="mt-2 text-4xl">Applications for your homes</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Our team reviews every application first, then shares it with you here. You see a summary of each
        renter. Contact details and documents stay with the team.
      </p>
    </header>

    <div v-if="!ready || loading" class="space-y-3" aria-busy="true">
      <div v-for="n in 3" :key="n" class="skeleton h-28 rounded-2xl" />
    </div>
    <div v-else-if="error" class="alert-error" role="alert">
      {{ error }}
      <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
    </div>
    <div
      v-else-if="data && data.items.length === 0"
      class="card grid place-items-center px-6 py-16 text-center"
    >
      <h2 class="text-2xl">No applications shared yet</h2>
      <p class="mt-2 max-w-md text-stone-600">Applications appear here once our team has reviewed them.</p>
    </div>

    <ul v-else-if="data" class="space-y-4">
      <li v-for="a in data.items" :key="a.id" class="card p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="font-semibold text-stone-900">{{ a.property.title }}</p>
            <p class="text-xs text-stone-500">{{ a.property.reference }}</p>
          </div>
          <span class="chip">{{ LABEL[a.status] ?? a.status }}</span>
        </div>

        <dl class="mt-5 grid gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt class="text-stone-500">Renter</dt>
            <dd class="font-semibold">{{ a.renter.firstName }}</dd>
          </div>
          <div>
            <dt class="text-stone-500">Household</dt>
            <dd class="font-semibold">{{ a.renter.householdSize ?? 'Not given' }}</dd>
          </div>
          <div>
            <dt class="text-stone-500">Identity checked</dt>
            <dd class="font-semibold">{{ a.renter.identityVerified ? 'Yes' : 'Not yet' }}</dd>
          </div>
          <div>
            <dt class="text-stone-500">Move-in</dt>
            <dd class="font-semibold">{{ a.renter.expectedMoveInDate ?? 'Not given' }}</dd>
          </div>
        </dl>

        <div class="mt-4 flex justify-end">
          <NuxtLink :to="`/landlord/negotiations/${a.id}`" class="btn-secondary !px-4 !py-2 text-xs"
            >Negotiate and agreement →</NuxtLink
          >
        </div>

        <p v-if="a.message" class="mt-4 rounded-xl bg-sand-100 p-4 text-sm text-stone-700">
          "{{ a.message }}"
        </p>
      </li>
    </ul>
  </div>
</template>
