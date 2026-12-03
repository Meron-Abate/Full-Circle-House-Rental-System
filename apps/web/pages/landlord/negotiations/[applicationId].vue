<script setup lang="ts">
definePageMeta({ layout: 'landlord' });
useSeoMeta({ title: 'Negotiation and agreement' });

const route = useRoute();
const applicationId = computed(() => String(route.params.applicationId));
const { ready } = useRequireSignIn();
</script>

<template>
  <div class="space-y-8">
    <NuxtLink to="/landlord/applications" class="text-sm text-stone-500 hover:text-stone-800"
      >← Applications</NuxtLink
    >
    <header>
      <p class="eyebrow">Negotiation and agreement</p>
      <h1 class="mt-2 text-4xl">Agree the terms</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Talk through the terms with the renter here, through our team. Once the team sets the terms, review
        them and approve. Then sign the agreement.
      </p>
    </header>

    <AgreementPanel v-if="ready" :application-id="applicationId" role="LANDLORD" />
  </div>
</template>
