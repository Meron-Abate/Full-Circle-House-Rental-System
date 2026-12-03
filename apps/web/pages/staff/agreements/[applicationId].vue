<script setup lang="ts">
definePageMeta({ layout: 'staff' });
useSeoMeta({ title: 'Agreement' });

const route = useRoute();
const applicationId = computed(() => String(route.params.applicationId));
const { ready } = useRequireSignIn();
</script>

<template>
  <div class="space-y-8">
    <NuxtLink to="/staff/agreements" class="text-sm text-stone-500 hover:text-stone-800"
      >← Accepted applications</NuxtLink
    >
    <header>
      <p class="eyebrow">Agreement</p>
      <h1 class="mt-2 text-4xl">Negotiate, prepare and record</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Keep the terms accurate and clear. Both parties approve the same version before anyone signs. Payments
        and handover are recorded here.
      </p>
    </header>

    <AgreementPanel v-if="ready" :application-id="applicationId" role="TEAM" />
  </div>
</template>
