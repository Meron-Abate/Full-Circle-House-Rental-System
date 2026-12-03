<script setup lang="ts">
import type { ApplicationRow, MatchResponse, PassportSummary } from '~/types/renter';
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'Your overview' });

const { ready } = useRequireSignIn();

const { data, loading, error, reload, start } = usePortalData(async (authed) => {
  const [passport, applications, saved, matches] = await Promise.all([
    authed<PassportSummary>('/renters/me/passport'),
    authed<Paginated<ApplicationRow>>('/renters/me/applications?pageSize=5'),
    authed<Paginated<unknown>>('/renters/me/saved?pageSize=1'),
    authed<MatchResponse>('/renters/me/matches?limit=3'),
  ]);
  return { passport, applications, savedCount: saved.total, matches };
});

watch(ready, (r) => r && start(), { immediate: true });

const OPEN = ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'];
const openCount = computed(
  () => data.value?.applications.items.filter((a) => OPEN.includes(a.status)).length ?? 0,
);

/** One clear next step, chosen from the real state of the account. */
const nextStep = computed(() => {
  const d = data.value;
  if (!d) return null;
  if (!d.passport.completeness.complete) {
    return {
      title: 'Finish your passport',
      body: `Still to add: ${d.passport.completeness.missing.join(', ')}.`,
      to: '/dashboard/passport',
      cta: 'Complete passport',
    };
  }
  if (d.passport.documents.some((doc) => doc.status === 'REJECTED')) {
    return {
      title: 'Replace a document',
      body: 'One of your documents needs replacing before it can be used.',
      to: '/dashboard/passport',
      cta: 'Open documents',
    };
  }
  if (d.applications.items.some((a) => a.status === 'INFO_REQUESTED')) {
    return {
      title: 'Reply to a request',
      body: 'The team has asked for more information about one of your applications.',
      to: '/dashboard/applications',
      cta: 'View applications',
    };
  }
  return {
    title: 'Look at your matches',
    body: 'Homes that fit what you told us, best match first.',
    to: '/dashboard/matches',
    cta: 'See matches',
  };
});
</script>

<template>
  <div v-if="!ready || loading" class="space-y-6" aria-busy="true">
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
    <header>
      <p class="eyebrow">Your home search</p>
      <h1 class="mt-2 text-4xl">Welcome back</h1>
    </header>

    <section
      v-if="nextStep"
      class="card flex flex-col gap-4 border-brand-200 bg-brand-50/60 p-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p class="font-semibold text-brand-900">{{ nextStep.title }}</p>
        <p class="mt-1 text-sm text-brand-900/80">{{ nextStep.body }}</p>
      </div>
      <NuxtLink :to="nextStep.to" class="btn-primary shrink-0">{{ nextStep.cta }}</NuxtLink>
    </section>

    <section class="grid gap-4 md:grid-cols-3" aria-label="Summary">
      <div class="card p-5">
        <p class="text-sm text-stone-500">Passport</p>
        <p class="mt-2 font-display text-3xl">{{ data.passport.completeness.percent }}%</p>
        <div class="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
          <div
            class="h-full rounded-full bg-brand-600 transition-all"
            :style="{ width: data.passport.completeness.percent + '%' }"
          />
        </div>
      </div>
      <div class="card p-5">
        <p class="text-sm text-stone-500">Open applications</p>
        <p class="mt-2 font-display text-3xl">{{ openCount }}</p>
        <NuxtLink
          to="/dashboard/applications"
          class="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline"
        >
          View all
        </NuxtLink>
      </div>
      <div class="card p-5">
        <p class="text-sm text-stone-500">Saved homes</p>
        <p class="mt-2 font-display text-3xl">{{ data.savedCount }}</p>
        <NuxtLink
          to="/dashboard/saved"
          class="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline"
        >
          Open saved
        </NuxtLink>
      </div>
    </section>

    <section class="space-y-4">
      <div class="flex items-end justify-between">
        <h2 class="text-2xl">Recent applications</h2>
        <NuxtLink to="/dashboard/applications" class="text-sm font-medium text-brand-700 hover:underline">
          All applications
        </NuxtLink>
      </div>
      <div v-if="data.applications.items.length === 0" class="card p-6 text-sm text-stone-600">
        You have not applied for a home yet. When you find one you like, you can apply from its page.
      </div>
      <ul v-else class="card divide-y divide-stone-100">
        <li v-for="a in data.applications.items" :key="a.id">
          <NuxtLink
            :to="`/dashboard/applications/${a.id}`"
            class="flex items-center justify-between gap-4 p-5 hover:bg-stone-50"
          >
            <div class="min-w-0">
              <p class="truncate font-medium text-stone-900">{{ a.property.title }}</p>
              <p class="text-xs text-stone-500">{{ a.property.reference }} · {{ formatDate(a.createdAt) }}</p>
            </div>
            <StatusBadge :status="a.status" />
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section v-if="data.matches.items.length" class="space-y-4">
      <div class="flex items-end justify-between">
        <h2 class="text-2xl">Matched for you</h2>
        <NuxtLink to="/dashboard/matches" class="text-sm font-medium text-brand-700 hover:underline">
          See all matches
        </NuxtLink>
      </div>
      <div class="grid gap-6 md:grid-cols-3">
        <MatchCard v-for="m in data.matches.items" :key="m.property.id" :item="m" />
      </div>
    </section>
  </div>
</template>
