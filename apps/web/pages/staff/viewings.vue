<script setup lang="ts">
import type { Paginated } from '~/types/property';

definePageMeta({ layout: 'staff' });
useSeoMeta({ title: 'Viewings' });

interface TeamViewing {
  id: string;
  status: string;
  preferredFrom: string;
  preferredTo: string;
  proposedAt: string | null;
  renterNote: string | null;
  landlordNote: string | null;
  outcome: string | null;
  renterRating: number | null;
  renterFeedback: string | null;
  property: { reference: string; title: string };
  renter: { fullName: string; email: string; phone: string | null };
}

const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();
const filter = ref('');
const LABEL: Record<string, string> = {
  REQUESTED: 'Needs a time',
  PROPOSED: 'Waiting for landlord',
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Took place',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
};

const { data, loading, error, reload, start } = usePortalData((req) =>
  req<Paginated<TeamViewing>>(`/admin/viewings?pageSize=50${filter.value ? `&status=${filter.value}` : ''}`),
);
watch(ready, (r) => r && start(), { immediate: true });
watch(filter, () => reload());

const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const busy = ref<string | null>(null);
const when = reactive<Record<string, string>>({});
const note = reactive<Record<string, string>>({});

function iso(local: string): string | null {
  return local ? new Date(local).toISOString() : null;
}

async function call(id: string, path: string, body: Record<string, unknown>, done: string) {
  message.value = null;
  busy.value = id;
  try {
    await authed(`/admin/viewings/${id}/${path}`, { method: 'POST', body });
    message.value = { kind: 'ok', text: done };
    await reload();
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'That change could not be saved.') };
  } finally {
    busy.value = null;
  }
}

function propose(v: TeamViewing) {
  const at = iso(when[v.id] ?? '');
  if (!at) {
    message.value = { kind: 'error', text: 'Choose a date and time to propose.' };
    return;
  }
  void call(
    v.id,
    'propose',
    { at, note: note[v.id]?.trim() || undefined },
    'Time proposed. The landlord will answer.',
  );
}

function cancel(v: TeamViewing) {
  const reason = (note[v.id] ?? '').trim();
  if (reason.length < 5) {
    message.value = { kind: 'error', text: 'Give a reason (at least 5 characters) to cancel.' };
    return;
  }
  void call(v.id, 'cancel', { reason }, 'Viewing cancelled.');
}

function fmt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
}
</script>

