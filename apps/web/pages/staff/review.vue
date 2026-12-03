<script setup lang="ts">
import type { Paginated, PropertyApi } from '~/types/property';
import { formatEtb, PROPERTY_TYPE_LABEL } from '~/composables/useFormat';

definePageMeta({ layout: 'staff' });
useSeoMeta({ title: 'Listing review' });

const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();

const CHECKS: { key: string; label: string }[] = [
  { key: 'ownershipDocumentsChecked', label: 'Ownership documents checked' },
  { key: 'siteVisitCompleted', label: 'Site visit completed' },
  { key: 'photosMatchProperty', label: 'Photos match the property' },
  { key: 'priceChecked', label: 'Price checked against the area' },
  { key: 'utilitiesConfirmed', label: 'Utilities confirmed' },
];

const { data, loading, error, reload, start } = usePortalData(async (req) => {
  const [submitted, checking] = await Promise.all([
    req<Paginated<PropertyApi>>('/properties/queue?status=SUBMITTED&pageSize=50'),
    req<Paginated<PropertyApi>>('/properties/queue?status=IN_VERIFICATION&pageSize=50'),
  ]);
  return { items: [...checking.items, ...submitted.items] };
});
watch(ready, (r) => r && start(), { immediate: true });

const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const busy = ref<string | null>(null);
const notes = reactive<Record<string, string>>({});
const checks = reactive<Record<string, Record<string, boolean>>>({});
const open = ref<string | null>(null);

function checksFor(id: string) {
  if (!checks[id]) checks[id] = Object.fromEntries(CHECKS.map((c) => [c.key, false]));
  return checks[id];
}

async function act(p: PropertyApi, action: string, body: Record<string, unknown>) {
  message.value = null;
  busy.value = p.id;
  try {
    await authed(`/properties/${p.id}/review/${action}`, {
      method: 'POST',
      body: { version: p.version, ...body },
    });
    message.value = { kind: 'ok', text: `${p.reference}: ${ACTION_TEXT[action]}.` };
    open.value = null;
    await reload();
  } catch (err) {
    const d = (err as { data?: { details?: { missing?: string[] } } }).data;
    message.value = {
      kind: 'error',
      text:
        errorMessage(err, 'That action could not be completed.') +
        (d?.details?.missing ? ` Missing: ${d.details.missing.join(', ')}` : ''),
    };
    if ((err as { statusCode?: number }).statusCode === 409) await reload();
  } finally {
    busy.value = null;
  }
}

const ACTION_TEXT: Record<string, string> = {
  start: 'review started',
  approve: 'approved and live',
  'request-changes': 'changes requested from the landlord',
  reject: 'rejected',
};

function startReview(p: PropertyApi) {
  void act(p, 'start', {});
}

function approve(p: PropertyApi) {
  void act(p, 'approve', { checklist: checksFor(p.id), notes: notes[p.id]?.trim() || undefined });
}

function sendBack(p: PropertyApi, action: 'request-changes' | 'reject') {
  const note = (notes[p.id] ?? '').trim();
  if (note.length < 10) {
    message.value = {
      kind: 'error',
      text: 'Write the reason in at least 10 characters. The landlord will read it.',
    };
    return;
  }
  void act(p, action, { notes: note });
}
</script>

<template>
  <div class="space-y-8">
    <header>
      <p class="eyebrow">Listing review</p>
      <h1 class="mt-2 text-4xl">Homes waiting for checking</h1>
      <p class="mt-3 max-w-2xl text-stone-600">
        Oldest first. Check the details, photos and price, then approve, ask for changes, or reject with a
        reason.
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
      <h2 class="text-2xl">The queue is clear</h2>
      <p class="mt-2 text-stone-600">New submissions will appear here.</p>
    </div>

    <ul v-else-if="data" class="space-y-4">
      <li v-for="p in data.items" :key="p.id" class="card p-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0">
            <p class="text-xs text-stone-500">
              {{ p.reference }} · {{ p.status === 'IN_VERIFICATION' ? 'being checked' : 'waiting' }}
            </p>
            <h2 class="mt-1 text-xl">{{ p.title }}</h2>
            <p class="mt-1 text-sm text-stone-600">
              {{ PROPERTY_TYPE_LABEL[p.type] }} · {{ p.bedrooms }} bed · {{ p.location?.neighborhood }},
              {{ p.location?.city }} · {{ formatEtb(p.monthlyRent) }}/month
            </p>
            <p class="mt-1 text-xs text-stone-500">
              {{ p.media.length }} photo(s) ·
              <NuxtLink :to="`/properties/${p.reference}`" class="text-brand-700 hover:underline"
                >open public page</NuxtLink
              >
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              v-if="p.status === 'SUBMITTED'"
              type="button"
              class="btn-secondary"
              :disabled="busy === p.id"
              @click="startReview(p)"
            >
              Start review
            </button>
            <button
              v-if="p.status === 'IN_VERIFICATION'"
              type="button"
              class="btn-primary"
              @click="open = open === p.id ? null : p.id"
            >
              {{ open === p.id ? 'Close checks' : 'Run checks' }}
            </button>
          </div>
        </div>

        <div
          v-if="open === p.id && p.status === 'IN_VERIFICATION'"
          class="mt-6 grid gap-6 rounded-2xl bg-sand-100 p-5 md:grid-cols-2"
        >
          <fieldset class="space-y-3">
            <legend class="eyebrow mb-2">Checks</legend>
            <label v-for="c in CHECKS" :key="c.key" class="flex items-center gap-3 text-sm">
              <input v-model="checksFor(p.id)[c.key]" type="checkbox" class="check" />
              {{ c.label }}
            </label>
            <div class="pt-2">
              <label class="label" :for="`ok-${p.id}`">Note for the record (optional)</label>
              <textarea :id="`ok-${p.id}`" v-model="notes[p.id]" rows="2" maxlength="2000" class="input" />
            </div>
            <button type="button" class="btn-primary w-full" :disabled="busy === p.id" @click="approve(p)">
              Approve and publish
            </button>
          </fieldset>

          <div class="space-y-3">
            <p class="eyebrow">Or send back</p>
            <label class="label" :for="`why-${p.id}`">Reason (the landlord will see this)</label>
            <textarea
              :id="`why-${p.id}`"
              v-model="notes[p.id]"
              rows="4"
              maxlength="2000"
              class="input"
              placeholder="e.g. Ownership document is missing. Please upload the title deed."
            />
            <div class="flex gap-2">
              <button
                type="button"
                class="btn-secondary flex-1"
                :disabled="busy === p.id"
                @click="sendBack(p, 'request-changes')"
              >
                Request changes
              </button>
              <button
                type="button"
                class="btn-secondary flex-1 text-red-700"
                :disabled="busy === p.id"
                @click="sendBack(p, 'reject')"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.check {
  width: 1rem;
  height: 1rem;
  accent-color: var(--color-brand-700);
}
</style>
