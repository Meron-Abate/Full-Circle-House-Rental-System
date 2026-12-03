<script setup lang="ts">
useSeoMeta({ title: 'Your account' });

const { user, isSignedIn, authed, errorMessage, restore, logout } = useAuth();

// Wait for the session to be restored before deciding whether to send the visitor to sign in.
onMounted(async () => {
  await restore();
  if (!isSignedIn.value) await navigateTo('/login?redirect=/account');
});

const ROLE_LABEL: Record<string, string> = {
  RENTER: 'Renter',
  LANDLORD: 'Landlord',
};
const roleText = computed(() =>
  (user.value?.roles ?? []).map((r) => ROLE_LABEL[r] ?? 'Team member').join(', '),
);

const code = ref('');
const verifying = ref(false);
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const verified = computed(() => user.value?.status === 'ACTIVE' || !!user.value?.emailVerifiedAt);

async function verify() {
  message.value = null;
  if (!/^\d{6}$/.test(code.value)) {
    message.value = { kind: 'error', text: 'Enter the 6-digit code from your email.' };
    return;
  }
  verifying.value = true;
  try {
    await authed('/auth/verify-email', { method: 'POST', body: { code: code.value } });
    user.value = user.value
      ? { ...user.value, status: 'ACTIVE', emailVerifiedAt: new Date().toISOString() }
      : null;
    message.value = { kind: 'ok', text: 'Your email is confirmed. Thank you.' };
    code.value = '';
  } catch (err) {
    message.value = {
      kind: 'error',
      text: errorMessage(err, 'That code did not work. Check it and try again.'),
    };
  } finally {
    verifying.value = false;
  }
}

const resending = ref(false);
async function resend() {
  message.value = null;
  resending.value = true;
  try {
    const res = await authed<{ message: string }>('/auth/resend-verification', { method: 'POST' });
    message.value = { kind: 'ok', text: res.message };
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'We could not send a new code right now.') };
  } finally {
    resending.value = false;
  }
}

async function signOut() {
  await logout();
  await navigateTo('/');
}
</script>

<template>
  <div class="container-page py-12">
    <div v-if="!user" class="card mx-auto max-w-xl p-10 text-center" aria-busy="true">
      <div class="skeleton mx-auto h-6 w-1/2 rounded" />
      <p class="mt-4 text-stone-500">Loading your account…</p>
    </div>

    <div v-else class="mx-auto grid max-w-4xl gap-6 md:grid-cols-[1fr_1.1fr]">
      <section class="card p-7">
        <div class="flex items-center gap-4">
          <span
            class="grid h-14 w-14 place-items-center rounded-2xl bg-brand-100 font-display text-2xl font-semibold text-brand-800"
          >
            {{ user.fullName.charAt(0).toUpperCase() }}
          </span>
          <div class="min-w-0">
            <h1 class="truncate text-2xl">{{ user.fullName }}</h1>
            <p class="truncate text-sm text-stone-500">{{ user.email }}</p>
          </div>
        </div>

        <dl class="mt-7 space-y-4 border-t border-stone-100 pt-6 text-sm">
          <div class="flex justify-between gap-4">
            <dt class="text-stone-500">Account type</dt>
            <dd class="font-medium">{{ roleText || '—' }}</dd>
          </div>
          <div class="flex justify-between gap-4">
            <dt class="text-stone-500">Mobile</dt>
            <dd class="font-medium">{{ user.phone ?? 'Not added' }}</dd>
          </div>
          <div class="flex justify-between gap-4">
            <dt class="text-stone-500">Email</dt>
            <dd>
              <span v-if="verified" class="chip !bg-brand-50 !text-brand-800">✓ Confirmed</span>
              <span v-else class="chip !bg-terra-500/10 !text-terra-600">Not confirmed</span>
            </dd>
          </div>
        </dl>

        <button type="button" class="btn-secondary mt-8 w-full" @click="signOut">Sign out</button>
      </section>

      <section class="card p-7">
        <template v-if="!verified">
          <h2 class="text-2xl">Confirm your email</h2>
          <p class="mt-2 text-sm text-stone-600">
            We sent a 6-digit code to <strong>{{ user.email }}</strong>. It expires after 30 minutes.
          </p>

          <form class="mt-6 space-y-4" @submit.prevent="verify">
            <div>
              <label class="label" for="code">Confirmation code</label>
              <input
                id="code"
                v-model="code"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="6"
                placeholder="123456"
                class="input text-center font-mono text-2xl tracking-[0.5em]"
              />
            </div>
            <button type="submit" class="btn-primary w-full" :disabled="verifying">
              {{ verifying ? 'Checking…' : 'Confirm email' }}
            </button>
          </form>

          <button
            type="button"
            class="mt-4 text-sm font-medium text-brand-700 hover:underline disabled:opacity-50"
            :disabled="resending"
            @click="resend"
          >
            {{ resending ? 'Sending…' : 'Send a new code' }}
          </button>
        </template>

        <template v-else>
          <h2 class="text-2xl">You are all set</h2>
          <p class="mt-2 text-sm text-stone-600">
            Your email is confirmed. Browse verified homes any time, and we will keep you posted as your
            search progresses.
          </p>
          <NuxtLink to="/properties" class="btn-primary mt-6">Browse homes</NuxtLink>
        </template>

        <p
          v-if="message"
          class="mt-5 rounded-xl px-4 py-3 text-sm"
          :class="message.kind === 'ok' ? 'bg-brand-50 text-brand-900' : 'alert-error'"
          role="status"
        >
          {{ message.text }}
        </p>
      </section>
    </div>
  </div>
</template>
