<script setup lang="ts">
const { siteName } = useAppConfig();
const { user, isSignedIn, isAdmin, logout } = useAuth();
const route = useRoute();
const menuOpen = ref(false);

/** Where the account button goes, by role. */
const homeLink = computed(() => {
  const roles = user.value?.roles ?? [];
  if (roles.includes('LANDLORD') && !roles.includes('RENTER')) return '/landlord';
  if (isAdmin.value) return '/staff';
  return '/dashboard';
});

const links = [
  { to: '/properties', label: 'Browse homes' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/moving', label: 'Moving' },
  { to: '/about', label: 'About' },
  { to: '/faq', label: 'FAQ' },
];

watch(
  () => route.fullPath,
  () => (menuOpen.value = false),
);

async function signOut() {
  await logout();
  await navigateTo('/');
}
</script>

<template>
  <header class="sticky top-0 z-40 bg-ink-900 text-white">
    <div class="container-page flex h-16 items-center justify-between gap-6">
      <NuxtLink to="/" class="group flex items-center gap-3" aria-label="Home">
        <span
          class="grid h-9 w-9 place-items-center rounded-md bg-terra-500 text-ink-900"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-5 w-5"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            aria-hidden="true"
          >
            <path d="M3 11.5 12 4l9 7.5" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M5.5 10v9.5h13V10" stroke-linejoin="round" />
            <path d="M10 19.5v-5h4v5" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="text-lg font-black tracking-tight">{{ siteName }}</span>
      </NuxtLink>

      <nav class="hidden items-center gap-1 lg:flex" aria-label="Main">
        <NuxtLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="rounded-md px-3.5 py-2 text-sm font-semibold text-ink-200 transition-colors hover:bg-ink-700 hover:text-white active:bg-ink-600"
          active-class="!bg-brand-600 !text-white"
        >
          {{ l.label }}
        </NuxtLink>
      </nav>

      <div class="hidden items-center gap-2 lg:flex">
        <template v-if="isSignedIn">
          <NuxtLink
            :to="homeLink"
            class="inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-semibold transition-colors hover:bg-ink-700 active:bg-ink-800"
          >
            <span
              class="grid h-6 w-6 place-items-center rounded-sm bg-amber-300 text-xs font-black text-ink-900"
            >
              {{ user?.fullName?.charAt(0)?.toUpperCase() }}
            </span>
            My home
          </NuxtLink>
          <button
            type="button"
            class="rounded-md px-3.5 py-2 text-sm font-semibold text-ink-200 transition-colors hover:text-white active:scale-95"
            @click="signOut"
          >
            Sign out
          </button>
        </template>
        <template v-else>
          <NuxtLink
            to="/login"
            class="rounded-md px-3.5 py-2 text-sm font-semibold transition-colors hover:bg-ink-700 active:bg-ink-800"
          >
            Sign in
          </NuxtLink>
          <NuxtLink
            to="/register"
            class="rounded-md bg-terra-500 px-4 py-2 text-sm font-semibold text-ink-900 transition-colors hover:bg-amber-400 active:bg-terra-600 active:text-white"
          >
            Get started
          </NuxtLink>
        </template>
      </div>

      <button
        type="button"
        class="grid h-10 w-10 place-items-center rounded-md transition-colors hover:bg-ink-700 lg:hidden"
        :aria-expanded="menuOpen"
        aria-controls="mobile-menu"
        aria-label="Toggle menu"
        @click="menuOpen = !menuOpen"
      >
        <svg
          v-if="!menuOpen"
          viewBox="0 0 24 24"
          class="h-5 w-5"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          aria-hidden="true"
        >
          <path d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round" />
        </svg>
        <svg
          v-else
          viewBox="0 0 24 24"
          class="h-5 w-5"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6 6 18" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <div v-if="menuOpen" id="mobile-menu" class="border-t border-ink-700 bg-ink-900 lg:hidden">
      <nav class="container-page flex flex-col gap-1 py-4" aria-label="Mobile">
        <NuxtLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="rounded-md px-3 py-3 text-base font-semibold text-ink-100 hover:bg-ink-700 active:bg-ink-600"
        >
          {{ l.label }}
        </NuxtLink>
        <div class="mt-3 grid grid-cols-2 gap-2 border-t border-ink-700 pt-4">
          <template v-if="isSignedIn">
            <NuxtLink :to="homeLink" class="btn-secondary">My home</NuxtLink>
            <button type="button" class="btn-secondary" @click="signOut">Sign out</button>
          </template>
          <template v-else>
            <NuxtLink to="/login" class="btn-secondary">Sign in</NuxtLink>
            <NuxtLink to="/register" class="btn-accent">Get started</NuxtLink>
          </template>
        </div>
      </nav>
    </div>
  </header>
</template>
