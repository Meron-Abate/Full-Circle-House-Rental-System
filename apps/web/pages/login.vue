<script setup lang="ts">
useSeoMeta({ title: 'Sign in' });

const route = useRoute();
const { login, errorMessage, isSignedIn } = useAuth();

const form = reactive({ email: '', password: '' });
const submitting = ref(false);
const error = ref<string | null>(null);

const redirect = computed(() => {
  const r = route.query.redirect;
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : '/account';
});

if (isSignedIn.value) navigateTo(redirect.value);

async function submit() {
  error.value = null;
  submitting.value = true;
  try {
    await login(form.email.trim(), form.password);
    await navigateTo(redirect.value);
  } catch (err) {
    error.value = errorMessage(err, 'We could not sign you in. Please try again.');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="container-page grid min-h-[70vh] place-items-center py-16">
    <div class="w-full max-w-md">
      <div class="text-center">
        <p class="eyebrow">Welcome back</p>
        <h1 class="mt-3 text-4xl">Sign in</h1>
        <p class="mt-3 text-stone-600">Continue to your saved homes and account.</p>
      </div>

      <form class="card mt-10 space-y-5 p-7" novalidate @submit.prevent="submit">
        <div v-if="error" class="alert-error" role="alert">{{ error }}</div>

        <div>
          <label class="label" for="email">Email</label>
          <input
            id="email"
            v-model="form.email"
            type="email"
            autocomplete="email"
            required
            class="input"
            placeholder="you@example.com"
          />
        </div>
        <div>
          <div class="mb-1.5 flex items-center justify-between">
            <label class="label !mb-0" for="password">Password</label>
          </div>
          <input
            id="password"
            v-model="form.password"
            type="password"
            autocomplete="current-password"
            required
            class="input"
          />
        </div>

        <button type="submit" class="btn-primary w-full" :disabled="submitting">
          {{ submitting ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>

      <p class="mt-8 text-center text-sm text-stone-600">
        New here?
        <NuxtLink to="/register" class="font-semibold text-brand-700 hover:underline"
          >Create an account</NuxtLink
        >
      </p>
    </div>
  </div>
</template>
