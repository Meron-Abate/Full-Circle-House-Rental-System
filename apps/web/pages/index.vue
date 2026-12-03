<script setup lang="ts">
import type { Paginated, PropertyApi } from '~/types/property';

useSeoMeta({
  title: 'Find your home in Addis Ababa',
  description:
    'Find your home. Secure your agreement. Move in. We handle the rest. Verified rental homes in Addis Ababa, with one team from search to moving day.',
});

const { apiBase } = useApi();

const search = reactive({ city: '', maxRent: '' });
const router = useRouter();

function runSearch() {
  const query: Record<string, string> = {};
  if (search.city.trim()) query.city = search.city.trim();
  if (/^\d{1,9}(\.\d{1,2})?$/.test(search.maxRent)) query.maxRent = search.maxRent;
  router.push({ path: '/properties', query });
}

const { data: featured, status } = await useAsyncData<Paginated<PropertyApi> | null>(
  'home-featured',
  () => $fetch<Paginated<PropertyApi>>(`${apiBase}/properties`, { query: { sort: 'newest', pageSize: 3 } }),
  { default: () => null },
);

const featuredItems = computed(() => (featured.value?.items ?? []).map(decorateProperty));

const steps = [
  {
    n: '01',
    title: 'Find your home',
    body: 'Search by area, budget and what matters to you. Every listing has real photos, a verified date and clear costs.',
  },
  {
    n: '02',
    title: 'Compare and choose',
    body: 'Look at utilities, amenities and the neighbourhood side by side. Nothing is hidden behind a phone call.',
  },
  {
    n: '03',
    title: 'Secure your rental',
    body: 'We coordinate the paperwork and the agreement between you and the landlord, so both sides know what was agreed.',
  },
  {
    n: '04',
    title: 'Move in with our help',
    body: 'Moving and home set-up services are being added. We will tell you when they are ready for your move.',
  },
];
</script>

<template>
  <div>
    <!-- Hero -->
    <section class="hero-surface">
      <div class="container-page py-16 sm:py-24">
        <div class="max-w-3xl">
          <p class="eyebrow">Rentals in Addis Ababa</p>
          <h1 class="mt-5 text-5xl leading-[1.05] sm:text-6xl">
            Find your home.
            <span class="text-brand-700">We handle the rest.</span>
          </h1>
          <p class="mt-6 max-w-xl text-lg leading-relaxed text-stone-600">
            Verified homes, clear costs and one team from first search to signed agreement.
          </p>

          <form class="mt-10 grid gap-3 sm:grid-cols-[1fr_1fr_auto]" role="search" @submit.prevent="runSearch">
            <label class="sr-only" for="hero-city">City or neighbourhood</label>
            <input id="hero-city" v-model="search.city" class="input" placeholder="City or area" />
            <label class="sr-only" for="hero-budget">Maximum monthly rent in ETB</label>
            <input
              id="hero-budget"
              v-model="search.maxRent"
              inputmode="numeric"
              class="input"
              placeholder="Max rent (ETB / month)"
            />
            <button type="submit" class="btn-primary !py-3">Search homes</button>
          </form>

          <p class="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-stone-600">
            <span>Checked by our team before publishing</span>
            <span>Costs shown upfront</span>
          </p>
        </div>
      </div>
    </section>

    <!-- Four steps -->
    <section class="container-page py-20" aria-labelledby="steps-title">
      <div class="max-w-2xl">
        <p class="eyebrow">How it works</p>
        <h2 id="steps-title" class="mt-3 text-4xl">From first search to moving day</h2>
      </div>
      <ol class="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <li v-for="s in steps" :key="s.n" class="card p-7">
          <span class="font-display text-3xl text-brand-700">{{ s.n }}</span>
          <h3 class="mt-6 text-xl">{{ s.title }}</h3>
          <p class="mt-3 text-sm leading-relaxed text-stone-600">{{ s.body }}</p>
        </li>
      </ol>
    </section>

    <!-- Featured -->
    <section class="bg-sand-100 py-20" aria-labelledby="featured-title">
      <div class="container-page">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="eyebrow">Newly listed</p>
            <h2 id="featured-title" class="mt-3 text-4xl">Fresh on the market</h2>
          </div>
          <NuxtLink to="/properties" class="btn-secondary">See all homes</NuxtLink>
        </div>

        <div v-if="status === 'pending'" class="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          <PropertyCard v-for="n in 3" :key="n" loading />
        </div>
        <div v-else-if="featuredItems.length" class="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          <PropertyCard v-for="p in featuredItems" :key="p.id" :property="p" />
        </div>
        <div v-else class="card mt-10 grid place-items-center px-6 py-14 text-center">
          <h3 class="text-2xl">New homes are being verified</h3>
          <p class="mt-2 max-w-md text-stone-600">
            Check back soon, or tell us what you are looking for and we will search for you.
          </p>
          <NuxtLink to="/contact" class="btn-primary mt-6">Tell us what you need</NuxtLink>
        </div>
      </div>
    </section>

    <!-- Trust -->
    <section class="container-page py-20">
      <div class="grid gap-10 lg:grid-cols-3">
        <div>
          <p class="eyebrow">Trust</p>
          <h2 class="mt-3 text-3xl">Clear rules, no surprises</h2>
        </div>
        <ul class="space-y-5 text-stone-700 lg:col-span-2">
          <li class="flex gap-4">
            <span class="mt-0.5 font-display text-lg text-brand-700">1</span>
            <span
              ><strong class="text-stone-900">Every listing is reviewed.</strong> Our team checks details,
              photos and price before a home is published. Changes to a live listing hide it until it is
              checked again.</span
            >
          </li>
          <li class="flex gap-4">
            <span class="mt-0.5 font-display text-lg text-brand-700">2</span>
            <span
              ><strong class="text-stone-900">Rent is paid to the landlord.</strong> Our service fees are
              always shown separately from rent.</span
            >
          </li>
          <li class="flex gap-4">
            <span class="mt-0.5 font-display text-lg text-brand-700">3</span>
            <span
              ><strong class="text-stone-900">Your details stay private.</strong> Landlord contact information
              is not published. We arrange contact when a viewing is set up.</span
            >
          </li>
        </ul>
      </div>
    </section>

    <!-- Landlord CTA -->
    <section class="container-page pb-24">
      <div class="grid items-center gap-8 rounded-lg bg-brand-900 px-8 py-14 text-white sm:px-14 md:grid-cols-[1fr_auto]">
        <div>
          <p class="eyebrow !text-brand-200">For landlords</p>
          <h2 class="mt-3 max-w-xl text-4xl !text-white">Rent your property without the chase.</h2>
          <p class="mt-4 max-w-xl text-brand-100">
            List your home once. We check it, find suitable renters and coordinate the paperwork.
          </p>
        </div>
        <NuxtLink to="/register?type=landlord" class="btn-accent !px-7 !py-3.5">List your property</NuxtLink>
      </div>
    </section>
  </div>
</template>
