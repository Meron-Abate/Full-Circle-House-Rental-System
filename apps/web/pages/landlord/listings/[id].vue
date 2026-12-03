<script setup lang="ts">
import type { PropertyApi } from '~/types/property';

definePageMeta({ layout: 'landlord' });
useSeoMeta({ title: 'Edit listing' });

const route = useRoute();
const listingId = computed(() => String(route.params.id));
const { ready } = useRequireSignIn();
const { authed, errorMessage } = useAuth();
const { apiBase } = useApi();

interface HistoryRow {
  id: string;
  action: string;
  fromStatus: string | null;
  toStatus: string;
  notes: string | null;
  createdAt: string;
}

const { data, loading, error, reload, start } = usePortalData(async (req) => {
  const [property, history] = await Promise.all([
    req<PropertyApi>(`/properties/${listingId.value}`),
    req<HistoryRow[]>(`/properties/${listingId.value}/history`),
  ]);
  return { property, history };
});
watch(ready, (r) => r && start(), { immediate: true });

const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const busy = ref(false);
const missing = ref<string[]>([]);

const STATUS: Record<string, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Waiting for review',
  IN_VERIFICATION: 'Being checked by our team',
  CHANGES_REQUESTED: 'Changes needed',
  APPROVED: 'Live',
  REJECTED: 'Not accepted',
  SUSPENDED: 'Paused',
};

const editable = computed(() =>
  ['DRAFT', 'CHANGES_REQUESTED', 'APPROVED'].includes(data.value?.property.status ?? ''),
);
const canSubmit = computed(() => ['DRAFT', 'CHANGES_REQUESTED'].includes(data.value?.property.status ?? ''));

/** The latest note from the team, shown so the landlord knows what to change. */
const teamNote = computed(() => {
  const rows = data.value?.history ?? [];
  const last = [...rows]
    .reverse()
    .find((r) => (r.action === 'CHANGES_REQUESTED' || r.action === 'REJECTED') && r.notes);
  return last ?? null;
});

function fail(err: unknown, fallback: string) {
  const body = (err as { data?: { details?: { missing?: string[] }; message?: unknown } }).data;
  missing.value = body?.details?.missing ?? [];
  message.value = { kind: 'error', text: errorMessage(err, fallback) };
  if ((err as { statusCode?: number }).statusCode === 409) void reload();
}

async function save(payload: Record<string, unknown>) {
  if (!data.value) return;
  busy.value = true;
  message.value = null;
  missing.value = [];
  try {
    await authed(`/properties/${listingId.value}`, {
      method: 'PATCH',
      body: { ...payload, version: data.value.property.version },
    });
    message.value = {
      kind: 'ok',
      text:
        data.value.property.status === 'APPROVED'
          ? 'Saved. Because the home is live, it has been sent back for checking and is hidden until approved again.'
          : 'Saved.',
    };
    await reload();
  } catch (err) {
    fail(err, 'We could not save your changes.');
  } finally {
    busy.value = false;
  }
}

async function submitForReview() {
  if (!data.value) return;
  busy.value = true;
  message.value = null;
  missing.value = [];
  try {
    await authed(`/properties/${listingId.value}/submit`, {
      method: 'POST',
      body: { version: data.value.property.version },
    });
    message.value = { kind: 'ok', text: 'Sent to our team for checking. We will update the status here.' };
    await reload();
  } catch (err) {
    fail(err, 'The listing is not ready to send yet.');
  } finally {
    busy.value = false;
  }
}

/* ---- photos ---- */
const photoInput = ref<HTMLInputElement | null>(null);
const uploading = ref(false);

async function uploadPhoto() {
  const file = photoInput.value?.files?.[0];
  if (!file) {
    message.value = { kind: 'error', text: 'Choose a photo first (JPEG, PNG or WebP, up to 8 MB).' };
    return;
  }
  uploading.value = true;
  message.value = null;
  try {
    const form = new FormData();
    form.append('file', file);
    await authed(`/properties/${listingId.value}/media`, { method: 'POST', form });
    if (photoInput.value) photoInput.value.value = '';
    await reload();
  } catch (err) {
    fail(err, 'That photo could not be added.');
  } finally {
    uploading.value = false;
  }
}

async function removePhoto(mediaId: string) {
  message.value = null;
  try {
    await authed(`/properties/${listingId.value}/media/${mediaId}`, { method: 'DELETE' });
    await reload();
  } catch (err) {
    fail(err, 'That photo could not be removed.');
  }
}

/* ---- availability ---- */
const availDate = ref('');
watch(
  () => data.value?.property.availableFrom,
  (d) => (availDate.value = d ?? ''),
  { immediate: true },
);

async function setAvailable(isAvailable: boolean) {
  if (!data.value) return;
  message.value = null;
  try {
    await authed(`/properties/${listingId.value}/availability`, {
      method: 'PATCH',
      body: { version: data.value.property.version, isAvailable, availableFrom: availDate.value || null },
    });
    await reload();
  } catch (err) {
    fail(err, 'Availability could not be changed.');
  }
}

function photoUrl(url: string): string {
  return `${apiBase.replace(/\/api\/v1$/, '')}${url}`;
}
</script>

