<script setup lang="ts">
useSeoMeta({
  title: 'Moving and home set-up',
  description: 'Moving, furniture and home set-up services. Coming soon from Home Rental.',
});

const services = [
  { title: 'Moving day', body: 'Vehicles and crew matched to what you own, with pickup and delivery.' },
  {
    title: 'Inventory and estimate',
    body: 'Tell us what you are moving and we estimate the vehicle you need before you pay.',
  },
  {
    title: 'Home set-up',
    body: 'Cleaning, furniture, appliances, internet and minor repairs, arranged by us.',
  },
];
</script>

<template>
  <div>
    <PageHero eyebrow="Moving and set-up" title="Moving day, handled">
      Renting the home is one part of the move. Our moving and set-up services are being prepared, and they
      will be booked from your account.
    </PageHero>

    <section class="container-page grid gap-6 py-16 md:grid-cols-3">
      <article v-for="s in services" :key="s.title" class="card relative overflow-hidden p-7">
        <span class="chip absolute top-5 right-5 !bg-sand-200 !text-stone-600">Coming soon</span>
        <h2 class="mt-2 pr-24 text-xl">{{ s.title }}</h2>
        <p class="mt-3 text-sm leading-relaxed text-stone-600">{{ s.body }}</p>
      </article>
    </section>

    <section class="container-page pb-20">
      <div class="card flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-2xl">Moving soon?</h2>
          <p class="mt-1 text-stone-600">
            Find your home first. We will tell you when moving services are open to book.
          </p>
        </div>
        <NuxtLink to="/properties" class="btn-primary shrink-0">Browse homes</NuxtLink>
      </div>
    </section>
  </div>
</template>
