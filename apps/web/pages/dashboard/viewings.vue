<script setup lang="ts">
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'Your viewings' });

interface RenterViewing {
  id: string;
  status: string;
  preferredFrom: string;
  preferredTo: string;
  proposedAt: string | null;
  renterRating: number | null;
  property: { reference: string; title: string };
}

const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<RenterViewing>>('/renters/me/viewings?pageSize=50'),
);
watch(ready, (r) => r && start(), { immediate: true });

const LABEL: Record<string, string> = {
  REQUESTED: 'Waiting for our team to propose a time',
  PROPOSED: 'Time proposed: waiting for the landlord',
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Took place',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'Not attended',
};

const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const busy = ref<string | null>(null);
const rating = reactive<Record<string, string>>({});
const comment = reactive<Record<string, string>>({});

function fmt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
}

async function cancel(v: RenterViewing) {
  message.value = null;
  busy.value = v.id;
  try {
    await authed(`/renters/me/viewings/${v.id}/cancel`, { method: 'POST', body: {} });
    message.value = { kind: 'ok', text: 'Viewing cancelled.' };
    await reload();
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'That viewing could not be cancelled.') };
  } finally {
    busy.value = null;
  }
}

async function sendFeedback(v: RenterViewing) {
  message.value = null;
  const score = Number(rating[v.id]);
  if (!Number.isInteger(score) || score < 1 || score > 5) {
    message.value = { kind: 'error', text: 'Choose a rating from 1 to 5.' };
    return;
  }
  busy.value = v.id;
  try {
    await authed(`/renters/me/viewings/${v.id}/feedback`, {
      method: 'POST',
      body: { rating: score, comment: comment[v.id]?.trim() || undefined },
    });
    message.value = { kind: 'ok', text: 'Thank you for your feedback.' };
    await reload();
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'Your feedback could not be saved.') };
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <div class="space-y-8">
    <header>
      <p class="eyebrow">Viewings</p>
      <h1 class="mt-2 text-4xl">Homes you asked to see</h1>
    </header>

    <div
      v-if="message"
      :class="
        message.kind === 'ok' ? 'rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900' : 'alert-error'
      "
      role="status"
    >
      {{ message.text }}
    </div>

    <div v-if="!ready || loading" class="space-y-3" aria-busy="true">
      <div v-for="n in 3" :key="n" class="skeleton h-24 rounded-2xl" />
    </div>
    <div v-else-if="error" class="alert-error" role="alert">
      {{ error }}
      <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
    </div>
    <div
      v-else-if="data && data.items.length === 0"
      class="card grid place-items-center px-6 py-16 text-center"
    >
      <h2 class="text-2xl">No viewings yet</h2>
      <p class="mt-2 max-w-md text-stone-600">
        Ask to see a home from its page. We will arrange it with the landlord.
      </p>
      <NuxtLink to="/properties" class="btn-primary mt-6">Browse homes</NuxtLink>
    </div>

    <ul v-else-if="data" class="space-y-4">
      <li v-for="v in data.items" :key="v.id" class="card space-y-4 p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <NuxtLink
              :to="`/properties/${v.property.reference}`"
              class="font-semibold text-stone-900 hover:text-brand-700"
            >
              {{ v.property.title }}
            </NuxtLink>
            <p class="text-xs text-stone-500">{{ v.property.reference }}</p>
          </div>
          <span class="chip">{{ LABEL[v.status] ?? v.status }}</span>
        </div>

        <p class="text-sm text-stone-600">
          <template v-if="v.proposedAt && ['PROPOSED', 'CONFIRMED', 'COMPLETED'].includes(v.status)">
            Time: <strong class="text-stone-900">{{ fmt(v.proposedAt) }}</strong>
          </template>
          <template v-else>Your window: {{ fmt(v.preferredFrom) }} to {{ fmt(v.preferredTo) }}</template>
        </p>

        <div v-if="['REQUESTED', 'PROPOSED', 'CONFIRMED'].includes(v.status)">
          <button
            type="button"
            class="text-sm font-medium text-red-700 hover:underline disabled:opacity-50"
            :disabled="busy === v.id"
            @click="cancel(v)"
          >
            Cancel this viewing
          </button>
        </div>

        <div
          v-if="v.status === 'COMPLETED' && v.renterRating === null"
          class="grid gap-3 rounded-2xl bg-sand-100 p-4 sm:grid-cols-[auto_1fr_auto] sm:items-end"
        >
          <div>
            <label class="label" :for="`rate-${v.id}`">How was it?</label>
            <select :id="`rate-${v.id}`" v-model="rating[v.id]" class="input">
              <option value="">Rate 1–5</option>
              <option v-for="n in [5, 4, 3, 2, 1]" :key="n" :value="String(n)">
                {{ n }} — {{ ['', 'Not for me', 'Could be better', 'Okay', 'Good', 'Very good'][n] }}
              </option>
            </select>
          </div>
          <div>
            <label class="label" :for="`cm-${v.id}`">Comment (optional)</label>
            <input :id="`cm-${v.id}`" v-model="comment[v.id]" class="input" />
          </div>
          <button type="button" class="btn-primary" :disabled="busy === v.id" @click="sendFeedback(v)">
            Send feedback
          </button>
        </div>
        <p v-else-if="v.renterRating" class="text-sm text-stone-600">
          Your feedback: {{ v.renterRating }}/5. Thank you.
        </p>
      </li>
    </ul>
  </div>
</template>
