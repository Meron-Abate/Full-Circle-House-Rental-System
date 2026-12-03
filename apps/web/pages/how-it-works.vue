<script setup lang="ts">
useSeoMeta({
  title: 'How it works',
  description: 'How renting through us works: search, compare, secure your agreement, and move in.',
});

const stages = [
  {
    title: 'Search and compare',
    body: 'Filter verified homes by area, budget, size and utilities. Each listing shows its photos, verified date and full monthly costs.',
  },
  {
    title: 'Request a viewing',
    body: 'Choose the homes you like and ask for a viewing. Our team confirms availability and arranges a time that suits you and the landlord.',
  },
  {
    title: 'Choose and negotiate',
    body: 'Once you decide, we help you and the landlord agree on the terms, so both sides understand the rent, the advance and the lease length.',
  },
  {
    title: 'Sign the agreement',
    body: 'We prepare the agreement and the paperwork. You review it, sign it, and keep a copy. Nothing is signed without both parties seeing it first.',
  },
  {
    title: 'Hand over the keys',
    body: 'We record the condition of the home before you move in, so that there is a clear reference point when the time comes to leave.',
  },
];
</script>

<template>
  <div>
    <PageHero eyebrow="How it works" title="From first search to the keys in your hand">
      We run the whole journey, not just the listing. Here is what to expect at each step.
    </PageHero>

    <section class="container-page py-16">
      <ol class="relative mx-auto max-w-3xl space-y-10 border-l-2 border-brand-200 pl-10">
        <li v-for="(s, i) in stages" :key="s.title" class="relative">
          <span
            class="absolute -left-[3.15rem] grid h-10 w-10 place-items-center rounded-full bg-brand-700 font-semibold text-white"
          >
            {{ i + 1 }}
          </span>
          <h2 class="text-2xl">{{ s.title }}</h2>
          <p class="mt-2 leading-relaxed text-stone-600">{{ s.body }}</p>
        </li>
      </ol>
    </section>

    <section class="container-page pb-20">
      <div
        class="card mx-auto flex max-w-3xl flex-col items-start gap-5 p-8 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h2 class="text-2xl">Ready to start?</h2>
          <p class="mt-1 text-stone-600">Browse verified homes now. No account is needed to look.</p>
        </div>
        <NuxtLink to="/properties" class="btn-primary shrink-0">Browse homes</NuxtLink>
      </div>
    </section>
  </div>
</template>