<template>
  <div v-if="!ready || loading" class="space-y-4" aria-busy="true">
    <div class="skeleton h-10 w-1/2 rounded" />
    <div class="skeleton h-96 rounded-2xl" />
  </div>

  <div v-else-if="error" class="alert-error" role="alert">
    {{ error }}
    <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
  </div>

  <div v-else-if="data" class="space-y-8">
    <NuxtLink to="/landlord/listings" class="text-sm text-stone-500 hover:text-stone-800"
      >← My listings</NuxtLink
    >

    <header class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p class="text-xs text-stone-500">{{ data.property.reference }}</p>
        <h1 class="mt-1 text-3xl">{{ data.property.title }}</h1>
      </div>
      <span class="chip !bg-white">{{
        STATUS[data.property.status] ?? data.property.status
      }}</span>
    </header>

    <section v-if="teamNote" class="card border-terra-500/40 bg-terra-500/5 p-6">
      <p class="font-semibold text-stone-900">
        {{
          teamNote.action === 'REJECTED'
            ? 'Why this listing was not accepted'
            : 'What our team asked you to change'
        }}
      </p>
      <p class="mt-2 whitespace-pre-line text-sm text-stone-700">{{ teamNote.notes }}</p>
    </section>

    <div
      v-if="message"
      :class="
        message.kind === 'ok' ? 'rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900' : 'alert-error'
      "
      role="status"
    >
      {{ message.text }}
      <ul v-if="missing.length" class="mt-2 list-disc pl-5">
        <li v-for="m in missing" :key="m">{{ m }}</li>
      </ul>
    </div>

    <!-- Photos -->
    <section class="card space-y-5 p-6" aria-labelledby="photos-title">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="photos-title" class="text-2xl">Photos</h2>
        <span class="text-sm text-stone-500">{{ data.property.media.length }} added</span>
      </div>
      <ul v-if="data.property.media.length" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <li
          v-for="m in data.property.media"
          :key="m.id"
          class="group relative overflow-hidden rounded-xl bg-sand-200"
        >
          <img
            v-if="m.kind === 'IMAGE'"
            :src="photoUrl(m.url)"
            alt=""
            class="aspect-[4/3] w-full object-cover"
          />
          <div v-else class="grid aspect-[4/3] place-items-center text-sm text-stone-500">Video</div>
          <span
            v-if="m.isCover"
            class="absolute top-2 left-2 rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold"
            >Cover</span
          >
          <button
            v-if="editable"
            type="button"
            class="absolute right-2 bottom-2 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
            @click="removePhoto(m.id)"
          >
            Remove
          </button>
        </li>
      </ul>
      <p v-else class="text-sm text-stone-500">Add at least one photo. The first one becomes the cover.</p>

      <div v-if="editable" class="flex flex-col gap-3 rounded-2xl bg-sand-100 p-4 sm:flex-row sm:items-end">
        <div class="flex-1">
          <label class="label" for="photo">Add a photo</label>
          <input
            id="photo"
            ref="photoInput"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="input"
          />
        </div>
        <button type="button" class="btn-secondary" :disabled="uploading" @click="uploadPhoto">
          {{ uploading ? 'Uploading…' : 'Upload' }}
        </button>
      </div>
    </section>

    <!-- Submit / availability -->
    <section class="grid gap-6 md:grid-cols-2">
      <div class="card space-y-4 p-6">
        <h2 class="text-xl">Send for checking</h2>
        <p class="text-sm text-stone-600">
          Our team checks the details, photos and price before the home goes live. Your home is hidden until
          then.
        </p>
        <button
          type="button"
          class="btn-primary w-full"
          :disabled="!canSubmit || busy"
          @click="submitForReview"
        >
          {{
            data.property.status === 'CHANGES_REQUESTED'
              ? 'Send the changes for checking'
              : 'Send for checking'
          }}
        </button>
        <p v-if="!canSubmit" class="text-xs text-stone-500">
          This listing is not waiting for you to send it.
        </p>
      </div>

      <div class="card space-y-4 p-6">
        <h2 class="text-xl">Availability</h2>
        <p class="text-sm text-stone-600">
          {{ data.property.isAvailable ? 'Shown as available to renters.' : 'Shown as not available.' }}
        </p>
        <div>
          <label class="label" for="avail-from">Available from</label>
          <input id="avail-from" v-model="availDate" type="date" class="input" />
        </div>
        <div class="flex gap-2">
          <button type="button" class="btn-secondary flex-1" @click="setAvailable(true)">
            Mark available
          </button>
          <button type="button" class="btn-secondary flex-1" @click="setAvailable(false)">
            Mark not available
          </button>
        </div>
      </div>
    </section>

    <!-- Details -->
    <section class="card p-6 sm:p-8">
      <h2 class="mb-6 text-2xl">Details</h2>
      <p v-if="!editable" class="mb-6 rounded-xl bg-sand-100 p-4 text-sm text-stone-600">
        This listing cannot be edited right now while our team reviews it.
      </p>
      <ListingForm
        v-if="editable"
        :initial="data.property"
        :busy="busy"
        submit-label="Save changes"
        @submit="save"
      />
      <dl v-else class="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt class="text-stone-500">Monthly rent</dt>
          <dd class="font-semibold">{{ data.property.monthlyRent }} ETB</dd>
        </div>
        <div>
          <dt class="text-stone-500">Neighbourhood</dt>
          <dd class="font-semibold">{{ data.property.location?.neighborhood }}</dd>
        </div>
      </dl>
    </section>

    <!-- History -->
    <section class="space-y-4">
      <h2 class="text-2xl">History</h2>
      <ol class="relative space-y-4 border-l-2 border-stone-200 pl-6">
        <li v-for="h in data.history" :key="h.id" class="relative">
          <span
            class="absolute -left-[1.85rem] h-3 w-3 rounded-full bg-brand-600"
            aria-hidden="true"
          />
          <p class="font-medium text-stone-900">{{ STATUS[h.toStatus] ?? h.toStatus }}</p>
          <p class="text-xs text-stone-500">{{ new Date(h.createdAt).toLocaleString('en-GB') }}</p>
          <p v-if="h.notes" class="mt-1 text-sm text-stone-700">{{ h.notes }}</p>
        </li>
      </ol>
    </section>
  </div>
</template>
