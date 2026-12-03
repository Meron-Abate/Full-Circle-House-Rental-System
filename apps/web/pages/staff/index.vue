<script setup lang="ts">
definePageMeta({ layout: 'staff' });
useSeoMeta({ title: 'Team' });

const { ready } = useRequireSignIn();
const { isAdmin } = useAuth();
</script>

<template>
  <div class="space-y-8">
    <header>
      <p class="eyebrow">Team</p>
      <h1 class="mt-2 text-4xl">Today's work</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Choose a queue. You will only see the actions your role allows.
      </p>
    </header>

    <div v-if="ready" class="grid gap-6 md:grid-cols-2">
      <NuxtLink
        to="/staff/review"
        class="card group p-7"
      >
        <h2 class="text-2xl">Listing review</h2>
        <p class="mt-2 text-stone-600">
          Check new and changed homes, then approve, ask for changes, or reject.
        </p>
        <span class="mt-5 inline-block text-sm font-semibold text-brand-700 group-hover:underline"
          >Open the review queue →</span
        >
      </NuxtLink>
      <NuxtLink
        to="/staff/viewings"
        class="card group p-7"
      >
        <h2 class="text-2xl">Viewings</h2>
        <p class="mt-2 text-stone-600">Propose times, follow landlord answers, and record what happened.</p>
        <span class="mt-5 inline-block text-sm font-semibold text-brand-700 group-hover:underline"
          >Open viewings →</span
        >
      </NuxtLink>
      <p v-if="!isAdmin" class="text-sm text-stone-500 md:col-span-2">
        You are signed in without a team role. These screens will show "no permission" until a role is
        assigned.
      </p>
    </div>
  </div>
</template>
