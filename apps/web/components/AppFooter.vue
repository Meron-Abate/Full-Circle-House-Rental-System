<script setup lang="ts">
const { siteName } = useAppConfig();
const { health, error, reload } = useApiHealth();
const year = new Date().getFullYear();

const status = computed(() => {
  if (error.value) return { label: 'Service offline', dot: 'bg-red-500' };
  if (!health.value) return { label: 'Checking services…', dot: 'bg-ink-300' };
  return health.value.status === 'ok'
    ? { label: 'All systems operational', dot: 'bg-brand-300' }
    : { label: 'Partial outage', dot: 'bg-terra-500' };
});

onMounted(() => reload());
</script>

<template>
  <footer class="mt-24 bg-ink-900 text-ink-100">
    <div class="container-page grid gap-12 py-14 md:grid-cols-12">
      <div class="md:col-span-5">
        <p class="text-2xl font-black tracking-tight text-white">{{ siteName }}</p>
        <p class="mt-3 max-w-sm text-ink-200">
          Find your home. Secure your agreement. Move in. We handle the rest.
        </p>
        <p
          class="mt-6 inline-flex items-center gap-2 rounded-sm border border-ink-600 px-3 py-1.5 text-xs font-semibold"
          aria-live="polite"
        >
          <span class="h-2 w-2 rounded-full" :class="status.dot" />
          {{ status.label }}
        </p>
      </div>

      <div class="grid grid-cols-2 gap-8 md:col-span-7 md:grid-cols-3">
        <div>
          <p class="text-xs font-bold tracking-[0.2em] text-terra-500 uppercase">Rent</p>
          <ul class="mt-4 space-y-2.5 text-sm">
            <li>
              <NuxtLink to="/properties" class="underline-offset-4 hover:text-white hover:underline"
                >Browse homes</NuxtLink
              >
            </li>
            <li>
              <NuxtLink to="/how-it-works" class="underline-offset-4 hover:text-white hover:underline"
                >How it works</NuxtLink
              >
            </li>
            <li>
              <NuxtLink
                to="/register?type=landlord"
                class="underline-offset-4 hover:text-white hover:underline"
                >List your property</NuxtLink
              >
            </li>
          </ul>
        </div>
        <div>
          <p class="text-xs font-bold tracking-[0.2em] text-terra-500 uppercase">Company</p>
          <ul class="mt-4 space-y-2.5 text-sm">
            <li>
              <NuxtLink to="/about" class="underline-offset-4 hover:text-white hover:underline"
                >About</NuxtLink
              >
            </li>
            <li>
              <NuxtLink to="/moving" class="underline-offset-4 hover:text-white hover:underline"
                >Moving services</NuxtLink
              >
            </li>
            <li>
              <NuxtLink to="/contact" class="underline-offset-4 hover:text-white hover:underline"
                >Contact</NuxtLink
              >
            </li>
          </ul>
        </div>
        <div>
          <p class="text-xs font-bold tracking-[0.2em] text-terra-500 uppercase">Help</p>
          <ul class="mt-4 space-y-2.5 text-sm">
            <li>
              <NuxtLink to="/faq" class="underline-offset-4 hover:text-white hover:underline">FAQ</NuxtLink>
            </li>
            <li>
              <NuxtLink to="/login" class="underline-offset-4 hover:text-white hover:underline"
                >Sign in</NuxtLink
              >
            </li>
          </ul>
        </div>
      </div>
    </div>
    <div class="border-t border-ink-700">
      <div
        class="container-page flex flex-col gap-2 py-5 text-xs text-ink-300 sm:flex-row sm:justify-between"
      >
        <p>© {{ year }} {{ siteName }}. Addis Ababa, Ethiopia.</p>
        <p>Rent is paid directly between landlord and renter. Our fees are shown separately.</p>
      </div>
    </div>
  </footer>
</template>
