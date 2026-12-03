<script setup lang="ts">
/** Layout for the team's working screens. Each screen still checks permissions on the API. */
const { user, logout } = useAuth();
const route = useRoute();

const items = [
  { to: '/staff', label: 'Overview' },
  { to: '/staff/review', label: 'Listing review' },
  { to: '/staff/viewings', label: 'Viewings' },
  { to: '/staff/agreements', label: 'Agreements' },
];

function active(to: string): boolean {
  return to === '/staff' ? route.path === '/staff' : route.path.startsWith(to);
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
        <p class="eyebrow">Team</p>
        <p class="mt-2 truncate font-semibold text-stone-900">{{ user?.fullName }}</p>
        <p class="truncate text-xs text-stone-500">{{ (user?.roles ?? []).join(', ') }}</p>
        <nav class="mt-5 flex gap-1 overflow-x-auto lg:flex-col" aria-label="Team">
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
        <button
          type="button"
          class="mt-4 hidden text-sm text-stone-600 hover:text-stone-900 lg:block"
          @click="signOut"
        >
          Sign out
        </button>
      </div>
    </aside>
    <section class="min-w-0">
      <slot />
    </section>
  </div>
</template>
