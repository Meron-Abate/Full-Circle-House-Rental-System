<script setup lang="ts">
/** Layout for signed-in pages: a side menu on desktop, a horizontal menu on small screens. */
const { user, logout } = useAuth();
const route = useRoute();

const items = [
  { to: '/dashboard', label: 'Overview', icon: 'M4 12 12 4l8 8M6 10.5V20h12v-9.5' },
  { to: '/dashboard/passport', label: 'My passport', icon: 'M6 3h9l4 4v14H6V3Zm9 0v4h4M9 13h6M9 17h4' },
  {
    to: '/dashboard/matches',
    label: 'Matched homes',
    icon: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7L12 3Z',
  },
  { to: '/dashboard/saved', label: 'Saved homes', icon: 'M6 4h12v17l-6-4-6 4V4Z' },
  { to: '/dashboard/applications', label: 'Applications', icon: 'M7 4h10v16H7zM10 9h4M10 13h4' },
  { to: '/dashboard/enquiries', label: 'Enquiries', icon: 'M4 5h16v11H8l-4 3V5Z' },
  { to: '/dashboard/viewings', label: 'Viewings', icon: 'M3 10h18M7 3v4M17 3v4M5 6h14v14H5z' },
];

function active(to: string): boolean {
  return to === '/dashboard' ? route.path === '/dashboard' : route.path.startsWith(to);
}

async function signOut() {
  await logout();
  await navigateTo('/');
}
</script>

<template>
  <div class="container-page grid gap-8 py-8 lg:grid-cols-[240px_1fr]">
    <aside class="lg:sticky lg:top-24 lg:self-start">
      <div class="card p-5">
        <div class="flex items-center gap-3">
          <span
            class="grid h-11 w-11 place-items-center rounded-2xl bg-brand-100 font-display text-lg font-semibold text-brand-800"
          >
            {{ user?.fullName?.charAt(0)?.toUpperCase() ?? '' }}
          </span>
          <div class="min-w-0">
            <p class="truncate font-semibold text-stone-900">{{ user?.fullName }}</p>
            <p class="truncate text-xs text-stone-500">{{ user?.email }}</p>
          </div>
        </div>

        <nav class="mt-5 flex gap-1 overflow-x-auto lg:flex-col" aria-label="Your account">
          <NuxtLink
            v-for="item in items"
            :key="item.to"
            :to="item.to"
            class="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition"
            :class="
              active(item.to)
                ? 'bg-brand-700 text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
            "
            :aria-current="active(item.to) ? 'page' : undefined"
          >
            <svg
              viewBox="0 0 24 24"
              class="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path :d="item.icon" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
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
