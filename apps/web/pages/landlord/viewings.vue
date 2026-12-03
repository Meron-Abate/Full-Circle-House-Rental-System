<script setup lang="ts">
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'landlord' });
useSeoMeta({ title: 'Viewings' });

interface LandlordViewing {
  id: string;
  status: string;
  preferredFrom: string;
  preferredTo: string;
  proposedAt: string | null;
  landlordNote: string | null;
  renterFirstName: string;
  property: { reference: string; title: string };
}

const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<LandlordViewing>>('/landlords/me/viewings?pageSize=50'),
);
watch(ready, (r) => r && start(), { immediate: true });

const notes = reactive<Record<string, string>>({});
const busy = ref<string | null>(null);
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);

async function respond(id: string, accept: boolean) {
  message.value = null;
  busy.value = id;
  try {
    await authed(`/landlords/me/viewings/${id}/respond`, {
      method: 'POST',
      body: { accept, note: notes[id]?.trim() || undefined },
    });
    message.value = {
      kind: 'ok',
      text: accept ? 'Thanks. The viewing is confirmed.' : 'Thanks. We will suggest another time.',
    };
    await reload();
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'We could not record your answer.') };
  } finally {
    busy.value = null;
  }
}

const LABEL: Record<string, string> = {
  REQUESTED: 'Waiting for a time',
  PROPOSED: 'Time proposed: please answer',
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Took place',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'Renter did not attend',
};

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
}
</script>

<template>
  <div class="space-y-8">
    <header>
      <p class="eyebrow">Viewings</p>
      <h1 class="mt-2 text-4xl">Viewings of your homes</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Our team arranges viewings. When a time is proposed, please accept it or suggest that we try another.
        You see the renter's first name only.
      </p>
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
        When a renter asks to see one of your homes, it will appear here.
      </p>
    </div>

    <ul v-else-if="data" class="card divide-y divide-stone-100">
      <li v-for="v in data.items" :key="v.id" class="space-y-3 p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="font-semibold text-stone-900">{{ v.property.title }}</p>
            <p class="text-xs text-stone-500">{{ v.property.reference }} · renter: {{ v.renterFirstName }}</p>
          </div>
          <span class="chip" :class="v.status === 'PROPOSED' ? '!bg-terra-500/15 !text-terra-600' : ''">{{
            LABEL[v.status] ?? v.status
          }}</span>
        </div>

        <p class="text-sm text-stone-600">
          <template v-if="v.proposedAt"
            >Proposed time: <strong class="text-stone-900">{{ when(v.proposedAt) }}</strong></template
          >
          <template v-else
            >Renter's preferred window: {{ when(v.preferredFrom) }} to {{ when(v.preferredTo) }}</template
          >
        </p>

        <div
          v-if="v.status === 'PROPOSED'"
          class="grid gap-3 rounded-2xl bg-sand-100 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end"
        >
          <div>
            <label class="label" :for="`note-${v.id}`">Note (optional)</label>
            <input
              :id="`note-${v.id}`"
              v-model="notes[v.id]"
              class="input"
              placeholder="e.g. I can only do mornings"
            />
          </div>
          <button type="button" class="btn-primary" :disabled="busy === v.id" @click="respond(v.id, true)">
            Accept time
          </button>
          <button type="button" class="btn-secondary" :disabled="busy === v.id" @click="respond(v.id, false)">
            Suggest another
          </button>
        </div>
      </li>
    </ul>
  </div>
</template>
