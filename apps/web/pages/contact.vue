<script setup lang="ts">
useSeoMeta({
  title: 'Contact',
  description: 'Get in touch with the Home Rental team.',
});
</script>

<template>
  <div>
    <PageHero eyebrow="Contact" title="We are happy to help">
      Tell us what you are looking for, or ask a question about a home or your account.
    </PageHero>

    <section class="container-page grid gap-6 py-16 md:grid-cols-2">
      <article class="card p-8">
        <h2 class="text-2xl">Looking for a home?</h2>
        <p class="mt-3 leading-relaxed text-stone-600">
          Browse verified listings first. If nothing matches yet, the team can search for you once contact
          channels are published here.
        </p>
        <NuxtLink to="/properties" class="btn-secondary mt-6">Browse homes</NuxtLink>
      </article>
      <article class="card p-8">
        <h2 class="text-2xl">Have a property to rent?</h2>
        <p class="mt-3 leading-relaxed text-stone-600">
          Create a landlord account. Your listing is checked by our team before it is shown to renters.
        </p>
        <NuxtLink to="/register?type=landlord" class="btn-primary mt-6">Create landlord account</NuxtLink>
      </article>
    </section>

    <section class="container-page pb-20">
      <div
        class="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-8 text-center text-stone-600"
      >
        <p class="font-semibold text-stone-800">Phone, email and office address</p>
        <p class="mt-2 text-sm">
          These will be published here before launch. A contact form will follow with the viewing requests.
        </p>
      </div>
    </section>
  </div>
</template>