<template>
  <div class="space-y-8">
    <header>
      <p class="eyebrow">Viewings</p>
      <h1 class="mt-2 text-4xl">Arrange and record viewings</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Propose a time, then the landlord accepts or suggests another. Record the outcome afterwards.
      </p>
    </header>

    <div class="flex flex-wrap gap-2" role="group" aria-label="Filter">
      <button
        v-for="f in [
          { v: '', l: 'Open' },
          { v: 'REQUESTED', l: 'Needs a time' },
          { v: 'PROPOSED', l: 'Waiting for landlord' },
          { v: 'CONFIRMED', l: 'Confirmed' },
          { v: 'COMPLETED', l: 'Completed' },
        ]"
        :key="f.v"
        type="button"
        class="chip cursor-pointer"
        :class="filter === f.v ? '!bg-brand-700 !text-white' : 'hover:bg-stone-200'"
        :aria-pressed="filter === f.v"
        @click="filter = f.v"
      >
        {{ f.l }}
      </button>
    </div>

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
      <div v-for="n in 3" :key="n" class="skeleton h-28 rounded-2xl" />
    </div>
    <div v-else-if="error" class="alert-error" role="alert">
      {{ error }}
      <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
    </div>
    <div
      v-else-if="data && data.items.length === 0"
      class="card grid place-items-center px-6 py-16 text-center"
    >
      <h2 class="text-2xl">Nothing to arrange</h2>
    </div>

    <ul v-else-if="data" class="space-y-4">
      <li v-for="v in data.items" :key="v.id" class="card space-y-4 p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="font-semibold text-stone-900">{{ v.property.title }}</p>
            <p class="text-xs text-stone-500">{{ v.property.reference }}</p>
          </div>
          <span class="chip">{{ LABEL[v.status] ?? v.status }}</span>
        </div>

        <dl class="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt class="text-stone-500">Renter</dt>
            <dd class="font-semibold">{{ v.renter.fullName }}</dd>
          </div>
          <div>
            <dt class="text-stone-500">Contact</dt>
            <dd>{{ v.renter.email }}<br />{{ v.renter.phone ?? 'no phone' }}</dd>
          </div>
          <div>
            <dt class="text-stone-500">Renter's window</dt>
            <dd>{{ fmt(v.preferredFrom) }} to {{ fmt(v.preferredTo) }}</dd>
          </div>
        </dl>
        <p v-if="v.renterNote" class="text-sm text-stone-600">Renter: "{{ v.renterNote }}"</p>
        <p v-if="v.landlordNote" class="text-sm text-stone-600">Landlord: "{{ v.landlordNote }}"</p>
        <p v-if="v.proposedAt" class="text-sm text-stone-700">
          Proposed time: <strong>{{ fmt(v.proposedAt) }}</strong>
        </p>
        <p v-if="v.renterRating" class="text-sm text-stone-700">
          Renter feedback: {{ v.renterRating }}/5 {{ v.renterFeedback ? `· "${v.renterFeedback}"` : '' }}
        </p>
        <p v-if="v.outcome" class="text-sm text-stone-700">Outcome: {{ v.outcome }}</p>

        <div
          v-if="v.status === 'REQUESTED' || v.status === 'PROPOSED'"
          class="grid gap-3 rounded-2xl bg-sand-100 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <div>
            <label class="label" :for="`when-${v.id}`">{{
              v.status === 'PROPOSED' ? 'Suggest another time' : 'Propose a time'
            }}</label>
            <input :id="`when-${v.id}`" v-model="when[v.id]" type="datetime-local" class="input" />
          </div>
          <div>
            <label class="label" :for="`pnote-${v.id}`">Note (optional)</label>
            <input :id="`pnote-${v.id}`" v-model="note[v.id]" class="input" />
          </div>
          <button type="button" class="btn-primary" :disabled="busy === v.id" @click="propose(v)">
            Propose
          </button>
        </div>

        <div
          v-if="v.status === 'CONFIRMED'"
          class="grid gap-3 rounded-2xl bg-sand-100 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end"
        >
          <div>
            <label class="label" :for="`out-${v.id}`">What happened</label>
            <input
              :id="`out-${v.id}`"
              v-model="note[v.id]"
              class="input"
              placeholder="e.g. Renter liked the kitchen; wants to apply"
            />
          </div>
          <button
            type="button"
            class="btn-primary"
            :disabled="busy === v.id"
            @click="
              call(v.id, 'complete', { outcome: note[v.id]?.trim() || undefined }, 'Recorded as completed.')
            "
          >
            Completed
          </button>
          <button
            type="button"
            class="btn-secondary"
            :disabled="busy === v.id"
            @click="
              call(v.id, 'no-show', { note: note[v.id]?.trim() || undefined }, 'Recorded as a no-show.')
            "
          >
            No-show
          </button>
        </div>

        <div
          v-if="['REQUESTED', 'PROPOSED', 'CONFIRMED'].includes(v.status)"
          class="flex flex-wrap items-end gap-3"
        >
          <div class="min-w-[220px] flex-1">
            <label class="label" :for="`cx-${v.id}`">Reason to cancel</label>
            <input :id="`cx-${v.id}`" v-model="note[`${v.id}-cancel`]" class="input" />
          </div>
          <button
            type="button"
            class="btn-secondary text-red-700"
            :disabled="busy === v.id"
            @click="
              note[v.id] = note[`${v.id}-cancel`] ?? '';
              cancel(v);
            "
          >
            Cancel viewing
          </button>
        </div>
      </li>
    </ul>
  </div>
</template>
