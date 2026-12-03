<script setup lang="ts">
useSeoMeta({
  title: 'About',
  description: 'Who we are and why we run renting in Addis Ababa as one service, from search to moving in.',
});

const principles = [
  {
    title: 'Verified, not just listed',
    body: 'A home appears on the site only after our team has reviewed it. We would rather show fewer homes than show one that is not what it says.',
  },
  {
    title: 'Clear before signing',
    body: 'Rent, advance, utilities and extra charges are shown upfront. We explain the agreement in plain language before anyone signs.',
  },
  {
    title: 'One accountable team',
    body: 'When something goes wrong, you talk to one team that knows your case, not a chain of unconnected agents.',
  },
];
</script>

<template>
  <div>
    <PageHero eyebrow="About us" title="Renting should feel straightforward">
      We are a rental and relocation service for Addis Ababa. We connect people looking for homes with
      landlords, and we stay involved until you have moved in.
    </PageHero>

    <section class="container-page grid gap-6 py-16 md:grid-cols-3">
      <article v-for="p in principles" :key="p.title" class="card p-7">
        <span class="grid h-11 w-11 place-items-center rounded-2xl bg-terra-500/10 text-terra-600">
          <svg
            viewBox="0 0 24 24"
            class="h-5 w-5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6l-8-3Z" stroke-linejoin="round" />
          </svg>
        </span>
        <h2 class="mt-5 text-xl">{{ p.title }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-stone-600">{{ p.body }}</p>
      </article>
    </section>

    <section class="container-page pb-20">
      <div class="grid items-center gap-10 md:grid-cols-2">
        <div>
          <p class="eyebrow">Our approach</p>
          <h2 class="mt-3 text-3xl">Built around the whole move, not one listing</h2>
        </div>
        <p class="leading-relaxed text-stone-600">
          Finding a home is only the first step. Many people then face paperwork, negotiation, moving day and
          settling in, often alone. We are building one service that covers each of these steps, and we will
          add the parts as they are ready. The current site shows only what works today.
        </p>
      </div>
    </section>
  </div>
</template>
