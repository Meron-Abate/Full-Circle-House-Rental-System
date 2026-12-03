<script setup lang="ts">
useSeoMeta({ title: 'Create an account' });

const route = useRoute();
const { register, errorMessage, isSignedIn } = useAuth();

const form = reactive({
  fullName: '',
  email: '',
  phone: '',
  password: '',
  accountType: (route.query.type === 'landlord' ? 'LANDLORD' : 'RENTER') as 'RENTER' | 'LANDLORD',
});
const submitting = ref(false);
const error = ref<string | null>(null);
const fieldErrors = reactive<Record<string, string>>({});

if (isSignedIn.value) navigateTo('/account');

const ACCOUNT_TYPES = [
  {
    value: 'RENTER',
    title: 'I am looking for a home',
    text: 'Search verified homes, save favourites and apply.',
  },
  {
    value: 'LANDLORD',
    title: 'I have a property to rent',
    text: 'List your home and let us find and vet renters.',
  },
] as const;

/** Light client-side checks. The API enforces the same rules and is the source of truth. */
function validate(): boolean {
  for (const k of Object.keys(fieldErrors)) delete fieldErrors[k];
  if (form.fullName.trim().length < 2) fieldErrors.fullName = 'Enter your full name';
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) fieldErrors.email = 'Enter a valid email address';
  if (form.phone.trim() && !/^\+251[79]\d{8}$/.test(form.phone.trim())) {
    fieldErrors.phone = 'Use an Ethiopian mobile number, e.g. +251911234567';
  }
  if (form.password.length < 10 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
    fieldErrors.password = 'At least 10 characters, with a letter and a number';
  }
  return Object.keys(fieldErrors).length === 0;
}

async function submit() {
  error.value = null;
  if (!validate()) return;
  submitting.value = true;
  try {
    await register({
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      password: form.password,
      phone: form.phone.trim() || undefined,
      accountType: form.accountType,
    });
    await navigateTo('/account');
  } catch (err) {
    error.value = errorMessage(err, 'We could not create your account. Please try again.');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="container-page py-16">
    <div class="mx-auto max-w-2xl">
      <div class="text-center">
        <p class="eyebrow">Get started</p>
        <h1 class="mt-3 text-4xl">Create your account</h1>
        <p class="mt-3 text-stone-600">It takes about a minute. We will send a code to confirm your email.</p>
      </div>

      <form class="card mt-10 space-y-6 p-7 sm:p-9" novalidate @submit.prevent="submit">
        <div v-if="error" class="alert-error" role="alert">{{ error }}</div>

        <fieldset>
          <legend class="label">I want to</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <label
              v-for="t in ACCOUNT_TYPES"
              :key="t.value"
              class="cursor-pointer rounded-2xl border p-4 transition"
              :class="
                form.accountType === t.value
                  ? 'border-brand-600 bg-brand-50'
                  : 'border-stone-200 hover:border-stone-300'
              "
            >
              <input
                v-model="form.accountType"
                type="radio"
                name="accountType"
                :value="t.value"
                class="sr-only"
              />
              <span class="block font-semibold text-stone-900">{{ t.title }}</span>
              <span class="mt-1 block text-sm text-stone-600">{{ t.text }}</span>
            </label>
          </div>
        </fieldset>

        <div class="grid gap-5 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label class="label" for="fullName">Full name</label>
            <input
              id="fullName"
              v-model="form.fullName"
              autocomplete="name"
              class="input"
              :aria-invalid="!!fieldErrors.fullName"
            />
            <p v-if="fieldErrors.fullName" class="mt-1.5 text-sm text-red-700">{{ fieldErrors.fullName }}</p>
          </div>
          <div>
            <label class="label" for="email">Email</label>
            <input
              id="email"
              v-model="form.email"
              type="email"
              autocomplete="email"
              class="input"
              :aria-invalid="!!fieldErrors.email"
            />
            <p v-if="fieldErrors.email" class="mt-1.5 text-sm text-red-700">{{ fieldErrors.email }}</p>
          </div>
          <div>
            <label class="label" for="phone"
              >Mobile <span class="font-normal text-stone-400">(optional)</span></label
            >
            <input
              id="phone"
              v-model="form.phone"
              type="tel"
              autocomplete="tel"
              placeholder="+251911234567"
              class="input"
              :aria-invalid="!!fieldErrors.phone"
            />
            <p v-if="fieldErrors.phone" class="mt-1.5 text-sm text-red-700">{{ fieldErrors.phone }}</p>
          </div>
          <div class="sm:col-span-2">
            <label class="label" for="password">Password</label>
            <input
              id="password"
              v-model="form.password"
              type="password"
              autocomplete="new-password"
              class="input"
              :aria-invalid="!!fieldErrors.password"
              aria-describedby="pw-hint"
            />
            <p id="pw-hint" class="mt-1.5 text-xs text-stone-500">
              At least 10 characters, with a letter and a number.
            </p>
            <p v-if="fieldErrors.password" class="mt-1 text-sm text-red-700">{{ fieldErrors.password }}</p>
          </div>
        </div>

        <button type="submit" class="btn-primary w-full" :disabled="submitting">
          {{ submitting ? 'Creating your account…' : 'Create account' }}
        </button>
        <p class="text-center text-xs text-stone-500">
          By creating an account you agree to use the platform honestly and keep your details up to date.
        </p>
      </form>

      <p class="mt-8 text-center text-sm text-stone-600">
        Already have an account?
        <NuxtLink to="/login" class="font-semibold text-brand-700 hover:underline">Sign in</NuxtLink>
      </p>
    </div>
  </div>
</template>
