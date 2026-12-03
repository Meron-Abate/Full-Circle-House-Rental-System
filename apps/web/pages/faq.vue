<script setup lang="ts">
useSeoMeta({
  title: 'Frequently asked questions',
  description: 'Answers about listings, paying rent, accounts and moving with Home Rental.',
});

const groups = [
  {
    title: 'Homes and listings',
    items: [
      {
        q: 'Are the homes on the site real and available?',
        a: 'Each home is reviewed by our team before it is published, including its details, photos and price. If a home changes, it is hidden until it is checked again. Availability is shown on each listing.',
      },
      {
        q: 'Why can I not see a phone number for the landlord?',
        a: 'We do not publish landlord contact details. We arrange contact through our team when a viewing is set up, to protect both sides.',
      },
      {
        q: 'What does the advance payment mean?',
        a: 'Each listing shows the advance payment amount next to the monthly rent. The exact terms are agreed in the rental agreement before anything is paid.',
      },
    ],
  },
  {
    title: 'Paying rent and fees',
    items: [
      {
        q: 'Who do I pay the rent to?',
        a: 'Rent is paid directly to the landlord. Our service fees are charged separately and are always shown separately from the rent.',
      },
      {
        q: 'Is my money held by the company?',
        a: 'Not at this stage. We do not hold rent. Payments are recorded against the agreement, and we will explain any future payment option before it is offered.',
      },
    ],
  },
  {
    title: 'Your account',
    items: [
      {
        q: 'Do I need an account to look at homes?',
        a: 'No. You can browse and view every approved listing without signing in. An account lets you confirm your email and, later, save homes and follow your search.',
      },
      {
        q: 'I did not get my confirmation code. What now?',
        a: 'Sign in, open your account, and choose "Send a new code". Codes expire after 30 minutes. You can request up to five new codes an hour.',
      },
      {
        q: 'How do I reset my password?',
        a: 'Password reset by email is being connected. Until then, please contact the team through the contact page.',
      },
    ],
  },
  {
    title: 'Listing your property',
    items: [
      {
        q: 'How do I list my property?',
        a: 'Create a landlord account. The listing tools for landlords are being finished. Once they are available in your account, you can add photos and details and submit the listing for review.',
      },
      {
        q: 'How long does a review take?',
        a: 'We will publish turnaround times once the review queue is running. Until then, the team reviews listings in the order they are submitted.',
      },
    ],
  },
];
</script>

<template>
  <div>
    <PageHero eyebrow="FAQ" title="Questions, answered plainly">
      If your question is not here, please use the contact page.
    </PageHero>

    <section class="container-page max-w-3xl space-y-12 py-16">
      <div v-for="g in groups" :key="g.title">
        <h2 class="text-2xl">{{ g.title }}</h2>
        <div
          class="mt-5 divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white"
        >
          <details v-for="item in g.items" :key="item.q" class="group p-6 open:bg-brand-50/40">
            <summary
              class="flex cursor-pointer list-none items-center justify-between gap-6 font-semibold text-stone-900"
            >
              {{ item.q }}
              <span
                class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-stone-100 text-stone-600 transition group-open:rotate-45"
                aria-hidden="true"
                >+</span
              >
            </summary>
            <p class="mt-4 leading-relaxed text-stone-600">{{ item.a }}</p>
          </details>
        </div>
      </div>
    </section>
  </div>
</template>
