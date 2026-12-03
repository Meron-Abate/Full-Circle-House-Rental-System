<script setup lang="ts">
/** Side menu for landlords. Same structure as the renter portal, with landlord items. */
const { user, logout } = useAuth();
const route = useRoute();

const items = [
  { to: '/landlord', label: 'Overview' },
  { to: '/landlord/listings', label: 'My listings' },
  { to: '/landlord/viewings', label: 'Viewings' },
  { to: '/landlord/applications', label: 'Applications' },
];

function active(to: string): boolean {
  return to === '/landlord' ? route.path === '/landlord' : route.path.startsWith(to);
}

async function signOut() {
  await logout();
  await navigateTo('/');
}
</script>

<template>
  <div class="container-page grid gap-8 py-8 lg:grid-cols-[220px_1fr]">
    <aside class="lg:sticky lg:top-24 lg:self-start">
      <div class="card p-5">
        <p class="eyebrow">Landlord</p>
        <p class="mt-2 truncate font-semibold text-stone-900">{{ user?.fullName }}</p>
        <nav class="mt-5 flex gap-1 overflow-x-auto lg:flex-col" aria-label="Landlord">
          <NuxtLink
            v-for="item in items"
            :key="item.to"
            :to="item.to"
            class="shrink-0 rounded-xl px-3 py-2.5 text-sm font-medium transition"
            :class="
              active(item.to)
                ? 'bg-brand-700 text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
            "
            :aria-current="active(item.to) ? 'page' : undefined"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>
        <div class="mt-4 hidden border-t border-stone-100 pt-4 lg:block">
          <NuxtLink to="/account" class="text-sm text-stone-600 hover:text-stone-900"
            >Account settings</NuxtLink
          >
          <button
            type="button"
            class="mt-3 block text-sm text-stone-600 hover:text-stone-900"
            @click="signOut"
          >
            Sign out
          </button>
        </div>
      </div>
    </aside>
    <section class="min-w-0">
      <slot />
    </section>
  </div>
</template>
