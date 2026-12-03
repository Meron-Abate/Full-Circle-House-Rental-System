<script setup lang="ts">
import type { ApplicationDetail } from '~/types/renter';
import { APPLICATION_STATUS_LABEL } from '~/composables/useFormat';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'Application' });

const route = useRoute();
const applicationId = computed(() => String(route.params.id));

const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();
const { data, loading, error, reload, start } = usePortalData((req) =>
  req<ApplicationDetail>(`/renters/me/applications/${applicationId.value}`),
);
watch(ready, (r) => r && start(), { immediate: true });

const note = ref('');
const acting = ref(false);
const actionMessage = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);

const STEP_LABEL: Record<string, string> = {
  SUBMITTED: 'Application submitted',
  UNDER_REVIEW: 'Under review',
  INFO_REQUESTED: 'More information requested',
  ACCEPTED: 'Accepted',
  REJECTED: 'Not successful',
  WITHDRAWN: 'Withdrawn',
};

async function respond() {
  actionMessage.value = null;
  if (note.value.trim().length < 1) {
    actionMessage.value = { kind: 'error', text: 'Write a short reply for the team.' };
    return;
  }
  acting.value = true;
  try {
    await authed(`/renters/me/applications/${applicationId.value}/respond`, {
      method: 'POST',
      body: { note: note.value.trim() },
    });
    note.value = '';
    actionMessage.value = { kind: 'ok', text: 'Thanks. The team has your reply.' };
    await reload();
  } catch (err) {
    actionMessage.value = { kind: 'error', text: errorMessage(err, 'We could not send your reply.') };
  } finally {
    acting.value = false;
  }
}

async function withdraw() {
  if (!window.confirm('Withdraw this application? You can apply again later.')) return;
  actionMessage.value = null;
  acting.value = true;
  try {
    await authed(`/renters/me/applications/${applicationId.value}/withdraw`, { method: 'POST', body: {} });
    actionMessage.value = { kind: 'ok', text: 'Your application has been withdrawn.' };
    await reload();
  } catch (err) {
    actionMessage.value = {
      kind: 'error',
      text: errorMessage(err, 'We could not withdraw the application.'),
    };
  } finally {
    acting.value = false;
  }
}

const tone = computed(() => APPLICATION_STATUS_LABEL[data.value?.status ?? '']?.tone ?? 'open');
</script>

<template>
  <div v-if="!ready || loading" class="space-y-4" aria-busy="true">
    <div class="skeleton h-10 w-1/2 rounded" />
    <div class="skeleton h-64 rounded-2xl" />
  </div>

  <div v-else-if="error" class="alert-error" role="alert">
    {{ error }}
    <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
  </div>

  <div v-else-if="data" class="space-y-8">
    <NuxtLink to="/dashboard/applications" class="text-sm text-stone-500 hover:text-stone-800"
      >← All applications</NuxtLink
    >

    <header class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p class="eyebrow">Application</p>
        <h1 class="mt-2 text-3xl">{{ data.property.title }}</h1>
        <p class="mt-1 text-sm text-stone-500">
          {{ data.property.reference }} · applied {{ formatDate(data.createdAt) }}
        </p>
      </div>
      <StatusBadge :status="data.status" />
    </header>

    <section
      class="card p-6"
      :class="tone === 'action' ? 'border-terra-500/40 bg-terra-500/5' : ''"
      aria-label="What happens next"
    >
      <p v-if="data.status === 'INFO_REQUESTED'" class="font-semibold text-terra-600">
        The team needs more information
      </p>
      <p v-else-if="data.status === 'UNDER_REVIEW'" class="font-semibold text-stone-900">
        Your application is being reviewed
      </p>
      <p v-else-if="data.status === 'SUBMITTED'" class="font-semibold text-stone-900">
        Waiting for the team to pick it up
      </p>
      <p v-else-if="data.status === 'ACCEPTED'" class="font-semibold text-brand-800">
        Your application was accepted
      </p>
      <p v-else-if="data.status === 'REJECTED'" class="font-semibold text-stone-900">
        This application was not successful
      </p>
      <p v-else class="font-semibold text-stone-900">This application was withdrawn</p>

      <p class="mt-2 text-sm text-stone-600">
        <template v-if="data.status === 'INFO_REQUESTED'">
          Read the team's request in the timeline below, then reply here. Your application continues once you
          reply.
        </template>
        <template v-else-if="data.isOpen">We will show updates here as they happen.</template>
        <template v-else-if="data.status === 'ACCEPTED'"
          >The next step is the rental agreement, which we will coordinate with you.</template
        >
        <template v-else>You can look for other homes at any time.</template>
      </p>

      <div
        v-if="actionMessage"
        class="mt-4"
        :class="
          actionMessage.kind === 'ok'
            ? 'rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900'
            : 'alert-error'
        "
        role="status"
      >
        {{ actionMessage.text }}
      </div>

      <form v-if="data.status === 'INFO_REQUESTED'" class="mt-5 space-y-3" @submit.prevent="respond">
        <label class="label" for="reply">Your reply</label>
        <textarea
          id="reply"
          v-model="note"
          rows="3"
          maxlength="1000"
          class="input"
          placeholder="Tell the team what you have added or clarified."
        />
        <button type="submit" class="btn-primary" :disabled="acting">
          {{ acting ? 'Sending…' : 'Send reply' }}
        </button>
      </form>

      <div v-if="data.isOpen" class="mt-5 border-t border-stone-100 pt-5">
        <button
          type="button"
          class="text-sm font-medium text-red-700 hover:underline disabled:opacity-50"
          :disabled="acting"
          @click="withdraw"
        >
          Withdraw application
        </button>
      </div>
    </section>

    <section aria-labelledby="timeline-title" class="space-y-4">
      <h2 id="timeline-title" class="text-2xl">Timeline</h2>
      <ol class="relative space-y-6 border-l-2 border-stone-200 pl-8">
        <li v-for="(step, i) in data.timeline" :key="i" class="relative">
          <span
            class="absolute -left-[2.45rem] grid h-5 w-5 place-items-center rounded-full bg-brand-600"
            aria-hidden="true"
          />
          <p class="font-semibold text-stone-900">{{ STEP_LABEL[step.toStatus] ?? step.toStatus }}</p>
          <p class="text-xs text-stone-500">{{ formatDate(step.createdAt) }}</p>
          <p
            v-if="step.note"
            class="mt-2 rounded-md bg-sand-100 p-3 text-sm text-stone-700"
          >
            {{ step.note }}
          </p>
        </li>
      </ol>
    </section>

    <AgreementPanel :application-id="applicationId" role="RENTER" />
  </div>
</template>
